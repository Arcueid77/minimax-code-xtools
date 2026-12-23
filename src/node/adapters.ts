import type { Source } from "../core/sources";
type Row = Record<string, unknown>;
const obj = (x: unknown): Row => (x && typeof x === "object" ? (x as Row) : {});
function request(payload: unknown, key: string) {
  if (typeof payload !== "string") return payload;
  const tag = "<" + key + ">";
  return payload.includes(tag)
    ? payload
        .split(tag)
        .at(-1)!
        .split("</" + key + ">")[0]
        .trim()
    : payload;
}
export function extraMessage(
  source: Source,
  r: Row,
): [unknown, unknown] | undefined {
  const d = obj(r.data),
    m = obj(r.message);
  if (
    r.injected ||
    r.isMeta ||
    r.isSidechain ||
    m.isMeta ||
    m.injected ||
    r.visibility === "llm_only" ||
    m.visibility === "llm_only"
  )
    return;
  switch (source) {
    case "workbuddy":
    case "codebuddy":
      if (r.type !== "message" || obj(r.providerData).isMeta) return;
      return [
        r.role,
        r.role === "user" ? request(r.content, "user_query") : r.content,
      ];
    case "qoder":
    case "cowork":
      if (r.type === "user" || r.type === "assistant")
        return [m.role ?? r.type, m.content];
      break;
    case "pi":
    case "omp":
    case "openclaw":
    case "droid":
      if (r.type === "message") return [m.role, m.content];
      break;
    case "grokbuild":
      return [r.type, r.content];
    case "qwen":
      if (
        r.type === "user" &&
        r.subtype &&
        !["mid_turn_user_message", "at_command"].includes(String(r.subtype))
      )
        return;
      return [r.type, m.parts];
    case "vibe":
      return [
        r.role,
        r.role === "user" ? (r.input_text ?? r.content) : r.content,
      ];
    case "copilot":
      if (r.agentId || d.agentId || d.parentToolCallId) return;
      if (r.type === "user.message" || r.type === "assistant.message")
        return [r.type.split(".")[0], d.content];
      break;
    case "agy":
      if (r.type === "USER_INPUT")
        return ["user", request(r.content, "USER_REQUEST")];
      if (r.type === "PLANNER_RESPONSE") return ["assistant", r.content];
      break;
    case "dsh":
      if (r.surfaceOp === "replace" || obj(r.surfaceOp).op === "replace")
        return;
      if (
        r.type === "user/message" &&
        (!obj(d.source).kind || obj(d.source).kind === "user")
      )
        return ["user", d.content];
      if (r.type === "assistant/message")
        return ["assistant", obj(d.message).content];
      break;
    case "cline":
      if (r.type !== "say" || r.partial) return;
      if (r.say === "task" || r.say === "user_feedback")
        return ["user", r.text];
      if (r.say === "text" || r.say === "completion_result")
        return ["assistant", r.text];
  }
}
