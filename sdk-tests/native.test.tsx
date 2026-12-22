import {
  test,
  mount,
  press,
  find,
  expect,
  runCommand,
  listCommands,
} from "@minimax/mcode-plugin-extension/testing";
import { register } from "./register";
test("native entry and command", async () => {
  const site = await mount({ register, site: "above-prompt" });
  expect(find(site, { label: "XTools" })).toBeDefined();
  await press(site, { label: "XTools" });
  expect(site.effects.some((x) => x.type === "ui.open")).toEqual(true);
  expect((await listCommands(site)).length).toEqual(1);
});
test("pane tabs and insertion preserve draft", async () => {
  const site = await mount({
    register,
    site: "pane",
    id: "minimax-code-xtools",
    composer: { draft: "old" },
    state: { prefs: JSON.stringify({ lang: "en" }) },
  });
  for (const page of [
    "diagnostics",
    "alerts",
    "agents",
    "settings",
    "snippets",
  ])
    await runCommand(site, "xtools", page);
  const zh = !!find(site, { label: "新增" });
  await press(site, { label: zh ? "新增" : "New" });
  await press(site, { label: zh ? "标题" : "Title" }, "hello");
  await press(
    site,
    { label: zh ? "正文 · {{变量}}" : "Body · {{variable}}" },
    "text",
  );
  await press(site, { label: zh ? "保存" : "Save" });
  await press(site, { label: zh ? "插入草稿" : "Append" });
  expect(
    site.effects.some((x) => x.type === "prompt.fill" && x.mode === "append"),
  ).toEqual(true);
  expect(site.diagnostics).toEqual([]);
});
