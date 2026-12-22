import {
  api,
  append,
  bar,
  button,
  check,
  el,
  empty,
  form,
  input,
  jump,
  line,
  muted,
  pager,
  root,
  select,
  stamp,
  t,
  title,
  notify,
} from "./ui";
import type { History, Messages } from "../node/history";
import { editNote } from "./notes";
type Info = History["info"];
const n = (v?: number, unit = "") =>
  v == null ? "—" : String(Math.round(v * 10) / 10) + unit;
function metrics(pairs: string[][]) {
  const m = el("div", "", "metrics");
  for (const [label, value] of pairs) {
    const b = el("div");
    b.append(el("small", label), el("b", value));
    m.append(b);
  }
  return m;
}
export function diagnostics(memory: boolean) {
  title(
    t("运行诊断", "Diagnostics"),
    t(
      "按需读取最近 50 个可见用户会话。选择请求或消息时，读取该会话的本机只读快照，可能稍有延迟。",
      "List up to 50 visible chats on demand. Requests and messages use the selected chat’s local read-only snapshot, which may lag.",
    ),
  );
  const list = el("section"),
    detail = el("section"),
    f = form(load);
  const project = input(f, t("项目", "Project")),
    q = input(f, t("会话标题", "Session title"));
  const since = select(
    f,
    t("时间", "Period"),
    [
      ["0", t("不限", "All")],
      ["1", t("近 24 小时", "Last 24h")],
      ["7", t("近 7 天", "7 days")],
      ["30", t("近 30 天", "30 days")],
    ],
    "0",
  );
  const start = () =>
    +since.value ? Date.now() - Number(since.value) * 86400000 : 0;
  f.append(button(t("读取会话", "Load sessions"), load, "primary"));
  root.append(f, list, detail);
  async function load() {
    const rows = await api<Info[]>("sessions", {
      q: q.value,
      project: project.value,
      since: start(),
    });
    list.hidden = false;
    detail.replaceChildren();
    list.replaceChildren();
    if (!rows.length) empty(list);
    for (const info of rows) {
      const item = el("article");
      item.append(
        line(el("strong", info.title), el("small", info.status)),
        el("small", info.project + " · " + stamp(info.at)),
        bar(
          button(t("请求分析", "Requests"), () => requests(info)),
          button(t("历史消息", "Messages"), () => messages(info)),
          button(t("我的需求", "My prompts"), () => messages(info, "", true)),
          button(t("最近回复", "Last reply"), () => last(info), "quiet"),
          button(t("打开", "Open"), () => jump(info.id), "quiet"),
        ),
      );
      list.append(item);
    }
  }
  function show(info: Info, ...children: Node[]) {
    list.hidden = true;
    detail.replaceChildren(
      line(
        el("strong", info.title),
        button(t("返回会话列表", "All sessions"), () => {
          detail.replaceChildren();
          list.hidden = false;
        }),
      ),
      muted(info.project),
      ...children,
    );
  }
  async function last(info: Info) {
    const r = await api<{ answer: string }>("last", { id: info.id });
    const edit = el("div");
    show(info, el("p", r.answer || "—"), edit);
    if (memory && r.answer) detail.append(bookmark(edit, info, r.answer, ""));
  }
  function bookmark(edit: HTMLElement, info: Info, text: string, turn: string) {
    return button(t("收藏", "Bookmark"), () =>
      editNote(
        edit,
        { session: info.id, project: info.project, text, turn },
        () => notify(t("已保存书签", "Bookmark saved")),
      ),
    );
  }
  async function requests(info: Info) {
    const controls = form(() => page(0)),
      model = input(controls, t("模型", "Model"));
    const only = check(
        controls,
        t("缓存骤降 ≥ 30 个百分点", "Cache drop ≥ 30 pp"),
        false,
      ),
      out = el("div");
    controls.append(button(t("筛选", "Filter"), () => page(0)));
    async function page(offset: number) {
      const filter = {
        id: info.id,
        model: model.value,
        anomalies: only.checked,
        since: start(),
        offset,
      };
      const data = await api<History>("history", filter);
      show(info, controls, out);
      const download = button(
        t("导出本页脱敏 JSON", "Export redacted page"),
        async () => {
          const path = await api<string>("diagnostic", filter);
          notify(t("已保存到 ", "Saved to ") + path);
        },
      );
      out.replaceChildren(
        line(
          el(
            "h2",
            t("请求 ", "Requests ") + data.total + (data.limited ? "+" : ""),
          ),
          download,
        ),
        muted(
          t(
            "记录值 · 命中率按读取量占全部输入计算。点击轮次查看同轮消息和计时。",
            "Recorded counts · cache reads as a share of all input. Open a turn for per-message timing.",
          ),
        ),
      );
      if (!data.total) empty(out);
      const hits = data.requests
        .slice()
        .reverse()
        .map((r) => n(r.rate, "%"));
      if (hits.length)
        out.append(
          el(
            "p",
            t("命中率 · 早 → 晚  ", "Cache · oldest first  ") +
              hits.join("  ›  "),
            "accent",
          ),
        );
      for (const r of data.requests) {
        const row = el("article"),
          u = r.usage;
        row.append(
          line(el("strong", r.model), el("small", stamp(r.at))),
          metrics([
            [t("输入", "Input"), n(u.inputTokens)],
            [t("输出", "Output"), n(u.outputTokens)],
            [t("缓存读", "Cache read"), n(u.cacheReadTokens)],
            [t("缓存写", "Cache write"), n(u.cacheWriteTokens)],
            [t("命中率", "Hit rate"), n(r.rate, "%")],
          ]),
        );
        if (r.rate != null) {
          const p = el("progress");
          p.max = 100;
          p.value = r.rate;
          p.setAttribute("aria-label", t("命中率", "Hit rate"));
          row.append(p);
        }
        row.append(
          line(
            el("span", r.alerts.join(" · "), "warn"),
            button(
              t("定位轮次", "Inspect turn") + " · " + r.turn.slice(-8),
              () => messages(info, r.turn),
            ),
          ),
        );
        out.append(row);
      }
      out.append(pager(offset, 20, data.total > offset + 20, page));
    }
    await page(0);
  }
  async function messages(info: Info, turn = "", onlyUser = false) {
    const controls = form(() => page(0)),
      q = input(controls, t("搜索本会话消息", "Search message text"));
    const user = check(
        controls,
        t("只看我的需求", "My prompts only"),
        onlyUser,
      ),
      out = el("div");
    controls.append(
      button(t("搜索", "Search"), () => page(0)),
      button(t("请求分析", "Requests"), () => requests(info)),
    );
    async function page(offset: number) {
      const data = await api<Messages>("messages", {
        id: info.id,
        turn,
        requests: user.checked,
        offset,
        q: q.value,
      });
      show(info, controls, out);
      out.replaceChildren(
        muted(
          t(
            "— 表示不可用。≈ 为请求耗时减解码耗时的估算。TPS 只使用实测解码时长。",
            "— unavailable. ≈ estimated from request minus decode time. TPS uses measured decode time only.",
          ),
        ),
      );
      if (!data.rows.length) empty(out);
      for (const m of data.rows) {
        const row = el("article"),
          edit = el("div"),
          a = m.timing;
        row.append(
          line(el("strong", m.role + " · " + stamp(m.at)), el("small", m.turn)),
        );
        if (m.compressed)
          row.append(
            el(
              "strong",
              m.compressionKind === "compaction_failed"
                ? t("压缩失败", "Compression failed")
                : m.compressionKind === "compaction_start"
                  ? t("开始压缩", "Compression started")
                  : t("已记录压缩", "Compression recorded"),
              "accent",
            ),
          );
        if (m.role === "assistant")
          row.append(
            metrics([
              ["TTFT", (a.estimated ? "≈ " : "") + n(a.ttft, " ms")],
              ["TPS", n(a.tps)],
              [t("请求", "Request"), n(a.request, " ms")],
              [t("解码", "Decode"), n(a.decode, " ms")],
              [t("上下文", "Context"), n(m.context) + " / " + n(m.limit)],
            ]),
          );
        if (m.text) row.append(el("p", m.text));
        if (m.clipped)
          row.append(
            muted(t("消息过长，未完整显示", "Large message partially shown")),
          );
        if (m.text) {
          const tools = bar(
            button(t("追加草稿", "Append"), () => append(m.text)),
          );
          if (memory) tools.append(bookmark(edit, info, m.text, m.turn));
          row.append(tools, edit);
        }
        out.append(row);
      }
      out.append(pager(offset, 12, data.more, page));
    }
    await page(0);
  }
}
