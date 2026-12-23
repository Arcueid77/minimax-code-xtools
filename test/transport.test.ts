import { test } from "node:test";
import assert from "node:assert/strict";
import { endpoint, isChat, owned } from "../src/desktop/transport";
import { connect } from "../src/desktop/connect";
import type { Connection } from "../src/desktop/transport";
import { setImmediate as flush } from "node:timers/promises";
test("only an ephemeral child browser on loopback and the production chat qualify", () => {
  const line =
    "DevTools listening on ws://127.0.0.1:54321/devtools/browser/aaaabbbb-cccc-dddd-eeee-ffff11112222\r\n";
  assert.ok(endpoint("x\n" + line));
  for (const bad of [
    line.replace("127.0.0.1", "0.0.0.0"),
    line.replace("browser", "page"),
    line.replace("54321", "99"),
    "x" + line,
    line.trim(),
  ])
    assert.equal(endpoint(bad), undefined);
  const row = " TCP 127.0.0.1:54321 0.0.0.0:0 LISTENING 900";
  assert.ok(owned(row, "54321", 900));
  assert.ok(!owned(row, "54321", 901));
  assert.ok(!owned(row.replace("127.0.0.1", "0.0.0.0"), "54321", 900));
  for (const url of ["app://./archon", "app://./archon/?abc#1"])
    assert.ok(isChat(url));
  for (const url of [
    "app://./archon-mini-chat",
    "app://./login",
    "app://remote/archon",
    "https://a/archon",
    "app://./archon/other",
    "app://./archon%2f",
  ])
    assert.ok(!isChat(url));
});
test("attach once, ignore subframes and page code, isolate navigation, abort stale calls and dispose", async () => {
  const calls: string[] = [],
    replies: string[] = [];
  let count = 0,
    cleaned = 0,
    ctx = 0;
  const c = {
    ended: new Promise(() => {}),
    send: async (method: string, arg: any) => {
      calls.push(method);
      if (method === "Target.attachToTarget") return { sessionId: "mine" };
      if (method === "Page.getFrameTree")
        return {
          frameTree: {
            frame: { id: "frame", url: "app://./archon", loaderId: "a" },
          },
        };
      if (method === "Page.createIsolatedWorld")
        return { executionContextId: ++ctx };
      if (method === "Runtime.evaluate") replies.push(arg.expression);
      return {};
    },
  } as unknown as Connection;
  await connect(
    c,
    "view",
    () => ({
      route: async () => ++count,
      dispose() {
        cleaned++;
      },
    }),
    () => {},
  );
  function emit(method: string, params: any) {
    c.event({ method, params, sessionId: "mine" });
  }
  for (const url of ["app://./login", "app://./archon", "app://./archon"])
    emit("Target.targetInfoChanged", {
      targetInfo: { type: "page", targetId: "one", url },
    });
  await flush();
  assert.equal(calls.filter((x) => x === "Target.attachToTarget").length, 1);
  function ask(id: number) {
    emit("Runtime.bindingCalled", {
      name: "__xtoolsLocalRequest",
      executionContextId: id,
      payload: JSON.stringify({ op: "notes", id: 2 }),
    });
  }
  ask(77);
  ask(1);
  await flush();
  assert.equal(count, 1);
  assert.match(replies[1], /value/);
  emit("Page.frameNavigated", {
    frame: { parentId: "frame", url: "app://./archon", loaderId: "b" },
  });
  emit("Page.frameNavigated", {
    frame: { url: "app://./login", loaderId: "c" },
  });
  ask(1);
  await flush();
  assert.equal(count, 1);
  assert.equal(cleaned, 1);
  emit("Page.frameNavigated", {
    frame: { url: "app://./archon", loaderId: "d" },
  });
  await flush();
  ask(2);
  emit("Target.detachedFromTarget", { sessionId: "mine" });
  await flush();
  assert.equal(count, 2);
  assert.equal(cleaned, 2);
  assert.equal(replies.length, 3);
});
