import {
  FeatureManager,
  language,
  settings,
  type Feature,
  type Settings,
} from "../core/features";
import {
  api,
  bar,
  button,
  cancel,
  check,
  el,
  locale,
  muted,
  notify,
  root,
  select,
  t,
  title,
  type UIState,
} from "./ui";
import { imports } from "./import";
import { diagnostics } from "./history";
import { stopWatch } from "./observe";
import { notes } from "./notes";
const nav = document.querySelector("nav")!;
const key = "xtools.v1.preferences";
let pref = settings(),
  page: Feature | "home" | "settings" = "home",
  host: UIState = {
    theme: matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light",
    language: navigator.language,
  };
try {
  pref = settings(JSON.parse(localStorage.getItem(key) ?? "{}"));
} catch {}
const manager = new FeatureManager();
const features: Feature[] = ["diagnostics", "import", "memory"];
for (const id of features)
  manager.register({
    id,
    supported: () => typeof fetch === "function",
    start() {
      return () => {
        if (page === id) cancel();
      };
    },
  });
function save(p: Settings) {
  pref = p;
  try {
    localStorage.setItem(key, JSON.stringify(pref));
  } catch {
    notify(t("仅本次有效", "Changes apply to this view only"));
  }
  draw("settings");
  if (pref.safe || pref.disabled.includes("import"))
    void api("forget").catch(() => {});
}
function draw(next: typeof page) {
  stopWatch();
  cancel();
  document.documentElement.dataset.theme = host.theme;
  locale(language(pref, host.language) === "en");
  const missing = manager.reconcile(pref);
  const labels = {
    home: t("概览", "Overview"),
    diagnostics: t("运行诊断", "Diagnostics"),
    import: t("会话导入", "Handoff"),
    memory: t("项目记忆", "Memory"),
    settings: t("功能与设置", "Settings"),
    alerts: "",
    agents: "",
    snippets: "",
  };
  page =
    next === "settings" || next === "home" || manager.has(next) ? next : "home";
  const tabs: (typeof page)[] = [
    "home",
    ...features.filter((f) => manager.has(f)),
    "settings",
  ];
  nav.replaceChildren(
    ...tabs.map((id) => {
      const n = button(labels[id], () => draw(id));
      if (id === page) n.setAttribute("aria-current", "page");
      return n;
    }),
  );
  if (page === "settings") {
    title(
      labels.settings,
      t(
        "轻应用设置保留在本地。原生预警等功能可在输入框上方的 XTools 中管理。",
        "Mini App preferences stay local. Manage native alerts and snippets in XTools above the composer.",
      ),
    );
    const l = bar();
    select(
      l,
      "语言 / Language",
      [
        ["auto", t("跟随客户端", "Follow client")],
        ["zh", "中文"],
        ["en", "English"],
      ],
      pref.lang,
    ).onchange = (e) =>
      save(settings({ ...pref, lang: (e.target as HTMLSelectElement).value }));
    root.append(l);
    const row = el("article");
    check(
      row,
      t("安全模式 · 暂停轻应用功能", "Safe mode · pause Mini App features"),
      pref.safe,
      (safe) => save({ ...pref, safe }),
    );
    root.append(row);
    for (const id of features) {
      const row = el("article");
      check(row, labels[id], !pref.disabled.includes(id), (on) =>
        save({
          ...pref,
          disabled: on
            ? pref.disabled.filter((x) => x !== id)
            : [...pref.disabled, id],
        }),
      );
      if (missing.includes(id))
        row.append(muted(t("当前宿主接口不可用", "Host API unavailable")));
      root.append(row);
    }
    root.append(
      button(t("恢复默认设置", "Restore defaults"), () => save(settings())),
    );
    const erase = el("article");
    erase.append(
      el("h2", t("管理本地历史", "Manage local history")),
      muted(
        t(
          "最多保存 10,000 条导入和观察记录。清除操作会停止所有窗口的记录，不影响项目记忆、原生面板或原会话。",
          "Up to 10,000 imported and observed records. Erasing stops recording in all windows and leaves notes, native history and source chats intact.",
        ),
      ),
    );
    const modes = bar();
    for (const [mode, label] of [
      ["text", t("清除正文", "Erase text")],
      ["usage", t("清除统计", "Erase metrics")],
      ["all", t("清除全部记录", "Erase all records")],
    ]) {
      const b = button(label, async () => {
        if (!b.dataset.confirm) {
          b.dataset.confirm = "yes";
          b.textContent = t("确认 · ", "Confirm · ") + label;
          return;
        }
        const count = await api<number>("erase", { confirm: true, mode });
        delete b.dataset.confirm;
        b.textContent = label;
        notify(t("已清除 ", "Erased ") + count);
      });
      modes.append(b);
    }
    erase.append(modes);
    root.append(erase);
  } else if (page === "diagnostics")
    void diagnostics(manager.has("memory")).catch((e) => {
      if (e?.name !== "AbortError")
        notify(t("本地索引不可用", "Local index unavailable"));
    });
  else if (page === "import") imports();
  else if (page === "memory")
    void notes().catch((e) => {
      if (e?.name !== "AbortError")
        notify(t("读取失败", "Could not read notes"));
    });
  else {
    title(
      t("本地工具箱", "Local tools"),
      t(
        "从聊天中打开可将选中内容追加到草稿。所有发送操作由你确认。",
        "Open from a chat to append selected text. You decide what to send.",
      ),
    );
    if (pref.safe)
      root.append(el("p", t("安全模式已开启", "Safe mode is on"), "warn"));
    const tips = [
      t(
        "查看轮次用量、缓存趋势和已保存的消息",
        "Review turn usage, cache trends and saved messages",
      ),
      t(
        "选取 CLI 历史消息，脱敏后生成交接草稿",
        "Prepare a redacted draft from selected CLI messages",
      ),
      t(
        "整理需求、决策与待办问题",
        "Organize requirements, decisions and open issues",
      ),
    ];
    features.forEach((id, i) => {
      if (manager.has(id)) {
        const row = el("article");
        row.append(
          button(labels[id] + " →", () => draw(id), "quiet"),
          muted(tips[i]),
        );
        root.append(row);
      }
    });
    root.append(
      el("h2", t("在聊天中使用", "In a chat")),
      muted(
        t(
          "在输入框上方选择 XTools 查看预警和 Agent，输入 /xtools snippets 打开提示词库。",
          "Choose XTools above the prompt to see alerts and agents. Use /xtools snippets for the prompt library.",
        ),
      ),
    );
    if (missing.length)
      root.append(
        muted(
          t(
            "部分功能缺少宿主接口，详见设置。",
            "Some host APIs are unavailable. See Settings.",
          ),
        ),
      );
  }
}
draw("home");
let off: { dispose(): void } | undefined;
function apply(ui: UIState) {
  const changed = ui.language !== host.language;
  host = ui;
  document.documentElement.dataset.theme = ui.theme;
  if (changed && pref.lang === "auto") draw(page);
}
try {
  const ui = window.miniapp?.host?.ui;
  if (ui) off = ui.subscribe(apply);
} catch {}
function dispose() {
  stopWatch();
  off?.dispose();
  cancel();
  manager.dispose();
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) stopWatch();
});
window.addEventListener("pagehide", dispose, { once: true });
