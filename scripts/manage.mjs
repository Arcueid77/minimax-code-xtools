import {
  lstatSync,
  realpathSync,
  cpSync,
  mkdirSync,
  renameSync,
} from "node:fs";
import { join, resolve, relative } from "node:path";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { id, verify } from "./package-files.mjs";
function exists(p) {
  try {
    lstatSync(p);
    return true;
  } catch (e) {
    if (e.code === "ENOENT") return false;
    throw e;
  }
}
function direct(root, name) {
  const dir = join(root, name);
  if (!exists(dir)) mkdirSync(dir, { mode: 0o700 });
  const st = lstatSync(dir);
  if (
    !st.isDirectory() ||
    st.isSymbolicLink() ||
    relative(realpathSync(dir), dir)
  )
    throw Error("Expected a real directory");
  return dir;
}
export function manage(action, home, source) {
  if (!["install", "upgrade", "uninstall", "verify"].includes(action))
    throw Error("Use install, upgrade, verify or uninstall");
  const base = realpathSync(home);
  const plugins = direct(direct(base, ".minimax"), "plugins"),
    target = join(plugins, id);
  const present = exists(target);
  if (action === "install" && present)
    throw Error("Install refused: destination already exists");
  if (action !== "install" && !present) throw Error("Plugin is not installed");
  const previous = present ? verify(target) : undefined;
  if (action === "verify") return { action, version: previous };
  const vault = direct(base, ".minimax-code-xtools-backups");
  const backup = join(vault, "saved-" + randomUUID());
  if (action === "uninstall") {
    renameSync(target, backup);
    return { action, version: previous, backup: true };
  }
  const version = verify(source);
  const staging = join(vault, "install-" + randomUUID());
  cpSync(source, staging, {
    recursive: true,
    force: false,
    errorOnExist: true,
  });
  verify(staging);
  if (present) {
    verify(target);
    renameSync(target, backup);
  }
  try {
    if (exists(target)) throw Error("Install target changed");
    renameSync(staging, target);
  } catch (e) {
    if (present && !exists(target)) renameSync(backup, target);
    throw e;
  }
  return { action, version, backup: present };
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  try {
    console.log(
      manage(
        process.argv[2],
        homedir(),
        fileURLToPath(new URL("../dist/" + id, import.meta.url)),
      ),
    );
  } catch (e) {
    console.error(e.code || e.message);
    process.exitCode = 1;
  }
}
