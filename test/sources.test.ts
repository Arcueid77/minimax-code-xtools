import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { zstdCompressSync } from "node:zlib";
import { DatabaseSync } from "node:sqlite";
import { sources, type Source } from "../src/core/sources";
import { Catalog } from "../src/node/catalog";
const secret = "password=fictional";
const nested = { role: "user", content: secret };
const projectRow = { type: "user", message: nested };
const event = { type: "message", message: nested };
const buddy = { type: "message", ...nested };
const entries: Partial<Record<Source, [string, unknown]>> = {
  workbuddy: [".workbuddy/projects/p/s.jsonl", buddy],
  codebuddy: [".codebuddy/projects/p/s.jsonl", buddy],
  copilot: [
    ".copilot/session-state/id/events.jsonl",
    { type: "user.message", data: nested },
  ],
  openclaw: [".openclaw/agents/main/sessions/p.jsonl", event],
  agy: [
    ".gemini/antigravity-cli/brain/id/.system_generated/logs/transcript_full.jsonl",
    {
      type: "USER_INPUT",
      content: "hidden<USER_REQUEST>" + secret + "</USER_REQUEST>",
    },
  ],
  grokbuild: [
    ".grok/archived_sessions/p/s/chat_history.jsonl",
    { type: "user", content: secret },
  ],
  dsh: [
    ".dsh/sessions/p/s/session.v2.jsonl.zstd",
    { type: "user/message", data: nested },
  ],
  qoder: [".qoder-cn/projects/p/s.jsonl", projectRow],
  omp: [".omp/profiles/main/agent/sessions/p/s.jsonl", event],
  cowork: [
    "AppData/Roaming/Claude/local-agent-mode-sessions/team/p/short/audit.jsonl",
    projectRow,
  ],
  qwen: [
    ".qwen/projects/p/chats/s.jsonl",
    {
      type: "user",
      message: { parts: [{ thought: true, text: "hidden" }, { text: secret }] },
    },
  ],
  pi: [".pi/agent/sessions/p/s.jsonl", event],
  droid: [".factory/sessions/p/s.jsonl", event],
  cline: [
    ".cline/data/tasks/id/ui_messages.json",
    [
      { type: "say", say: "task", text: secret },
      { type: "say", say: "tool", text: "hidden" },
    ],
  ],
  vibe: [".vibe/logs/session/p/messages.jsonl", nested],
};
async function setup(t: { after: (f: () => Promise<void>) => void }) {
  const home = await mkdtemp(path.join(os.tmpdir(), "xtools-sources-"));
  t.after(() => rm(home, { recursive: true, force: true }));
  async function put(file: string, data: string | Buffer) {
    const dest = path.join(home, file);
    await mkdir(path.dirname(dest), { recursive: true });
    await writeFile(dest, data);
    return dest;
  }
  return { home, put, c: new Catalog(home) };
}
test("15 file readers restrict metadata, paths, role and body; Cowork needs a matching sibling", async (t) => {
  const { put, c } = await setup(t);
  assert.equal(sources.length, 24);
  for (const [id, [file, obj]] of Object.entries(entries)) {
    const body = JSON.stringify(obj);
    await put(
      file,
      id === "dsh"
        ? Buffer.concat([
            zstdCompressSync(Buffer.from('{"type":"header"}\n')),
            zstdCompressSync(Buffer.from(body)),
          ])
        : body,
    );
    if (id === "cowork") {
      assert.equal((await c.list("cowork")).total, 0);
      await put(
        path.dirname(path.dirname(file)) + "/local_abc.json",
        JSON.stringify({ sessionId: "local_abc", processName: "short" }),
      );
    }
    const index = await c.list(id as Source, "", "", 0, true);
    assert.equal(index.total, 1, id);
    const p = await c.preview(index.rows[0].handle, 0, "");
    assert.equal(p.total, 1, id);
    assert.equal(p.rows[0].counts.password, 1, id);
    assert.doesNotMatch(JSON.stringify(p), /fictional|hidden/);
  }
  await put(
    ".copilot/session-state/child/events.jsonl",
    JSON.stringify({
      type: "assistant.message",
      data: { agentId: "side", content: "hidden" },
    }),
  );
  const { rows } = await c.list("copilot", "", "", 0, true);
  assert.equal(
    (await c.read(rows.find((x) => x.title === "child")!.handle)).messages
      .length,
    0,
  );
  await put(
    ".pi/agent/sessions/p/s.jsonl",
    [1, 2]
      .map((id) => JSON.stringify({ ...event, id, parentId: "root" }))
      .join("\n"),
  );
  await assert.rejects(
    c.read((await c.list("pi", "", "", 0, true)).rows[0].handle),
    /branch/,
  );
});
test("Hermes, Goose and ZCode use visible rows from read-only snapshots", async (t) => {
  const { put, c } = await setup(t);
  for (const source of ["hermes", "goose", "zcode"] as const) {
    const file =
      source === "hermes"
        ? ".hermes/state.db"
        : source === "goose"
          ? ".local/share/goose/sessions/sessions.db"
          : ".zcode/cli/db/db.sqlite";
    const db = new DatabaseSync(await put(file, ""));
    if (source === "zcode") {
      db.exec(
        "create table session(id,directory,title,time_updated);insert into session values('s','p','title',5);create table message(id,session_id,data,sequence);create table part(id,session_id,message_id,data,sequence)",
      );
      db.prepare("insert into message values(1,'s',?,1)").run(
        JSON.stringify({ role: "assistant" }),
      );
      db.prepare("insert into part values(1,'s',1,?,0)").run(
        JSON.stringify({ type: "text", text: secret }),
      );
    } else if (source === "hermes") {
      db.exec(
        "create table sessions(id,title,source,started_at);insert into sessions values('s','demo','cli',42),('x','x','worker',8); create table messages(id,session_id,role,content,active);insert into messages values(2,'s','user','hidden',0)",
      );
      db.prepare("insert into messages values(1,'s','assistant',?,1)").run(
        secret,
      );
    } else {
      db.exec(
        "create table sessions(id,name,working_dir,updated_at,session_type);insert into sessions values('s','title','project','2026-12-01','user');create table messages(id,session_id,role,content_json,metadata_json)",
      );
      for (const flag of [true, false])
        db.prepare("insert into messages values(1,'s','user',?,?)").run(
          JSON.stringify([{ type: "text", text: flag ? secret : "hidden" }]),
          JSON.stringify({ userVisible: flag }),
        );
    }
    db.close();
    const list = await c.list(source);
    assert.equal(list.total, 1, source);
    const p = await c.preview(list.rows[0].handle, 0, "");
    assert.equal(p.total, 1, source);
    assert.equal(p.rows[0].counts.password, 1, source);
  }
});
