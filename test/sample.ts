import { mkdir } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import { dirname } from "node:path";
import { local } from "../src/desktop/history";
export async function example(home: string) {
  const file = local(home);
  await mkdir(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`
 CREATE TABLE local_runtime_sessions (session_id,title,workspace_dir,status,updated_at_ms,agent_name,parent_session_id,created_at_ms);
 CREATE TABLE local_runtime_turn_diff_journal (session_id,turn_id,tool_name,tool_call_id,tool_status,created_at_ms,completed_at_ms,paths_json);
 CREATE TABLE local_runtime_turn_ingress (session_id,turn_id,status,accepted_at_ms,completed_at_ms);
 INSERT INTO local_runtime_turn_ingress VALUES ('first','t2','completed',20,70);
 CREATE TABLE local_runtime_token_usage (id integer primary key,session_id,turn_id,model,ts,input_tokens,output_tokens,cache_read_tokens,cache_write_tokens);
 CREATE TABLE local_runtime_message_rows (id integer primary key,session_id,role,turn_id,created_at_ms,data_json);
 INSERT INTO local_runtime_sessions VALUES ('first','sample','/Users/private/acorn','completed',10,'main',NULL,1),('foreign','other','/x','hidden',0,'other',NULL,1);
 INSERT INTO local_runtime_token_usage VALUES (1,'first','t1','alpha',1,200,10,1800,0),(2,'first','t2','alpha',20,1800,20,200,0),(3,'first','t2','beta',30,NULL,8,10,0),(4,'foreign','t3','alpha',40,99,99,99,99);
 `);
  const put = db.prepare(
    "INSERT INTO local_runtime_message_rows(session_id,role,turn_id,created_at_ms,data_json) VALUES(?,?,?,?,?)",
  );
  put.run(
    "first",
    "user",
    "t2",
    20,
    JSON.stringify({ msg_content: "code fragment password=donotshow" }),
  );
  put.run(
    "first",
    "assistant",
    "t2",
    30,
    JSON.stringify({
      msg_content: "hi",
      usage: {
        output_tokens: 100,
        request_duration_ms: 1500,
        decode_duration_ms: 1000,
      },
    }),
  );
  put.run(
    "first",
    "assistant",
    "t1",
    10,
    JSON.stringify({
      msg_content: "done",
      usage: { output_tokens: 50, request_duration_ms: 1200 },
    }),
  );
  put.run(
    "foreign",
    "user",
    "other",
    44,
    JSON.stringify({ msg_content: "private" }),
  );
  db.close();
  return file;
}
