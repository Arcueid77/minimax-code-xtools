import { execFile, spawn, type ChildProcess } from "node:child_process";
import { promisify } from "node:util";
import { join, dirname } from "node:path";
import { endpoint, owned } from "./transport";
import { checked } from "../node/files";
const exec = promisify(execFile);
const name = "MiniMax Code.exe";
const system = (app: string) =>
  join(process.env.SystemRoot ?? "C:\\Windows", "System32", app + ".exe");
export async function launch() {
  if (process.platform !== "win32" || !process.env.LOCALAPPDATA)
    throw Error("platform");
  const home = process.env.LOCALAPPDATA;
  const file = join(home, "Programs", "MiniMax Code", name);
  await checked(home, file);
  await checked(home, join(dirname(file), "resources", "app.asar"));
  const list = await exec(
    system("tasklist"),
    ["/FI", "IMAGENAME eq " + name, "/FO", "CSV", "/NH"],
    { windowsHide: true },
  );
  if (list.stdout.toLowerCase().includes('"minimax code.exe"'))
    throw Error("running");
  const child = spawn(
    file,
    ["--remote-debugging-address=127.0.0.1", "--remote-debugging-port=0"],
    {
      stdio: ["ignore", "ignore", "pipe"],
      cwd: dirname(file),
      windowsHide: true,
    },
  );
  child.unref();
  const url = await handshake(child);
  const { stdout } = await exec(system("netstat"), ["-ano", "-p", "tcp"], {
    windowsHide: true,
    maxBuffer: 8388608,
  });
  if (
    !child.pid ||
    child.exitCode !== null ||
    !owned(stdout, new URL(url).port, child.pid)
  )
    throw Error("listener");
  return { child, url };
}
export function handshake(child: ChildProcess) {
  const stream = child.stderr!;
  return new Promise<string>((resolve, reject) => {
    let buf = "";
    const fail = () => finish();
    function capture(chunk: string) {
      const data = buf + chunk;
      const url = endpoint(data);
      if (url) finish(url);
      else buf = data.slice(-256);
    }
    function finish(url?: string) {
      buf = "";
      clearTimeout(timer);
      stream.off("data", capture);
      child.off("exit", fail);
      stream.resume();
      (stream as NodeJS.ReadableStream & { unref?: () => void }).unref?.();
      if (url) resolve(url);
      else reject(Error("handshake"));
    }
    const timer = setTimeout(fail, 30000);
    child.on("error", fail);
    child.once("exit", fail);
    stream.setEncoding("utf8");
    stream.on("data", capture);
  });
}
