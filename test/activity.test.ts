import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { example } from "./sample";
import { activity } from "../src/desktop/activity";
import { settings } from "../src/core/features";
test("concurrent agents, scoped file overlap, late tool, repeated path and missing usage", async (t) => {
  const home = await mkdtemp(join(tmpdir(), "activity-"));
  t.after(() => rm(home, { force: true, recursive: true }));
  const file = await example(home);
  const db = new DatabaseSync(file);
  db.exec(`
 INSERT INTO local_runtime_sessions VALUES ('sub','Worker','/Users/private/acorn','running',10,'worker','first',2),('cancel','Cancel','/Users/private/acorn','aborted',10,'review','first',2);
 INSERT INTO local_runtime_turn_ingress VALUES ('sub','t3','running',20,NULL);
 INSERT INTO local_runtime_turn_diff_journal VALUES ('first','t2','edit','a','ok',40,80,'["unit.ts"]'),('sub','t3','edit','b','running',50,NULL,'["unit.ts"]'),('cancel','t4','edit','c','error',10,40,'["unit.ts"]');
 INSERT INTO local_runtime_token_usage VALUES (5,'sub','t3','alpha',30,90000,8,10,0);
 INSERT INTO local_runtime_message_rows VALUES (15,'first','assistant','t2',40,'{"context_usage":{"used_tokens":92,"context_window_tokens":100}}');
 `);
  const insert = db.prepare(
    "INSERT INTO local_runtime_turn_diff_journal VALUES ('sub','t3','edit',?,'error',?,?,'[\"unit.ts\"]')",
  );
  for (let i = 0; i < 3; i++) insert.run("step" + i, 10 + i, 18 + i);
  db.close();
  const query = { ids: ["first"] };
  const result = await activity(home, query, settings(), false, 250000);
  assert.deepEqual(new Set(result.conflicts), new Set(["first", "sub"]));
  assert.equal(result.members.length, 3);
  assert.equal(result.members[0].name, "worker");
  assert.equal(result.members[0].failed, true);
  assert.equal(result.members.find((m) => m.id === "first")?.ms, 50);
  assert.equal(result.current, undefined);
  assert.doesNotMatch(JSON.stringify(result), /unit.ts|private|foreign/);
  const watch = await activity(home, query, settings(), true, 250000);
  assert.deepEqual(
    new Set(watch.alarms.map((a) => a.rule)),
    new Set(["turn", "slow", "repeat", "agent", "context", "idle"]),
  );
  assert.equal(watch.members.length, 0);
  assert.deepEqual(
    (await activity(home, query, settings({ safe: true }), true, 250000))
      .alarms,
    [],
  );
});
