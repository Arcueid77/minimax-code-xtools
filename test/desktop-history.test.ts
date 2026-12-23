import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm, readFile, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import {
  messages,
  markdown,
  projectSessions,
  report,
  scope,
  trends,
} from "../src/desktop/history";
import { settings } from "../src/core/features";
import { example } from "./sample";
test("on-demand snapshots, cache drops, requests, model filters, missing metrics and Markdown excerpts", async (t) => {
  const home = await mkdtemp(join(tmpdir(), "xt-hist-"));
  t.after(() => rm(home, { recursive: true, force: true }));
  const file = await example(home);
  const arg = { ids: ["first"] };
  assert.equal((await projectSessions(home, arg)).length, 1);
  const x = await trends(home, arg, settings());
  assert.equal(x.total, 3);
  assert.equal(x.daily[0].tokens, undefined);
  assert.equal(x.requests[0].hit, undefined);
  assert.equal(x.requests[1].delta, -80);
  assert.equal(x.requests[1].alert, true);
  assert.equal(
    (
      await trends(
        home,
        { ...arg, anomaly: true },
        settings({ disabled: ["alerts"] }),
      )
    ).total,
    0,
  );
  assert.equal(
    (await trends(home, { ...arg, model: "alpha" }, settings())).total,
    2,
  );
  assert.doesNotMatch(report(x), /first|alpha|private|sample|password/);
  const { rows } = await messages(home, arg);
  assert.equal(rows.length, 3);
  assert.equal(rows[0].timing.tps, 100);
  assert.equal(rows[0].timing.estimated, true);
  assert.equal(rows[2].timing.tps, undefined);
  assert.equal(
    (await messages(home, { ...arg, requests: true, q: "frag" })).rows.length,
    1,
  );
  const out = await markdown(home, rows);
  assert.doesNotMatch(await readFile(out, "utf8"), /donotshow|private|foreign/);
  assert.deepEqual(await readdir(dirname(file)), ["runtime-state.sqlite"]);
});
test("invalid identifiers and unbounded requests never become SQL", () => {
  for (const ids of [[], ["../x"], ["?')"], Array(101).fill("row"), [false]])
    assert.throws(() => scope({ ids }));
});
