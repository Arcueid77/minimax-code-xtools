import { test } from "node:test";
import assert from "node:assert/strict";
import { settings } from "../src/core/features";
import {
  keys,
  partition,
  withPrompt,
  transfer,
  type PromptRow,
} from "../src/core/journal";
import { archive } from "../src/core/archive";
test("opt-in prompts are redacted, clipped and independently purgeable", () => {
  assert.equal(settings().recordPrompts, false);
  assert.equal(settings({ recordPrompts: "yes" }).recordPrompts, false);
  assert.equal(settings({ recordUsage: false }).recordUsage, false);
  const key = partition("secret-session", true);
  assert(keys(true).includes(key));
  assert(!keys(false).includes(key));
  let rows: PromptRow[] = [];
  for (let i = 0; i < 140; i++)
    rows = withPrompt(
      rows,
      "secret-session",
      "/home/user/demo",
      "t" + i,
      i,
      "password=hide_this " + "x".repeat(5000),
    );
  assert(rows.length < 12 && rows.length > 0);
  assert(!transfer(rows).includes("hide_this"));
  assert.doesNotMatch(transfer(rows), /secret-session|home|t139/);
  const updated = withPrompt(
    rows,
    "secret-session",
    "/home/user/demo",
    "t139",
    139,
    "new",
  );
  assert.equal(updated.filter((r) => r.start === 139).length, 1);
});
test("portable numeric page has no prompts, tool input or raw path", () => {
  const rows = archive(
    [],
    {
      id: "secret-id",
      start: 10,
      last: 20,
      status: "completed",
      issues: [],
      tools: [],
      overlaps: [],
      repeat: 0,
      fail: 0,
      usage: { inputTokens: 20 },
    },
    "/home/user/demo",
    "secret-session",
  );
  const result = transfer(rows);
  assert.doesNotMatch(result, /secret|home|text|outputTokens/);
  assert.equal(JSON.parse(result).items[0].usage.inputTokens, 20);
});
