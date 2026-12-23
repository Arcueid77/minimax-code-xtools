import { lines, openSource } from "./files";
import { redact } from "../core/privacy";
import { type Source } from "../core/sources";
import { extraMessage } from "./adapters";
export { sources, type Source } from "../core/sources";
export type Message = {
  role: "user" | "assistant";
  text: string;
  counts: Record<string, number>;
  clipped: boolean;
};
export type Row = Record<string, unknown>;
export function record(o: unknown): Row {
  return o && typeof o === "object" && !Array.isArray(o) ? (o as Row) : {};
}
export function parse(s: string) {
  try {
    return record(JSON.parse(s));
  } catch {
    return {};
  }
}
export function content(o: unknown) {
  if (typeof o === "string") return o;
  if (!Array.isArray(o)) return "";
  return o
    .map((p) => (typeof p === "string" ? p : record(p)))
    .filter(
      (p) =>
        typeof p === "string" ||
        (!p.thought &&
          !p.thinking &&
          (!p.type ||
            ["text", "input_text", "output_text"].includes(String(p.type)))),
    )
    .map((p) =>
      typeof p === "string" ? p : typeof p.text === "string" ? p.text : "",
    )
    .join("\n");
}
export function clean(role: unknown, raw: unknown): Message | undefined {
  if (role !== "user" && role !== "assistant") return;
  const text = content(raw).trim();
  if (!text) return;
  const safe = redact(text);
  return {
    role,
    text: safe.text.slice(0, 32000),
    counts: safe.counts,
    clipped: safe.text.length > 32000,
  };
}
function message(source: Source, row: Row) {
  if (!["claude", "codex", "cursor", "gemini", "kimi"].includes(source)) {
    const pair = extraMessage(source, row);
    return pair ? clean(...pair) : undefined;
  }
  let data = row;
  if (source === "codex") {
    if (row.type !== "response_item" || record(row.payload).type !== "message")
      return;
    data = record(row.payload);
  } else if (source === "claude" || source === "cursor") {
    if (row.isMeta || row.isSidechain) return;
    data = row.message ? record(row.message) : row;
  } else if (source === "kimi" && row.message) {
    const m = record(row.message);
    data = m.message ? record(m.message) : m;
  } else if (source === "gemini") {
    return clean(
      row.type === "gemini" ? "assistant" : row.type,
      row.content ?? row.parts,
    );
  }
  if (data.injected || data.visibility === "llm_only") return;
  return clean(data.role ?? row.role ?? row.type, data.content ?? data.text);
}
// Incrementally read objects in Gemini's messages array. A single oversized object
// is discarded without retaining its tail.
async function* arrayRecords(home: string, file: string, signal?: AbortSignal) {
  const f = await openSource(home, file);
  const stream = f.createReadStream({
    encoding: "utf8",
    autoClose: false,
    signal,
  });
  let search = "",
    depth = 0,
    quoted = false,
    slash = false,
    text = "",
    started = false,
    skip = false;
  try {
    for await (const chunk of stream) {
      let part = String(chunk);
      if (!started) {
        search += part;
        const hit = file.endsWith("ui_messages.json")
          ? /^\s*\[/.exec(search)
          : /"messages"\s*:\s*\[/.exec(search);
        if (!hit) {
          search = search.slice(-128);
          continue;
        }
        started = true;
        part = search.slice(hit.index + hit[0].length);
        search = "";
      }
      for (const ch of part) {
        if (!depth && ch === "]") return;
        if (!depth && ch !== "{") continue;
        if (text.length >= 2_000_000) skip = true;
        if (!skip) text += ch;
        if (slash) {
          slash = false;
          continue;
        }
        if (quoted && ch === "\\") {
          slash = true;
          continue;
        }
        if (ch === '"') {
          quoted = !quoted;
          continue;
        }
        if (!quoted && ch === "{") depth++;
        if (!quoted && ch === "}" && !--depth) {
          yield skip ? null : text;
          text = "";
          skip = false;
        }
      }
    }
  } finally {
    stream.destroy();
    await f.close();
  }
}
export type Transcript = {
  messages: Message[];
  skipped: number;
  project?: string;
};
export async function transcript(
  home: string,
  file: string,
  source: Source,
  signal?: AbortSignal,
): Promise<Transcript> {
  const result: Transcript = { messages: [], skipped: 0 };
  let bytes = 0,
    committed = false;
  const wire = file.endsWith("wire.jsonl"),
    plain = file.endsWith(".txt");
  let who = "",
    buffer = "";
  function accept(m?: Message) {
    if (!m) return;
    result.messages.push(m);
    bytes += m.text.length;
    while (bytes > 1_500_000 || result.messages.length > 2500) {
      bytes -= result.messages.shift()!.text.length;
      result.skipped++;
    }
  }
  const parents = new Set<string>();
  const records = file.endsWith(".json")
    ? arrayRecords(home, file, signal)
    : lines(home, file, signal);
  for await (const line of records) {
    if (!line?.trim()) {
      if (line === null) result.skipped++;
      continue;
    }
    if (plain) {
      const match = /^(user|assistant):\s*(.*)$/i.exec(line);
      if (match) {
        accept(clean(who, buffer));
        who = match[1].toLowerCase();
        buffer = match[2];
      } else if (buffer.length < 100000) buffer += "\n" + line;
      continue;
    }
    const row = parse(line);
    if (!Object.keys(row).length) {
      result.skipped++;
      continue;
    }
    if (!result.project) {
      const cwd = row.cwd ?? record(row.payload).cwd;
      if (typeof cwd === "string" && cwd.length < 2000) result.project = cwd;
    }
    if (["pi", "openclaw", "omp", "qwen"].includes(source)) {
      const parent = source === "qwen" ? row.parentUuid : row.parentId;
      if (typeof parent === "string") {
        if (parents.has(parent) || parents.size > 100000)
          throw Error("ambiguous branch");
        parents.add(parent);
      }
    }
    if (
      source === "droid" &&
      row.type === "session_start" &&
      row.callingSessionId
    )
      throw Error("child session");
    if (wire) {
      if (row.type === "agent.switched") throw Error("branch unsupported");
      if (
        ["agent.message.appended", "human.agent.message.appended"].includes(
          String(row.type),
        )
      ) {
        if (!committed) {
          result.messages = [];
          bytes = 0;
          committed = true;
        }
      } else if (committed || row.type !== "context.append_message") continue;
    }
    if (source === "gemini" && (row.$rewindTo || row.$patch))
      throw Error("rewind unsupported");
    accept(message(source, row));
  }
  if (plain) accept(clean(who, buffer));
  return result;
}
