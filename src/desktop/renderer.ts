import {
  useDesktop,
  api,
  bar,
  button,
  cancel,
  check,
  el,
  empty,
  form,
  input,
  line,
  locale,
  muted,
  notify,
  root,
  select,
  t,
  title,
} from "../client/ui";
import { imports } from "../client/import";
import { diagnostics } from "./diagnostics";
import { agents } from "./agents";
import { watcher } from "./alerts";
import { notes } from "../client/notes";
import {
  FeatureManager,
  language,
  settings,
  type Feature,
} from "../core/features";
import { insert, sessionRows } from "./composer";
import { mount } from "./sidebar";
import { bridge } from "./bridge";
import { preferences, type Prefs } from "./preferences";
import { library, checkDraft } from "./library";
import { redact } from "../core/privacy";
declare const XTOOLS_CSS: string;

function start() {
  window.__xtoolsDispose?.();
  const panel = el("div");
  panel.hidden = true;
  panel.setAttribute("data-xtools-panel", "");
  panel.setAttribute("role", "region");
  panel.setAttribute("aria-label", "MiniMax Code XTools");
  const surface = panel.attachShadow({ mode: "closed" });
  const header = el("header"),
    nav = el("nav"),
    main = el("main"),
    status = el("div");
  const style = el("style", XTOOLS_CSS);
  main.tabIndex = -1;
  status.id = "status";
  status.setAttribute("role", "status");
  surface.append(style, header, main, status);
  const rpc = bridge();
  const manager = new FeatureManager();
  const monitor = watcher(
    rpc.request,
    () => panel.hidden,
    () => sidebar.close(false),
    () => {
      nextPage = "alerts";
      sidebar.open();
    },
  );
  let nextPage = "home";
  let prefs = preferences(),
    page = "home",
    ready = false;
  const views: Partial<Record<Feature, () => unknown>> = {
    diagnostics: () => diagnostics(manager.has("memory")),
    agents,
    alerts: () =>
      monitor.view(prefs.features, (features) => save({ ...prefs, features })),
    import: imports,
    memory: notes,
    snippets: () =>
      library(prefs.snippets, (snippets) => save({ ...prefs, snippets })),
  };
  for (const id of Object.keys(views) as Feature[])
    manager.register({ id, start: () => {} });
  useDesktop({
    surface,
    request: rpc.request,
    insert: (text) => {
      if (insert(text)) sidebar.close(false);
      else
        notify(
          t(
            "追加未确认。请核对当前输入框，必要时复制预览。",
            "Insertion unconfirmed. Check the editor or copy the preview.",
          ),
        );
    },
    navigate: (id) => {
      const b = sessionRows().get(id);
      if (!b)
        return notify(
          t(
            "原会话未在左栏中显示",
            "The session is not visible in the sidebar",
          ),
        );
      sidebar.close(false);
      b.click();
    },
  });
  const dark = matchMedia("(prefers-color-scheme: dark)");
  function theme() {
    const html = document.documentElement;
    const choice =
      html.dataset.theme ||
      document.body?.dataset.theme ||
      (html.classList.contains("dark")
        ? "dark"
        : html.classList.contains("light")
          ? "light"
          : "");
    panel.dataset.theme =
      prefs.theme === "auto"
        ? choice === "dark" || (!choice && dark.matches)
          ? "dark"
          : "light"
        : prefs.theme;
    panel.classList.toggle("dense", prefs.compact);
  }
  async function save(value: Prefs) {
    prefs = await api<Prefs>("configure", value);
    monitor.reconcile(prefs.features);
    manager.reconcile(prefs.features);
    theme();
  }
  function labels(): Record<string, string> {
    return {
      home: t("概览", "Overview"),
      diagnostics: t("运行诊断", "Diagnostics"),
      agents: t("Agent 监控", "Agents"),
      alerts: t("预警", "Alerts"),
      import: t("会话导入", "Handoff"),
      memory: t("项目记忆", "Memory"),
      snippets: t("提示词", "Snippets"),
      settings: t("设置", "Settings"),
    };
  }
  function home() {
    title(
      t("会话速览", "Session overview"),
      t(
        "仅列出客户端左栏中已加载的会话。星标单独保存在本机。",
        "Only loaded sidebar sessions appear here. Stars stay local to XTools.",
      ),
    );
    const f = form(draw),
      q = input(f, t("查找会话", "Find sessions"));
    const filter = select(
      f,
      t("状态", "Status"),
      [
        ["", t("全部", "All")],
        ["star", t("星标", "Starred")],
        ["attention", t("需要处理", "Needs attention")],
      ],
      "",
    );
    const rows = el("section");
    function draw() {
      rows.replaceChildren();
      const stars = prefs.stars;
      const sessions = [...sessionRows()].sort(
        ([a], [b]) => Number(stars.includes(b)) - Number(stars.includes(a)),
      );
      for (const [id, b] of sessions) {
        const name = redact(b.innerText.trim()).text || t("未命名", "Untitled");
        const state =
          b.querySelector<HTMLElement>("[data-session-indicator]")?.dataset
            .sessionIndicator ?? "";
        const favorite = stars.includes(id);
        if (
          !name.toLowerCase().includes(q.value.trim().toLowerCase()) ||
          (filter.value === "star" && !favorite) ||
          (filter.value === "attention" &&
            !["error", "needs-input", "awaiting-approval"].includes(state))
        )
          continue;
        const r = el("article");
        const star = button(
          favorite ? "★" : "☆",
          async () => {
            await save({
              ...prefs,
              stars: favorite ? stars.filter((s) => s !== id) : [id, ...stars],
            });
            draw();
          },
          "quiet",
        );
        star.setAttribute(
          "aria-label",
          (favorite ? t("取消星标", "Unstar") : t("星标", "Star")) + " " + name,
        );
        star.setAttribute("aria-pressed", String(favorite));
        r.append(
          line(
            bar(star, el("strong", name), el("small", state, "accent")),
            button(t("打开", "Open"), () => {
              if (b.isConnected) {
                sidebar.close(false);
                b.click();
              }
            }),
          ),
        );
        rows.append(r);
      }
      if (!rows.childElementCount) empty(rows);
    }
    q.oninput = draw;
    filter.onchange = draw;
    f.append(button(t("刷新", "Refresh"), draw));
    if (manager.has("snippets"))
      f.append(
        button(t("检查草稿敏感信息", "Check draft for secrets"), checkDraft),
      );
    root.append(f, rows);
    draw();
  }
  function configure() {
    title(
      labels().settings,
      t(
        "仅影响 XTools。安全模式暂停所有功能，保留设置入口。",
        "Applies to XTools only. Safe mode pauses features and keeps Settings available.",
      ),
    );
    const f = form(commit);
    const lang = select(
      f,
      t("语言", "Language"),
      [
        ["auto", t("跟随客户端", "Follow client")],
        ["zh", "中文"],
        ["en", "English"],
      ],
      prefs.features.lang,
    );
    const mode = select(
      f,
      t("外观", "Appearance"),
      [
        ["auto", t("跟随客户端", "Follow client")],
        ["dark", t("深色", "Dark")],
        ["light", t("浅色", "Light")],
      ],
      prefs.theme,
    );
    const dense = check(f, t("紧凑间距", "Compact"), prefs.compact);
    const options = bar();
    const toggles = (Object.keys(views) as Feature[]).map(
      (id) =>
        [
          id,
          check(options, labels()[id], !prefs.features.disabled.includes(id)),
        ] as const,
    );
    const safe = check(
      options,
      t("安全模式", "Safe mode"),
      prefs.features.safe,
    );
    async function commit() {
      await save({
        ...prefs,
        compact: dense.checked,
        theme: mode.value,
        features: settings({
          ...prefs.features,
          safe: safe.checked,
          lang: lang.value,
          disabled: toggles.filter(([, c]) => !c.checked).map(([k]) => k),
        }),
      });
      show("settings");
      notify(t("已保存", "Saved"));
    }
    root.append(
      f,
      el("h2", t("功能", "Features")),
      options,
      bar(
        button(t("保存", "Save"), commit, "primary"),
        button(t("恢复默认配置", "Restore defaults"), async () => {
          await save({
            ...prefs,
            compact: false,
            theme: "auto",
            features: settings(),
          });
          show("settings");
        }),
      ),
      muted(
        t(
          "数据仅保存在本机的 ~/.minimax-code-xtools/desktop。关闭工具箱会清空预览。",
          "Local data lives under ~/.minimax-code-xtools/desktop. Closing clears previews.",
        ),
      ),
    );
  }
  function show(key: string) {
    cancel();
    notify("");
    locale(
      language(
        prefs.features,
        document.documentElement.lang || navigator.language,
      ) === "en",
    );
    page = prefs.features.safe ? "settings" : key;
    const names = labels();
    header.replaceChildren(
      el("strong", "XTools"),
      nav,
      button(t("关闭", "Close"), () => sidebar.close(), "quiet"),
    );
    nav.replaceChildren();
    for (const id of Object.keys(names)) {
      if (
        id !== "settings" &&
        (prefs.features.safe || (id !== "home" && !manager.has(id as Feature)))
      )
        continue;
      const b = button(names[id], () => show(id));
      if (id === page) b.setAttribute("aria-current", "page");
      nav.append(b);
    }
    panel.scrollTop = 0;
    const action =
      page === "settings"
        ? configure
        : page === "home"
          ? home
          : views[page as Feature];
    void Promise.resolve(action?.()).catch((e) => {
      if (e.name !== "AbortError")
        notify(t("读取失败，请重试", "Read failed. Please retry."));
    });
  }
  async function open() {
    locale(
      language(
        prefs.features,
        document.documentElement.lang || navigator.language,
      ) === "en",
    );
    header.replaceChildren(
      el("strong", "XTools"),
      button(t("关闭", "Close"), () => sidebar.close()),
    );
    title(t("正在加载…", "Loading…"), "");
    try {
      prefs = await api<Prefs>("preferences");
      if (panel.hidden) return;
      manager.reconcile(prefs.features);
      theme();
      ready = true;
      show(nextPage);
      nextPage = "home";
    } catch (e) {
      if ((e as Error).name !== "AbortError")
        title(
          "XTools",
          t(
            "本地服务不可用，请检查启动窗口及个人设置文件。",
            "Local service unavailable. Check the launcher and preferences file.",
          ),
        );
    }
  }
  function hide() {
    cancel();
    notify("");
    root.replaceChildren();
    header.replaceChildren();
    nav.replaceChildren();
    manager.dispose();
    prefs = preferences();
    if (ready)
      void rpc.request("forget", {}, AbortSignal.timeout(3000)).catch(() => {});
    ready = false;
  }
  const sidebar = mount(panel, () => void open(), hide, theme);
  dark.addEventListener("change", theme);
  surface.addEventListener("keydown", (e) => e.stopPropagation());
  surface.addEventListener("click", (e) => e.stopPropagation());
  window.__xtoolsDispose = () => {
    monitor.stop();
    sidebar.dispose();
    dark.removeEventListener("change", theme);
    rpc.dispose();
    delete window.__xtoolsDispose;
  };
}
if (document.readyState === "loading")
  document.addEventListener("DOMContentLoaded", start, { once: true });
else start();
