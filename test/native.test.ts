import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import vm from "node:vm";
test("native registration, event routing, timer cleanup and safe fallback", async () => {
  const result = await build({
    entryPoints: ["src/hooks/register.tsx"],
    format: "cjs",
    bundle: true,
    write: false,
    jsx: "automatic",
    external: ["@minimax/*"],
  });
  const out = { exports: { register: (_on: Function) => {} } };
  const host = {
    defineState: (x: unknown) => x,
    jsx: (_: unknown, p: object) => p,
    jsxs: (_: unknown, p: object) => p,
  };
  vm.runInNewContext(result.outputFiles[0].text, {
    module: out,
    require: () => host,
  });
  const hooks = new Map<string, Function>();
  out.exports.register((name: string, ...args: Function[]) =>
    hooks.set(name, args.at(-1)!),
  );
  const values: Record<string, unknown> = { live: "", prefs: "", armed: false };
  let tick: Function = () => {},
    elapsed = 500,
    registered = 0,
    disposed = 0;
  const ctx = {
    state: {
      set: (k: string, v: unknown) => {
        values[k] = v;
      },
      get: (k: string) => values[k],
      update: (k: string, f: Function) => {
        values[k] = f(values[k]);
      },
    },
    session: { model: "unit" },
    clock: {
      every: (_n: number, fn: Function) => {
        tick = fn;
        registered++;
        return { dispose: () => disposed++ };
      },
      now: () => elapsed,
    },
    ui: { invalidate() {} },
  };
  const emit = (k: string, o = {}) => hooks.get(k)!(ctx, o);
  await emit("session.start");
  for (const turnId of ["a", "b"]) {
    await emit("turn.start", { turnId, startedAt: elapsed });
    elapsed += 300000;
    await tick();
    assert.equal(JSON.parse(String(values.live)).alerts[0].rule, "idle");
    await emit("turn.complete", {
      turnId,
      status: "completed",
      durationMs: 100,
    });
  }
  await tick();
  assert.equal(registered, 1);
  assert.equal(disposed, 1);
  values.prefs = JSON.stringify({ safe: true });
  await emit("turn.start", { turnId: "safe", startedAt: elapsed });
  assert.equal(registered, 1);
  assert.equal(JSON.parse(String(values.live)).turns.length, 2);
});
