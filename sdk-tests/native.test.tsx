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

test("replays turn, child roster and threshold UI", async () => {
  const turn = {
    id: "t",
    start: 10,
    end: 1800,
    last: 1700,
    status: "completed",
    duration: 1790,
    tools: [{ name: "edit", id: "e", status: "error", ms: 5 }],
    issues: ["turn"],
    overlaps: [],
    usage: {
      inputTokens: 300,
      outputTokens: 120,
      cacheReadTokens: 160,
      cacheWriteTokens: 0,
    },
  };
  const live = JSON.stringify({
    turns: [turn, { ...turn, id: "child", agent: "a" }],
    alerts: [],
    last: {},
    muted: {},
    context: { window: 1000, percent: 30 },
  });
  const site = await mount({
    register,
    site: "pane",
    id: "minimax-code-xtools",
    state: { live },
    agent: {
      list: () => [
        { id: "b", type: "task", status: "running", description: "Plan" },
      ],
    },
  });
  await runCommand(site, "xtools", "diagnostics");
  expect(find(site, { text: /300/ })).toBeDefined();
  await runCommand(site, "xtools", "agents");
  expect(find(site, { text: /Plan/ })).toBeDefined();
  await runCommand(site, "xtools", "alerts");
  expect(find(site, { type: "Switch" })).toBeDefined();
  expect(site.diagnostics).toEqual([]);
});
test("diagnostics exposes separate history views and opt-in controls", async () => {
  const site = await mount({
    register,
    site: "pane",
    id: "minimax-code-xtools",
  });
  await runCommand(site, "xtools", "diagnostics");
  const zh = !!find(site, { label: "跨会话历史" });
  await press(site, { label: zh ? "跨会话历史" : "Across sessions" }, true);
  await press(site, { label: zh ? "我的需求" : "My prompts" }, true);
  expect(
    find(site, { label: zh ? "项目或需求" : "Project or prompt" }),
  ).toBeDefined();
  await runCommand(site, "xtools", "settings");
  await press(
    site,
    {
      label: zh
        ? "保存我的需求正文（自动脱敏）"
        : "Save my prompt text (redacted)",
    },
    true,
  );
  await press(site, { label: zh ? "清除需求正文" : "Erase prompts" });
  await press(site, {
    label: zh ? "确认清除 · 清除需求正文" : "Confirm · Erase prompts",
  });
  expect(site.diagnostics).toEqual([]);
});
