import { test } from "node:test";
import assert from "node:assert/strict";
import { archive, locate, type Archived } from "../src/core/archive";
import { selectTurns, type Turn } from "../src/core/metrics";
const t: Turn = {
  id: "original",
  status: "error",
  model: "A",
  start: 10,
  end: 50,
  last: 40,
  issues: ["failed"],
  overlaps: [],
  repeat: 0,
  fail: 1,
  tools: [
    {
      id: "raw",
      name: "edit",
      signature: "secret",
      file: "private",
      start: 15,
      status: "error",
      reason: "timeout",
      ms: 2,
    },
  ],
};
test("bounded archive drops argument digests, absolute paths and host identifiers, and filters anomalies", () => {
  let rows: Archived[] = [];
  for (let i = 0; i < 200; i++)
    rows = archive(
      rows,
      { ...t, id: "original" + i },
      "/home/person/repo",
      "sensitive-session",
    );
  assert(rows.length <= 100 && rows.length > 0);
  assert.doesNotMatch(
    JSON.stringify(rows),
    /sensitive|raw|original|secret|private|person/,
  );
  assert.equal(selectTurns(rows, "repo", "A", 1, true).length, rows.length);
  assert.equal(selectTurns(rows, "repo", "B", 1, true).length, 0);
  assert.equal(rows[0].tools[0].reason, "timeout");
});
test("anomaly opens the matching child even when turn ids repeat", () => {
  assert.deepEqual(
    locate([{ ...t, agent: "sub" }, ...Array(7).fill(t)], "original", "sub"),
    { page: "diagnostics", offset: 6, selected: "originalsub" },
  );
  assert.equal(locate([], "unknown"), undefined);
});
