import test from "node:test";
import assert from "node:assert/strict";
import {
  mkdtemp,
  mkdir,
  writeFile,
  symlink,
  readFile,
  rm,
  readdir,
  link,
} from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import os from "node:os";
import { checked, openSource, snapshot } from "../src/node/files";
import { Catalog } from "../src/node/catalog";
import { transcript } from "../src/node/formats";
import { handoff } from "../src/node/handoff";
async function fixture(t: { after: (f: () => Promise<void>) => void }) {
  const home = await mkdtemp(path.join(os.tmpdir(), "xtools-test-"));
  t.after(() => rm(home, { recursive: true, force: true }));
  const file = async (name: string, s: string) => {
    const dest = path.join(home, name);
    await mkdir(path.dirname(dest), { recursive: true });
    await writeFile(dest, s);
    return dest;
  };
  return { home, file, c: new Catalog(home) };
}
test("six CLI families retain only user and assistant text and redact before preview", async (t) => {
  const { file, c } = await fixture(t);
  const user = { role: "user", content: "password=example" };
  await file(
    ".claude/projects/a/one.jsonl",
    JSON.stringify({ type: "user", message: user, cwd: "/repo" }),
  );
  await file(
    ".codex/sessions/2026/10/01/rollout-1.jsonl",
    JSON.stringify({
      type: "response_item",
      payload: {
        type: "message",
        ...user,
        content: [{ type: "input_text", text: user.content }],
      },
    }),
  );
  await file(
    ".gemini/tmp/ab/chats/session-x.json",
    JSON.stringify({
      messages: [{ type: "user", content: [{ text: user.content }] }],
    }),
  );
  await file(
    ".kimi-code/sessions/p/s/agents/main/wire.jsonl",
    JSON.stringify({ type: "context.append_message", message: user }),
  );
  await file(
    ".cursor/projects/p/agent-transcripts/x/x.jsonl",
    JSON.stringify({
      role: "user",
      message: { content: [{ type: "text", text: user.content }] },
    }),
  );
  const db = new DatabaseSync(
    await file(".local/share/opencode/opencode.db", ""),
  );
  db.exec(
    "create table session(id,title,directory,time_updated);insert into session values('k','Test','repo',1);create table message(id,session_id,data,time_created);create table part(id,session_id,message_id,data);",
  );
  db.prepare("insert into message values('m','k',?,1)").run(
    JSON.stringify({ role: "user" }),
  );
  db.prepare("insert into part values('a','k','m',?)").run(
    JSON.stringify({ type: "text", text: user.content }),
  );
  db.close();
  for (const source of [
    "claude",
    "codex",
    "kimi",
    "gemini",
    "opencode",
    "cursor",
  ] as const) {
    const { rows } = await c.list(source);
    assert.equal(rows.length, 1, source);
    assert.equal("file" in rows[0], false);
    const p = await c.preview(rows[0].handle, 0, "");
    assert.equal(p.rows.length, 1, source);
    assert.equal(p.rows[0].counts.password, 1, source);
    assert.doesNotMatch(JSON.stringify(p), /example/);
  }
});
test("selection is ordered, deduped, never sent, long excerpts create exclusive local files", async (t) => {
  const { home, file, c } = await fixture(t);
  await file(
    ".kimi/sessions/proj/x/context.jsonl",
    [
      { role: "user", content: "first" },
      { role: "assistant", content: "last" },
      { role: "user", content: "x".repeat(8000) },
    ]
      .map((x) => JSON.stringify(x))
      .join("\n"),
  );
  const b = await c.read((await c.list("kimi")).rows[0].handle);
  await assert.rejects(handoff(b, [-1], home, "en"));
  const s = await handoff(b, [1, 0, 0], home, "en");
  assert(!s.file);
  assert(s.draft.indexOf("first") < s.draft.indexOf("last"));
  await Promise.all([handoff(b, [2], home, "zh"), handoff(b, [2], home, "en")]);
  assert.equal((await readdir(path.join(home, "handoffs"))).length, 2);
});
test("traversal, intermediate directory symlinks, hard links and arbitrary handles fail closed", async (t) => {
  const { home, file, c } = await fixture(t);
  const dest = await file("outside/test.jsonl", "{}");
  await mkdir(path.join(home, ".claude/projects"), { recursive: true });
  await symlink(
    path.dirname(dest),
    path.join(home, ".claude/projects/bad"),
    "junction",
  );
  await assert.rejects(checked(home, path.resolve(home, "../escape")));
  await assert.rejects(
    openSource(home, path.join(home, ".claude/projects/bad/test.jsonl")),
  );
  await link(dest, path.join(home, "alias"));
  await assert.rejects(openSource(home, dest));
  await assert.rejects(c.read(dest));
  assert.equal((await c.list("claude")).rows.length, 0);
  assert.equal(await readFile(dest, "utf8"), "{}");
});
test("stream skips oversize and corrupt records and paginates a long session", async (t) => {
  const { home, file, c } = await fixture(t);
  const p = await file(
    ".claude/projects/app/s.jsonl",
    "x".repeat(2500000) +
      "\n{\n" +
      Array.from({ length: 4800 }, (_, i) =>
        JSON.stringify({ type: "user", message: { content: "row " + i } }),
      ).join("\n"),
  );
  const r = await transcript(home, p, "claude");
  assert.equal(r.skipped, 2302);
  assert.equal(r.messages.length, 2500);
  const { rows } = await c.list("claude", "s", "app");
  assert.equal((await c.preview(rows[0].handle, 8, "row")).rows.length, 8);
  c.dispose();
  await assert.rejects(c.read(rows[0].handle));
});
test("immutable SQLite view rejects writes and creates no sidecars", async (t) => {
  const { home, file } = await fixture(t);
  const p = await file("test.db", "");
  const db = new DatabaseSync(p);
  db.exec("create table t(x)");
  db.close();
  await assert.rejects(
    snapshot(home, p, (x) => x.exec("insert into t values(1)")),
  );
  assert.deepEqual(await readdir(home), ["test.db"]);
});
test("Cursor plain text, Kimi committed rows, Gemini JSONL and refresh", async (t) => {
  const { c, file } = await fixture(t);
  assert.equal((await c.list("cursor")).total, 0);
  await file(
    ".cursor/projects/p/agent-transcripts/x.txt",
    "user:\nq\nassistant:\na",
  );
  assert.equal((await c.list("cursor")).total, 0);
  const row = (await c.list("cursor", "", "", 0, true)).rows[0];
  assert.equal((await c.read(row.handle)).messages.length, 2);
  await file(
    ".kimi-code/sessions/p/s/agents/main/wire.jsonl",
    JSON.stringify({
      type: "human.agent.message.appended",
      message: { message: { role: "user", content: "ok" } },
    }),
  );
  await file(
    ".gemini/tmp/p/chats/session-s.jsonl",
    JSON.stringify({ type: "gemini", content: "ok" }),
  );
  for (const s of ["kimi", "gemini"] as const)
    assert.equal(
      (await c.read((await c.list(s)).rows[0].handle)).messages[0].text,
      "ok",
    );
});
test("large catalogs page without reindexing and invalidate old selections on explicit refresh", async (t) => {
  const { file, c } = await fixture(t);
  for (let i = 0; i < 10; i++)
    await Promise.all(
      Array.from({ length: 60 }, (_, j) =>
        file(
          ".cursor/projects/demo/agent-transcripts/" + (60 * i + j) + ".txt",
          "user:\nexample",
        ),
      ),
    );
  const first = await c.list("cursor");
  assert.equal(first.total, 600);
  assert.equal(first.rows.length, 20);
  const second = await c.list("cursor", "", "", 20);
  assert(
    !second.rows.some((x) => first.rows.find((y) => y.handle === x.handle)),
  );
  const id = first.rows[0].handle,
    preview = await c.preview(id, 0, "");
  assert.equal(c.selection(id, preview.revision).messages.length, 1);
  assert.throws(() => c.selection(id, "wrong"));
  await c.list("cursor", "", "", 0, true);
  assert.throws(() => c.selection(id, preview.revision));
});
