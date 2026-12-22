import test from "node:test";
import assert from "node:assert/strict";
import { FeatureManager, language, settings } from "../src/core/features";
import { redact } from "../src/core/privacy";
test("feature dependencies, cleanup in reverse, reactivation, safe mode", () => {
  const calls: string[] = [];
  const m = new FeatureManager();
  for (const id of ["alerts", "agents"] as const)
    m.register({
      id,
      needs: id === "alerts" ? ["agents"] : [],
      start() {
        calls.push(id);
        return () => calls.push("-" + id);
      },
    });
  m.reconcile(settings());
  m.reconcile(settings());
  m.reconcile(settings({ disabled: ["agents"] }));
  assert.deepEqual(calls, ["agents", "alerts", "-alerts", "-agents"]);
  m.reconcile(settings());
  m.reconcile(settings({ safe: true }));
  m.dispose();
  assert.equal(calls.length, 8);
});
test("missing APIs, startup exceptions and cycles stay isolated", () => {
  const m = new FeatureManager()
    .register({ id: "agents", supported: () => false, start() {} })
    .register({ id: "memory", needs: ["memory"], start() {} })
    .register({
      id: "alerts",
      start() {
        throw Error();
      },
    })
    .register({ id: "snippets", start() {} });
  assert.deepEqual(m.reconcile(settings()), ["agents", "memory", "alerts"]);
  assert(m.has("snippets"));
});
test("validate preferences and fall back to host locale", () => {
  assert.equal(language(settings(), "en-US"), "en");
  assert.equal(language(settings({ lang: "zh" }), "en"), "zh");
  assert.equal(
    settings({ rules: { cache: { threshold: 101 } } }).rules.cache.threshold,
    30,
  );
});
test("never keep credentials or home names in previews", () => {
  const result = redact(
    'Bearer fake123 password="abc def" sk-test123456789 api_key=example https://me:pw@example.org C:\\Users\\someone\\repo\n-----BEGIN PRIVATE KEY-----\nsecret\n-----END PRIVATE KEY-----',
  );
  assert.doesNotMatch(
    result.text,
    /fake|abc|example |test123|me:pw|secret|someone/,
  );
  assert.equal(Object.keys(result.counts).length, 7);
});
test("redacts localized assignments, authentication schemes and CLI flags without losing prose", () => {
  const sample =
    '密码：sensitive 密钥:abcdef API Key: zzz Authorization: Basic YWJjZA== --token cli_test\n"api_key":"test-key"';
  const x = redact(sample);
  assert.doesNotMatch(x.text, /sensitive|abcdef|zzz|YWJjZA|cli_test|test-key/);
  assert.equal(x.counts.basic, 1);
  assert.equal(redact(x.text).text, x.text);
  assert.equal(
    redact("token count and password policy").text,
    "token count and password policy",
  );
});
