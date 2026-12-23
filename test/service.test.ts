import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, mkdir, symlink, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { desktopService } from "../src/desktop/service";
import type { Prefs } from "../src/desktop/preferences";
test("isolated data, safe mode, stale preferences, unsupported routes and local notes", async (t) => {
  const home = await mkdtemp(join(tmpdir(), "xt-desktop-"));
  t.after(() => rm(home, { recursive: true, force: true }));
  const service = desktopService(home)();
  const req = (op: string, arg: unknown = {}) =>
    service.route(op, arg, new AbortController().signal);
  const before = (await req("preferences")) as Prefs;
  assert.equal(before.version, "");
  const saved = (await req("configure", {
    ...before,
    stars: ["one", "one", "../"],
    features: { safe: true },
  })) as Prefs;
  assert.deepEqual(saved.stars, ["one"]);
  await assert.rejects(req("configure", before));
  await assert.rejects(req("notes"));
  await assert.rejects(req("catalog", { source: "claude" }));
  await req("configure", { ...saved, features: { safe: false } });
  for (const op of ["read", "watch", "sessions", "__proto__", "eval", "send"])
    await assert.rejects(req(op));
  await req("save", {
    note: { kind: "decision", project: "a", text: "password=example42" },
  });
  assert.equal(((await req("notes")) as any).total, 1);
  assert.doesNotMatch(
    await readFile(
      join(home, ".minimax-code-xtools", "desktop", "memory-v1.json"),
      "utf8",
    ),
    /example42/,
  );
  service.dispose();
});
test("refuse linked data root before creating any child", async (t) => {
  const home = await mkdtemp(join(tmpdir(), "xt-link-"));
  t.after(() => rm(home, { recursive: true, force: true }));
  await mkdir(join(home, "other"));
  await symlink(
    join(home, "other"),
    join(home, ".minimax-code-xtools"),
    "junction",
  );
  const s = desktopService(home)();
  await assert.rejects(s.route("configure", {}, new AbortController().signal));
  s.dispose();
});
