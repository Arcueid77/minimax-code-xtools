import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addition,
  save,
  merge,
  findSnippets,
  variables,
  expand,
  parseLibrary,
} from "../src/core/snippets";
const one = {
  id: "a",
  title: "A",
  category: "work",
  body: "{{name}}: {{ 内容 }} {{name}}",
  tags: "code",
  star: false,
};
test("library validates each import and does not clobber existing snippets", () => {
  const list = save([], one);
  assert.deepEqual(merge([], JSON.stringify(list)), list);
  assert.throws(() => merge(list, JSON.stringify(list)));
  assert.throws(() => parseLibrary("[null]"));
  assert.throws(() => save(list, { ...one, body: " " }));
  assert.equal(save(list, { ...one, title: "New" })[0].title, "New");
  assert.equal(
    findSnippets(save(list, { ...one, id: "b", star: true }), "CoDe")[0].id,
    "b",
  );
});
test("variables must be provided, insertion is plain text and append only", () => {
  assert.deepEqual(variables(one.body), ["name", "内容"]);
  assert.throws(() => expand(one.body, {}));
  const value = expand(one.body, { name: "$1", 内容: "ok" });
  assert.deepEqual(addition(value), { text: "\n$1: ok $1", mode: "append" });
});
