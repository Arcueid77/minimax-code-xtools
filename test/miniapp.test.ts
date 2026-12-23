import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:net";
import type { AddressInfo } from "node:net";
import { mkdtemp, rm, readFile, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { build } from "esbuild";
import { Window } from "happy-dom";
import vm from "node:vm";
import { router, start, type Host } from "../src/node/server";
import { setTimeout as delay } from "node:timers/promises";
async function setup(t: { after: (off: () => Promise<void>) => void }) {
  const dataDir = await mkdtemp(join(tmpdir(), "xtool-server-"));
  const teardown: (() => void)[] = [];
  t.after(async () => {
    teardown.forEach((f) => f());
    await rm(dataDir, { recursive: true, force: true });
  });
  const ctl = new AbortController();
  const context: Host = {
    pluginRoot: dataDir,
    dataDir,
    listen: { host: "127.0.0.1", port: 0 },
    signal: ctl.signal,
    session: {
      list: async () => ({ sessions: [] }),
      get: async () => {
        throw Object.assign(Error("private failure"), {
          code: "PERMISSION_DENIED",
        });
      },
    },
  };
  return { context, ctl, teardown };
}
test("on-demand loopback, route allowlist, permission denial without logs, stop and dispose", async (t) => {
  const { context, ctl } = await setup(t);
  await assert.rejects(
    start({ ...context, listen: { host: "0.0.0.0", port: 1024 } }),
  );
  const probe = createServer();
  await new Promise<void>((resolve) => probe.listen(0, "127.0.0.1", resolve));
  const port = (probe.address() as AddressInfo).port;
  await new Promise<void>((resolve) => probe.close(() => resolve()));
  context.listen.port = port;
  await mkdir(join(context.dataDir, "miniapp/client"), { recursive: true });
  await writeFile(join(context.dataDir, "miniapp/client/index.html"), "ready");
  const handle = await start(context);
  t.after(() => handle.dispose());
  const base = "http://127.0.0.1:" + port;
  const html = await fetch(base + "/xtools");
  assert.equal(await html.text(), "ready");
  assert.match(
    html.headers.get("Content-Security-Policy")!,
    /connect-src 'self'/,
  );
  assert.equal((await fetch(base + "/api/history")).status, 404);
  const post = (url: string) =>
    fetch(base + "/api/" + url, {
      method: "POST",
      headers: { "content-type": "application/json", "x-xtools": "1" },
      body: "{}",
    });
  assert.deepEqual(await (await post("history")).json(), {
    problem: "PERMISSION_DENIED",
  });
  assert.equal((await post("anything")).status, 400);
  assert.deepEqual(await (await post("notes")).json(), { total: 0, rows: [] });
  ctl.abort();
  await handle.dispose();
  await assert.rejects(fetch(base + "/xtools"));
});
test("Mini App DOM: narrow dark Chinese, English, keyboard controls, private handoff & safe mode", async (t) => {
  const { context, teardown } = await setup(t);
  const dir = join(context.dataDir, ".claude/projects/demo");
  await mkdir(dir, { recursive: true });
  await writeFile(
    join(dir, "test.jsonl"),
    JSON.stringify({
      type: "user",
      message: { content: "<b>test</b> api_key=hide_this" },
    }),
  );
  const service = router(context, context.dataDir);
  teardown.push(() => service.dispose());
  const w = new Window({
    url: "http://localhost/xtools",
    width: 320,
    height: 640,
  });
  t.after(async () => {
    service.dispose();
    await w.happyDOM.close();
  });
  const d = w.document;
  d.body.innerHTML =
    '<header><nav></nav></header><main tabindex="-1"></main><div id="status"></div>';
  const composer = ["@existing"],
    body = () => d.body.textContent;
  let apply!: (s: object) => void,
    closed = false;
  Object.assign(w, {
    miniapp: {
      session: context.session,
      host: {
        composer: { append: async (text: string) => composer.push(text) },
        ui: {
          subscribe: (fn: typeof apply) => {
            apply = fn;
            fn({ theme: "dark", language: "zh-Hans" });
            return { dispose: () => (closed = true) };
          },
        },
      },
    },
  });
  const bundle = await build({
    entryPoints: ["src/client/app.ts"],
    bundle: true,
    write: false,
    format: "iife",
  });
  const request = async (path: string, init: { body: string }) => {
    const x = await service.route(path.slice(5), JSON.parse(init.body));
    return { ok: true, json: async () => x };
  };
  vm.runInNewContext(bundle.outputFiles[0].text, {
    window: w,
    document: d,
    matchMedia: w.matchMedia.bind(w),
    navigator: w.navigator,
    localStorage: w.localStorage,
    HTMLTextAreaElement: w.HTMLTextAreaElement,
    TextEncoder,
    AbortController,
    fetch: request,
  });
  assert.equal(d.documentElement.dataset.theme, "dark");
  assert.match(body(), /会话导入/);
  apply({ theme: "light", language: "en" });
  assert.equal(d.documentElement.lang, "en");
  assert.equal(d.documentElement.dataset.theme, "light");
  const click = async (label: string) => {
    const b = Array.from(d.querySelectorAll("button")).find(
      (b) => b.textContent === label,
    );
    assert(b, "missing " + label);
    b.click();
    await delay(20);
  };
  async function until(label: string) {
    for (let i = 0; i < 50 && !body().includes(label); i++) await delay(10);
    assert(body().includes(label), label);
  }
  await click("Handoff");
  await click("Find sessions");
  await until("Preview");
  await click("Preview");
  await until("REDACTED");
  assert.doesNotMatch(body(), /hide_this/);
  assert.equal(d.querySelectorAll("b").length, 0);
  Array.from(d.querySelectorAll("input"))
    .find((x) => x.type === "checkbox")!
    .click();
  await click("Prepare handoff");
  assert.equal(composer.length, 1);
  await click("Append to draft");
  assert.equal(composer[0], "@existing");
  assert.match(composer[1], /REDACTED/);
  await click("Diagnostics");
  await until("Import records");
  d.querySelector("details")!.open = true;
  const raw = d.querySelector("textarea")!;
  raw.value = JSON.stringify({
    messages: [
      { role: "user", text: "my-test-prompt password=hidden_password" },
    ],
  });
  const name = Array.from(d.querySelectorAll("label"))
    .find((n) => n.textContent.includes("Project (manual imports)"))!
    .querySelector("input")!;
  name.value = "sample";
  await click("Preview redactions");
  await until("REDACTED");
  assert.doesNotMatch(body(), /hidden_password/);
  d.querySelector("details article")!.querySelector("input")!.click();
  await click("Save selected records");
  assert.match(body(), /confirm text storage/);
  Array.from(d.querySelectorAll("label"))
    .find((n) => n.textContent.includes("Allow storage"))!
    .querySelector("input")!
    .click();
  await click("Save selected records");
  await until("Added 1");
  await until("Bookmark");
  await click("Bookmark");
  await click("Save");
  await until("Bookmark saved");
  await click("Settings");
  Array.from(d.querySelectorAll("input"))
    .find((x) => x.type === "checkbox")!
    .click();
  assert.doesNotMatch(d.querySelector("nav")!.textContent, /Handoff/);
  await click("Restore defaults");
  assert.match(d.querySelector("nav")!.textContent, /Handoff/);
  for (const b of d.querySelectorAll("button")) assert.ok(b.textContent.trim());
  w.dispatchEvent(new w.Event("pagehide"));
  assert(closed);
});
test("narrow and high contrast rules, semantic focus, wrap and no remote content", async () => {
  const css = await readFile("src/client/style.css", "utf8");
  assert.match(css, /max-width:\s*540px/);
  assert.match(css, /forced-colors/);
  assert.match(css, /focus-visible/);
  assert.match(css, /overflow-wrap:\s*anywhere/);
  assert.doesNotMatch(css, /url\(/);
});
test("HTTP subscription is tied to its connected page, stops and releases the database", async (t) => {
  const { context, teardown } = await setup(t);
  let ended = false;
  const probe = createServer();
  await new Promise<void>((resolve) => probe.listen(0, "127.0.0.1", resolve));
  context.listen.port = (probe.address() as AddressInfo).port;
  await new Promise<void>((resolve) => probe.close(() => resolve()));
  context.session.get = async (sessionId) => ({
    sessionId,
    workspaceDir: "/workspace/demo",
    updatedAtMs: 1,
    status: "running",
  });
  context.session.observe = async ({ sessionId }, { signal, onEvent }) => {
    const event = { sessionId, turnId: "alpha" };
    onEvent({
      ...event,
      type: "turn.started",
      model: { modelId: "public-demo" },
    });
    onEvent({
      ...event,
      type: "turn.finished",
      status: "finished",
      text: "not retained",
    });
    await new Promise<void>((resolve) =>
      signal.addEventListener(
        "abort",
        () => {
          ended = true;
          resolve();
        },
        { once: true },
      ),
    );
  };
  const handle = await start(context);
  const controller = new AbortController();
  try {
    const request = (op: string, params: object, signal?: AbortSignal) =>
      fetch("http://127.0.0.1:" + context.listen.port + "/api/" + op, {
        method: "POST",
        headers: { "content-type": "application/json", "x-xtools": "1" },
        body: JSON.stringify(params),
        signal,
      });
    const response = await request(
      "watch",
      { id: "demo", usage: true },
      controller.signal,
    );
    assert.equal(response.status, 200);
    const reader = response.body!.getReader();
    let data = "";
    while (!data.includes('"saved":1')) {
      const chunk = await reader.read();
      assert(!chunk.done);
      data += new TextDecoder().decode(chunk.value);
    }
    assert.doesNotMatch(data, /not retained|demo/);
    controller.abort();
    for (let i = 0; i < 100 && !ended; i++) await delay(10);
    assert(ended);
    const page = await (await request("history", { id: "demo" })).json();
    assert.equal(page.total, 1);
    assert.doesNotMatch(JSON.stringify(page), /not retained/);
  } finally {
    controller.abort();
    await handle.dispose();
  }
});
