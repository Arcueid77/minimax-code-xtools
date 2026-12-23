import { spawn, execFileSync } from "node:child_process";
import { readFile, mkdtemp, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";
import { Connection, owned } from "../src/desktop/transport.ts";
import { connect } from "../src/desktop/connect.ts";
import { handshake } from "../src/desktop/process.ts";
import { desktopService } from "../src/desktop/service.ts";
import { example } from "../test/sample.ts";
const dir = await mkdtemp(join(tmpdir(), "xt-electron-"));
const child = spawn(
  process.env.XTOOLS_ELECTRON ||
    resolve(".local/electron-fixture/electron.exe"),
  [
    resolve("scripts/fixture.cjs"),
    "--remote-debugging-address=127.0.0.1",
    "--remote-debugging-port=0",
    "--user-data-dir=" + dir,
  ],
  {
    windowsHide: true,
    stdio: ["ignore", "ignore", "pipe"],
    env: { ...process.env, XTOOLS_FIXTURE: dir },
  },
);
const ended = new Promise((resolve) => child.on("close", resolve));
let conn, dispose;
try {
  const url = await handshake(child);
  if (process.platform === "win32")
    assert.ok(
      owned(
        execFileSync(
          join(process.env.SystemRoot, "System32", "netstat.exe"),
          ["-ano", "-p", "tcp"],
          { windowsHide: true, encoding: "utf8", maxBuffer: 8388608 },
        ),
        new URL(url).port,
        child.pid,
      ),
    );
  conn = new Connection(url);
  const send = conn.send.bind(conn);
  let session,
    world,
    connected = 0;
  conn.send = async (m, p, s) => {
    const result = await send(m, p, s);
    if (m === "Page.createIsolatedWorld") {
      session = s;
      world = result.executionContextId;
    }
    if (m === "Runtime.evaluate" && result.exceptionDetails) {
      console.error(
        result.exceptionDetails.exception?.description?.slice(0, 400),
      );
      throw Error("fixture renderer");
    }
    return result;
  };
  const make = desktopService(dir);
  await example(dir);
  const svc = make();
  await svc.route(
    "configure",
    {
      snippets: [
        {
          id: "one",
          body: "inserted",
          title: "sample",
          tags: "",
          category: "",
          star: true,
        },
      ],
    },
    new AbortController().signal,
  );
  svc.dispose();
  // Capture the closed root in this fixture's isolated world, leaving it closed to page JS.
  const script =
    "const attach=Element.prototype.attachShadow;Element.prototype.attachShadow=function(p){const el=attach.call(this,p);if(this.hasAttribute('data-xtools-panel'))globalThis.testRoot=el;return el};\n" +
    (await readFile("dist/renderer.js", "utf8"));
  dispose = await connect(conn, script, make, (ok) => {
    if (ok === "connected") connected++;
    else console.error("fixture attachment failed");
  });
  const run = async (expression, main = false) =>
    (
      await send(
        "Runtime.evaluate",
        {
          expression,
          returnByValue: true,
          contextId: main ? undefined : world,
        },
        session,
      )
    ).result?.value;
  async function until(test, name) {
    for (let i = 0; i < 100; i++) {
      if (await test()) return;
      await delay(60);
    }
    throw Error("timeout " + name);
  }
  await until(() => connected, "chat");
  await until(
    () => run("document.querySelectorAll('[data-xtools-entry]').length===1"),
    "mount",
  );
  assert.equal(
    await run("typeof window.__xtoolsLocalRequest", true),
    "undefined",
  );
  assert.equal(
    await run(
      'document.querySelector("[data-xtools-panel]").shadowRoot===null',
      true,
    ),
    true,
  );
  const click = async (expr) => {
    const pos = await run(
      "(()=>{let e=" +
        expr +
        ';if(!e)return null;e.scrollIntoView({block:"center"});let r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()',
    );
    assert.ok(pos, expr);
    for (const type of ["mousePressed", "mouseReleased"])
      await send(
        "Input.dispatchMouseEvent",
        { type, ...pos, button: "left", clickCount: 1 },
        session,
      );
  };
  const entry = 'document.querySelector("[data-xtools-entry] button")';
  const btn = (text) =>
    'Array.from(testRoot.querySelectorAll("button")).find(b=>b.textContent===' +
    JSON.stringify(text) +
    ")";
  await click(entry);
  await until(
    () => run("testRoot.textContent.includes('会话速览')"),
    "local bridge",
  );
  assert.equal(await run("testRoot.host.dataset.theme"), "dark");
  await click(btn("Agent 监控"));
  await click(btn("读取本机任务与用量"));
  await until(
    () => run("testRoot.textContent.includes('50 ms')"),
    "agent turn",
  );
  await click(btn("预警"));
  await click(btn("监测当前会话"));
  await until(
    () => run("document.querySelector('[data-xtools-alerts]') !== null"),
    "watch",
  );
  await delay(550);
  await click(entry);
  await until(
    () => run("testRoot.textContent.includes('会话速览')"),
    "overview",
  );
  await click(btn("预警"));
  await click(btn("结束监测"));
  assert.ok(await run("document.querySelector('[data-xtools-alerts]')===null"));
  await click(btn("运行诊断"));
  await click(btn("读取会话列表"));
  await until(
    () => run("testRoot.querySelectorAll('main select').length===3"),
    "session list",
  );
  await run('testRoot.querySelectorAll("main select")[2].value="0"');
  await click(btn("查看用量"));
  await until(
    () =>
      run(
        "testRoot.querySelectorAll('.heat span').length>=365 && testRoot.textContent.includes('骤降')",
      ),
    "calendar",
  );
  await click(btn("搜索消息"));
  await until(
    () =>
      run(
        "testRoot.textContent.includes('code fragment') && !testRoot.textContent.includes('donotshow')",
      ),
    "history",
  );
  await click(btn("会话导入"));
  assert.equal(await run("testRoot.querySelectorAll('option').length"), 24);
  await click(btn("提示词"));
  await click(btn("插入"));
  await until(() => run("testRoot.host.hidden"), "draft");
  assert.equal(
    await run(
      'document.querySelector(".ProseMirror").textContent.replace(/\\s/g,"")',
    ),
    "@fileolddraftinserted",
  );
  assert.equal(
    await run(
      'document.querySelectorAll(".ProseMirror span[contenteditable=false]").length',
    ),
    1,
  );
  await run(
    'document.documentElement.lang="en";document.documentElement.className="light"',
  );
  await send(
    "Emulation.setDeviceMetricsOverride",
    { width: 355, height: 640, deviceScaleFactor: 1.25, mobile: false },
    session,
  );
  await click(entry);
  await until(
    () => run("testRoot.textContent.includes('Session overview')"),
    "language",
  );
  assert.equal(await run("testRoot.host.dataset.theme"), "light");
  assert.ok(
    await run("testRoot.host.scrollWidth<=testRoot.host.clientWidth+1"),
  );
  await click(btn("Settings"));
  await run('testRoot.querySelector("input[type=checkbox]").click()');
  await click(btn("Save"));
  await until(
    () => run("testRoot.host.classList.contains('dense')"),
    "settings",
  );
  await send("Page.reload", {}, session);
  await until(() => connected > 1, "reload");
  await until(
    () => run("document.querySelectorAll('[data-xtools-entry]').length===1"),
    "remount",
  );
  console.log(
    "PASS Electron fixture · PID, isolated chat, rail click, 24 sources, native draft + reference, 125% narrow, dark/zh, light/en, persistence, reload",
  );
} finally {
  if (dispose) await dispose();
  conn?.close();
  if (child.pid && child.exitCode === null) child.kill();
  await Promise.race([ended, delay(1800)]);
  await rm(dir, {
    recursive: true,
    force: true,
    maxRetries: 6,
    retryDelay: 100,
  });
}
