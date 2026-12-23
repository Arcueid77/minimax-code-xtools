import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, symlink, writeFile, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Memory } from "../src/node/memory";
import { router, type Host } from "../src/node/server";
import { LocalIndex, diagnosticExport } from "../src/node/index";
import { prepareImport } from "../src/node/import-history";
import {
  follow,
  sessions,
  type SessionApi,
  type Observed,
} from "../src/node/history";
import { transfer } from "../src/core/journal";
import { archive } from "../src/core/archive";
const session = {
  sessionId: "known",
  title: "unit",
  updatedAtMs: 555,
  workspaceDir: "/home/user/repo",
  status: "idle",
};
const api: SessionApi = {
  list: async () => ({ sessions: [session] }),
  get: async () => session,
};
async function fixture(
  t: { after: (off: () => Promise<void>) => void },
  close?: () => void,
) {
  const home = await mkdtemp(join(tmpdir(), "xtools-journal-"));
  t.after(async () => {
    close?.();
    await rm(home, { recursive: true, force: true });
  });
  return home;
}
test("project memory serializes edits, rejects stale revisions, filters, supersedes and deletes", async (t) => {
  const home = await fixture(t),
    m = new Memory(home);
  await Promise.all(
    ["alpha", "beta"].map((project) =>
      m.change({
        project,
        text: "password=abcd",
        kind: "decision",
        note: "prior",
        tags: "api",
      }),
    ),
  );
  const n = (await m.list("api", "alpha")).rows[0];
  assert.doesNotMatch(n.text, /abcd/);
  await m.change({ ...n, kind: "superseded" });
  await assert.rejects(m.change(n, true));
  const updated = (await m.list("prior", "", "superseded")).rows[0];
  await m.change(updated, true);
  assert.equal((await m.list()).total, 1);
});
test("session summary uses official list and verified detail only", async (t) => {
  const dir = await fixture(t, () => service?.dispose());
  const host = {
    dataDir: dir,
    session: api,
    signal: new AbortController().signal,
  } as Host;
  const service = router(host, dir);

  assert.equal((await sessions(api, { project: "repo" })).length, 1);
  await assert.rejects(service.route("history", { id: "wrong" }));
  await assert.rejects(service.route("messages", { id: "known" }));
  assert.deepEqual(await service.route("history", { id: "known" }), {
    rows: [],
    total: 0,
  });
  host.session = {
    ...api,
    get: async () => {
      throw Error("denied");
    },
  };
  await assert.rejects(service.route("history", { id: "known" }));
  assert.deepEqual(await service.route("history", { local: true }), {
    rows: [],
    total: 0,
  });
});
test("explicit text consent, server preview, duplicate import, search and selective deletion", async (t) => {
  const home = await fixture(t, () => service?.dispose());
  const service = router({ dataDir: home, session: api } as Host, home);

  const raw = JSON.stringify({
    messages: [
      { role: "user", text: "check password=hide_this" },
      { role: "assistant", text: "beep" },
    ],
  });
  const preview = () =>
    service.route("review", { raw, kind: "json", project: "repo" }) as Promise<{
      token: string;
    }>;
  const p = await preview();
  assert.doesNotMatch(JSON.stringify(p), /hide_this/);
  await assert.rejects(
    service.route("savehistory", { token: p.token, selected: [0] }),
  );
  await assert.rejects(
    service.route("savehistory", {
      token: p.token,
      selected: [99],
      allowText: true,
    }),
  );
  const save = (token: string) =>
    service.route("savehistory", { token, selected: [0], allowText: true });
  assert.deepEqual(await save(p.token), { added: 1, evicted: 0 });
  await assert.rejects(save(p.token));
  assert.deepEqual(await save((await preview()).token), {
    added: 0,
    evicted: 0,
  });
  const found = (await service.route("history", {
    local: true,
    requests: true,
    q: "check",
  })) as { total: number };
  assert.equal(found.total, 1);
  await assert.rejects(service.route("erase", { mode: "text" }));
  assert.equal(
    await service.route("erase", { mode: "usage", confirm: true }),
    0,
  );
  assert.equal(
    await service.route("erase", { mode: "text", confirm: true }),
    1,
  );
  assert.throws(() =>
    prepareImport(
      '{"messages":[{"role":"system","text":"X"}]}',
      "demo",
      "json",
    ),
  );
  assert.throws(() => prepareImport("x".repeat(120001), "demo", "user"));
  assert.throws(() =>
    prepareImport(
      '{"format":"xtools/1","items":[{"id":"a","session":"b","project":"c","state":"completed","usage":{"inputTokens":-1}}]}',
      "",
      "json",
    ),
  );
});
test("native page round trips with missing metrics intact, no bodies in export", async (t) => {
  const home = await fixture(t, () => db?.close()),
    db = await new LocalIndex(home).open();

  const raw = transfer(
    archive(
      [],
      {
        id: "raw-1",
        start: 20,
        last: 25,
        model: "sensitive",
        usage: { inputTokens: 100, cacheReadTokens: 900, cacheWriteTokens: 0 },
        status: "aborted",
        tools: [],
        issues: ["cache"],
        repeat: 0,
        fail: 0,
        overlaps: [],
      },
      "/home/owner/repo",
      "session-1",
    ),
  );
  const { items } = prepareImport(raw, "", "json");
  db.put("", [
    ...items,
    ...prepareImport("sensitive reply", "demo", "assistant").items,
  ]);
  const page = db.page("", {
    model: "SENS",
    project: "repo",
    since: 10,
    anomalies: true,
  });
  assert.equal(page.total, 1);
  assert.equal(page.rows[0].hit, 90);
  assert.equal(page.rows[0].tokens, undefined);
  assert.equal(db.page("known", {}).total, 0);
  assert.doesNotMatch(
    diagnosticExport(db.page("", {})),
    /sensitive|demo|repo|owner|raw-1/,
  );
});
test("per-chat observation filters foreign and missed starts, drops deltas, honors independent switches and cancellation", async (t) => {
  const dir = await fixture(t, () => db?.close()),
    db = await new LocalIndex(dir).open();

  let late!: (e: Observed) => void;
  const observe: SessionApi["observe"] = async (target, { onEvent }) => {
    const e = { sessionId: target.sessionId, turnId: "t" };
    late = onEvent;
    onEvent({ ...e, type: "turn.finished", text: "missed" });
    onEvent({ ...e, type: "turn.started", model: { modelId: "m" } });
    onEvent({ ...e, type: "text.delta", text: "private delta" });
    onEvent({ ...e, type: "message.committed", text: "intermediate reply" });
    onEvent({ ...e, type: "tool.finished", ok: false });
    onEvent({
      ...e,
      type: "turn.finished",
      sessionId: "foreign",
      text: "foreign",
    });
    onEvent({
      ...e,
      type: "turn.finished",
      status: "finished",
      text: "ok token=hide_this",
    });
  };
  const ctl = new AbortController();
  await assert.rejects(
    follow(api, "known", db, true, true, ctl.signal, () => {}),
  );
  assert.equal(
    await follow(
      { ...api, observe },
      "known",
      db,
      true,
      false,
      ctl.signal,
      () => {},
    ),
    1,
  );
  const rows = db.page("known", {}).rows;
  assert.equal(rows[0].failed, 1);
  assert.equal(rows[0].usage, undefined);
  assert.doesNotMatch(
    JSON.stringify(rows),
    /hide_this|token=|foreign|missed|delta/,
  );
  assert.equal(
    await follow(
      { ...api, observe },
      "known",
      db,
      false,
      true,
      ctl.signal,
      () => {},
    ),
    1,
  );
  assert.equal(db.page("known", {}).total, 2);
  assert.doesNotMatch(JSON.stringify(db.page("known", {})), /hide_this/);
  late({ sessionId: "known", turnId: "other", type: "turn.started" });
  late({
    sessionId: "known",
    turnId: "other",
    type: "turn.finished",
    text: "late",
  });
  assert.equal(db.page("known", {}).total, 2);
  ctl.abort();
  await assert.rejects(
    follow({ ...api, observe }, "known", db, true, true, ctl.signal, () => {}),
  );
});
test("bounded chronological index pages 10000 records with deterministic tie breaking", async (t) => {
  const dir = await fixture(t, () => db?.close()),
    db = await new LocalIndex(dir).open();

  const data = Array.from({ length: 10022 }, (_, i) => ({
    id: String(i),
    session: "manual",
    state: "error",
    project: "demo",
    at: 1,
  }));
  assert.deepEqual(db.put("", data), { added: 10022, evicted: 22 });
  assert.equal(db.page("", {}).total, 10000);
  assert.equal(db.page("", { offset: 9996 }).rows.at(-1)?.id, "22");
  db.close();
  await assert.rejects(db.open());
});
test("index refuses linked sidecars without touching targets", async (t) => {
  const home = await fixture(t),
    file = join(home, "other");
  await writeFile(file, "original");
  try {
    await symlink(file, join(home, "history-v1.sqlite-journal"), "file");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "EPERM") throw e;
    const { link } = await import("node:fs/promises");
    await link(file, join(home, "history-v1.sqlite-journal"));
  }
  await assert.rejects(new LocalIndex(home).open());
  assert.equal(await readFile(file, "utf8"), "original");
});
