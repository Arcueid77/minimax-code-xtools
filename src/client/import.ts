import {
  api,
  cancel,
  append,
  bar,
  button,
  check,
  el,
  empty,
  form,
  input,
  line,
  muted,
  pager,
  root,
  select,
  stamp,
  t,
  title,
} from "./ui";
import type { Catalog } from "../node/catalog";
type List = Awaited<ReturnType<Catalog["list"]>>;
type Preview = Awaited<ReturnType<Catalog["preview"]>>;
export function imports() {
  title(
    t("会话导入", "Session handoff"),
    t(
      "选择来源后再读取。本地只读，生成可审阅的摘录，不迁移原会话。",
      "Read on demand. Prepare excerpts locally without migrating the original session.",
    ),
  );
  const results = el("section"),
    preview = el("section");
  const options = [
    ["claude", "Claude Code"],
    ["codex", "Codex CLI"],
    ["kimi", "Kimi Code"],
    ["gemini", "Gemini CLI"],
    ["opencode", "OpenCode"],
    ["cursor", "Cursor · " + t("文本记录", "transcripts")],
  ];
  const controls = form(() => load(0));
  const source = select(controls, t("来源", "Source"), options, "claude");
  const project = input(controls, t("项目", "Project")),
    q = input(controls, t("标题或 ID", "Title or ID"));
  const scan = button(t("查找会话", "Find sessions"), () => load(0), "primary");
  controls.append(
    scan,
    button(t("重新读取", "Rescan"), () => load(0, true)),
  );
  source.onchange = () => {
    cancel();
    results.hidden = false;
    results.replaceChildren();
    preview.replaceChildren();
  };
  root.append(controls, results, preview);
  async function load(offset: number, refresh = false) {
    const data = await api<List>("catalog", {
      source: source.value,
      project: project.value,
      q: q.value,
      offset,
      refresh,
    });
    preview.replaceChildren();
    results.hidden = false;
    results.replaceChildren(
      el(
        "h2",
        source.selectedOptions[0].textContent +
          " · " +
          data.total +
          (data.limited ? "+" : ""),
      ),
    );
    if (!data.total) empty(results);
    for (const r of data.rows) {
      const article = el("article");
      article.append(
        line(
          el("strong", r.title),
          button(t("预览", "Preview"), () => show(r.handle, r.title)),
        ),
        el("small", r.project + " · " + stamp(r.updated)),
      );
      results.append(article);
    }
    results.append(pager(offset, 20, data.total > offset + 20, load));
  }
  async function show(id: string, name: string) {
    let revision = "";
    const selected = new Map<number, Record<string, number>>(),
      list = el("section"),
      action = el("div"),
      draft = el("section");
    const f = form(() => page(0)),
      search = input(f, t("搜索消息正文", "Search message text"));
    f.append(button(t("查找", "Find"), () => page(0)));
    const heading = line(
      el("strong", name),
      button(t("返回列表", "Back to list"), () => {
        results.hidden = false;
        preview.replaceChildren();
      }),
    );
    function selection() {
      const counts: Record<string, number> = {};
      for (const c of selected.values())
        for (const [k, v] of Object.entries(c))
          counts[k] = (counts[k] ?? 0) + v;
      action.replaceChildren(
        bar(
          el("strong", t("已选 ", "Selected ") + selected.size),
          button(t("生成交接", "Prepare handoff"), prepare, "primary"),
          button(t("清空", "Clear"), () => {
            selected.clear();
            list.querySelectorAll("input").forEach((i) => (i.checked = false));
            selection();
          }),
        ),
        muted(
          t("脱敏 · ", "Redactions · ") +
            (Object.entries(counts)
              .map(([k, n]) => k + " × " + n)
              .join(", ") || "0"),
        ),
      );
      draft.replaceChildren();
    }
    async function page(offset: number) {
      const p = await api<Preview>("preview", { id, q: search.value, offset });
      if (revision !== p.revision) selected.clear();
      revision = p.revision;
      results.hidden = true;
      preview.replaceChildren(heading, f, action, draft, list);
      list.replaceChildren(
        muted(
          t("可见消息 ", "Visible messages ") +
            p.total +
            " · " +
            t("跳过或截断 ", "Skipped or dropped ") +
            p.skipped,
        ),
      );
      if (!p.total) empty(list);
      for (const r of p.rows) {
        const item = el("article");
        check(
          item,
          "#" + (r.id + 1) + " · " + r.role + (r.clipped ? " […]" : ""),
          selected.has(r.id),
          (on) => {
            if (on) selected.set(r.id, r.counts);
            else selected.delete(r.id);
            selection();
          },
        );
        item.append(
          el("p", r.text),
          el(
            "small",
            Object.entries(r.counts)
              .map(([k, n]) => k + " × " + n)
              .join(" · "),
            "warn",
          ),
        );
        list.append(item);
      }
      list.append(pager(offset, 8, offset + 8 < p.total, page));
      selection();
    }
    async function prepare() {
      if (!selected.size) {
        draft.replaceChildren(
          muted(t("请先勾选消息", "Select messages first")),
        );
        return;
      }
      const result = await api<{ draft: string; file: boolean }>("handoff", {
        id,
        revision,
        ids: [...selected.keys()],
        lang: document.documentElement.lang,
      });
      draft.replaceChildren();
      const text = input(
        draft,
        result.file
          ? t(
              "Markdown 已保存 · 核对后追加路径",
              "Markdown saved · review file reference",
            )
          : t(
              "交接草稿 · 请检查残留敏感内容",
              "Draft · check for remaining sensitive data",
            ),
        result.draft,
        6,
      );
      draft.append(
        bar(
          button(
            t("追加到输入框", "Append to draft"),
            () => append(text.value),
            "primary",
          ),
        ),
      );
    }
    await page(0);
  }
}
