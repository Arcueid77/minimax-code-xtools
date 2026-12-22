import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  history,
  messages,
  sessions,
  diagnosticExport,
} from "../src/node/history";
import { Memory } from "../src/node/memory";
const session = {
  sessionId: "known",
  title: "sensitive body",
  updatedAtMs: 555,
  workspaceDir: "C:/Users/example/repo",
  status: "idle",
};
const api = {
  list: async () => ({ sessions: [session] }),
  get: async () => session,
};
async function fixture(t: { after: (off: () => Promise<void>) => void }) {
  const home = await mkdtemp(join(tmpdir(), "xtools-history-"));
  t.after(() => rm(home, { recursive: true, force: true }));
  const dir = join(home, ".minimax/v2/sqlite");
  await mkdir(dir, { recursive: true });
  const db = new DatabaseSync(join(dir, "runtime-state.sqlite"));
  db.exec(
    "CREATE TABLE local_runtime_sessions(session_id,workspace_dir);INSERT INTO local_runtime_sessions VALUES('known','C:/Users/example/repo');CREATE TABLE local_runtime_token_usage(id,session_id,turn_id,model,ts,input_tokens,output_tokens,cache_read_tokens,cache_write_tokens);CREATE TABLE local_runtime_message_rows(id,session_id,msg_id,role,turn_id,created_at_ms,data_json)",
  );
  db.exec(
    "INSERT INTO local_runtime_token_usage VALUES(1,'known','private-id','sensitive model',100,100,10,9900,0),(2,'known','private-id2','sensitive model',200,9000,50,1000,0)",
  );
  const st = db.prepare(
    "INSERT INTO local_runtime_message_rows VALUES(1,'known','m',?,'private-id',100,?)",
  );
  st.run(
    "assistant",
    JSON.stringify({
      msg_content: "password=abcd",
      usage: {
        output_tokens: 50,
        decode_duration_ms: 500,
        request_duration_ms: 700,
      },
    }),
  );
  st.run("user", JSON.stringify({ msg_content: "question" }));
  db.close();
  return home;
}
test("enforce official read scope, project, time, model and cache filter, numeric export", async (t) => {
  const home = await fixture(t);
  assert.equal((await sessions(api, { project: "repo" })).length, 1);
  await assert.rejects(history(home, api, "other", {}));
  await assert.rejects(
    messages(
      home,
      {
        ...api,
        get: async () => {
          throw Error("denied");
        },
      },
      "known",
      {},
    ),
  );
  const data = await history(home, api, "known", {
    anomalies: true,
    model: "MODEL",
  });
  assert.equal(data.total, 1);
  assert.equal(data.requests[0].rate, 10);
  assert.doesNotMatch(
    diagnosticExport(data),
    /sensitive|example|repo|private|known/,
  );
  assert.equal((await history(home, api, "known", { since: 300 })).total, 0);
});
test("request timings stay on their message, search original requirements", async (t) => {
  const home = await fixture(t),
    r = await messages(home, api, "known", {});
  const m = r.rows.find((m) => m.role === "assistant")!;
  assert.equal(m.timing.ttft, 200);
  assert.equal(m.timing.tps, 100);
  assert(m.timing.estimated);
  assert.doesNotMatch(m.text, /abcd/);
  assert.equal(
    (await messages(home, api, "known", { requests: true, q: "que" })).rows
      .length,
    1,
  );
});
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
