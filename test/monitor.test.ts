import test from "node:test";
import assert from "node:assert/strict";
import { initial, track, ignore, compact } from "../src/core/monitor";
import { settings } from "../src/core/features";
import {
  usageMetrics,
  requestMetrics,
  agentTotals,
  selectTurns,
} from "../src/core/metrics";
const u = (read: number) => ({
  inputTokens: 10000 - read,
  outputTokens: 500,
  cacheReadTokens: read,
  cacheWriteTokens: 0,
});
function setup() {
  const m = initial(),
    s = settings();
  const start = (turnId = "1", agentId?: string) =>
    track(
      m,
      { type: "start", turnId, startedAt: 100, agentId, model: "m" },
      s,
      100,
    );
  const end = (
    turnId: string,
    usage?: ReturnType<typeof u>,
    agentId?: string,
    status: "error" | "completed" | "aborted" = "completed",
  ) =>
    track(
      m,
      { type: "end", turnId, agentId, status, durationMs: 400, usage },
      s,
      500,
    );
  const call = (
    id: string,
    agentId?: string,
    input: unknown = { command: "same" },
  ) =>
    track(
      m,
      {
        type: "call",
        turnId: "1",
        agentId,
        startedAt: 101,
        toolName: "write",
        toolCallId: id,
        input,
      },
      s,
      110,
    );
  const result = (id: string, status: "error" | "ok" | "denied" = "error") =>
    track(
      m,
      {
        type: "result",
        turnId: "1",
        toolCallId: id,
        status,
        durationMs: 6,
        output: { text: "ENOENT secret" },
      },
      s,
      120,
    );
  return { m, s, start, end, call, result };
}
test("correlated metrics, no invented zeros, reject inconsistent timing", () => {
  assert.deepEqual(usageMetrics(u(4000)), {
    hit: 40,
    tokens: 10500,
    totalInput: 10000,
  });
  assert.equal(usageMetrics({ inputTokens: 1 }).hit, undefined);
  assert.equal(
    requestMetrics({ output_tokens: 12, durationMs: 345 }).tps,
    undefined,
  );
  assert.equal(
    requestMetrics({
      output_tokens: 12,
      request_duration_ms: 300,
      decode_duration_ms: 400,
    }).ttft,
    undefined,
  );
  assert.deepEqual(
    requestMetrics({
      output_tokens: 12,
      request_duration_ms: 800,
      decode_duration_ms: 400,
    }),
    { request: 800, decode: 400, ttft: 400, tps: 30, estimated: true },
  );
});
test("cache drop, turn spike, context, missing and disabled observations", () => {
  const { m, s, start, end } = setup();
  start();
  end("1", u(9000));
  start("2");
  end("2", u(2500));
  assert.equal(m.alerts[0].value, 65);
  s.rules.turn.threshold = 100;
  start("3");
  end("3");
  assert.equal(m.alerts.length, 1);
  start("4");
  end("4", u(0));
  assert.equal(m.alerts[0].rule, "turn");
  track(m, { type: "measure", context: { window: 100, percent: 92 } }, s, 900);
  assert.equal(m.alerts[0].rule, "context");
  s.rules.context.enabled = false;
  track(m, { type: "tick" }, s, 1000);
  assert.equal(m.alerts.length, 2);
});
test("success breaks failure streak, no raw command or tool output, repeated calls debounce", () => {
  const { m, start, call, result } = setup();
  start();
  for (const i of ["a", "b", "c", "d", "e", "f"]) {
    call(i);
    result(i, i === "c" ? "ok" : "error");
    if (i === "e") assert.equal(m.alerts.length, 1);
  }
  assert.deepEqual(
    m.alerts.map((a) => a.rule),
    ["failed", "repeat"],
  );
  assert.equal(m.turns[0].tools[0].reason, "not found");
  assert.doesNotMatch(JSON.stringify(m), /same|secret/);
});
test("different arguments and denied calls do not create false positives", () => {
  const { m, start, call, result } = setup();
  start();
  for (let i = 0; i < 6; i++) {
    call(String(i), undefined, { command: String(i) });
    result(String(i), "denied");
  }
  assert.equal(m.alerts.length, 0);
});
test("idle, long tool, ignore and resume, interruption, cancellation and failures", () => {
  const { m, s, start, call, end } = setup();
  start();
  track(m, { type: "tick" }, s, 190000);
  ignore(m, "idle", 190001);
  track(m, { type: "tick" }, s, 301000);
  assert.equal(m.alerts.length, 0);
  track(m, { type: "tick" }, s, 1200000);
  assert.equal(m.alerts[0].rule, "idle");
  call("a");
  track(m, { type: "tick" }, s, 1200100);
  assert.equal(m.alerts[0].rule, "slow");
  start("2");
  end("2", undefined, undefined, "aborted");
  start("3");
  end("3", undefined, undefined, "error");
  assert.deepEqual(
    m.turns.map((t) => t.status),
    ["interrupted", "aborted", "error"],
  );
});
test("concurrent overlapping writes, usage rank and unknown child model", () => {
  const { m, s, start, call, end } = setup();
  s.rules.agent.threshold = 200;
  for (const agent of ["a", "b"]) {
    start("1", agent);
    call("id", agent, { file_path: "./same" });
  }
  end("1", u(0), "a");
  end("1", undefined, "b");
  assert(m.turns.every((t) => t.overlaps.length === 1 && !t.model));
  assert.equal(m.alerts[0].rule, "agent");
  assert.equal(agentTotals(m.turns)[0].latest.agent, "a");
});
test("bounded history, filter by all dimensions and safe mode", () => {
  const { m, s, start, end } = setup();
  for (let i = 1; i < 300; i++) {
    start(String(i));
    end(String(i), u(1));
  }
  assert(compact(m).turns.length <= 36);
  assert.equal(
    selectTurns(
      m.turns.map((t) => ({ ...t, project: "sample" })),
      "SAM",
      "m",
      101,
    ).length,
    0,
  );
  assert.equal(
    track(m, { type: "tick" }, { ...s, safe: true }, 1000).turns.length,
    0,
  );
});
