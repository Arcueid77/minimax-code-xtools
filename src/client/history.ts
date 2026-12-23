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
import type { Page } from "../node/index";
import type { summary } from "../node/history";
import { editNote } from "./notes";
import { observation, stopWatch } from "./observe";
import { review } from "./review";
type Info = ReturnType<typeof summary>;
const num = (v?: number, unit = "") => (v == null ? "—" : v + unit);
function bookmark(
  edit: HTMLElement,
  project: string,
  session: string,
  text: string,
  turn = "",
) {
  return button(t("收藏", "Bookmark"), () =>
    editNote(edit, { session, project, text, turn }, () =>
      notify(t("已保存书签", "Bookmark saved")),
    ),
  );
}
export async function diagnostics(memory: boolean) {
  title(
    t("运行诊断", "Diagnostics"),
    t(
      "查看本地记录，或按需读取最近 50 个用户会话。用量与缓存数据可从原生面板导入。",
      "Review local records or request up to 50 recent chats. Import token and cache figures from the native pane.",
    ),
  );
  const list = el("section"),
    detail = el("section");
  const f = form(load);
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
  const from = () =>
    +since.value ? Date.now() - Number(since.value) * 86400000 : 0;
  f.append(
    button(t("读取会话", "Load sessions"), load, "primary"),
    button(t("本地历史", "Local history"), () => show()),
  );
  root.append(f, list, detail);
  async function load() {
    stopWatch();
    detail.replaceChildren();
    list.replaceChildren();
    list.hidden = false;
    const rows = await api<Info[]>("sessions", {
      q: q.value,
      project: project.value,
      since: from(),
    });
    if (!rows.length) empty(list);
    for (const info of rows) {
      const item = el("article");
      item.append(
        line(el("strong", info.title), el("small", info.status)),
        el("small", info.project + " · " + stamp(info.at)),
        bar(
          button(t("观察与回看", "Observe and review"), () => show(info)),
          button(
            t("最近回复", "Last reply"),
            async () => {
              const r = await api<{ answer: string }>("last", { id: info.id });
              const edit = el("div"),
                answer = el("p", r.answer || "—");
              extra.replaceChildren(answer, edit);
              if (r.answer) {
                const actions = bar(
                  button(t("追加草稿", "Append"), () => append(r.answer)),
                );
                if (memory)
                  actions.append(
                    bookmark(edit, info.project, info.id, r.answer),
                  );
                extra.insertBefore(actions, edit);
              }
            },
            "quiet",
          ),
          button(t("打开", "Open"), () => jump(info.id), "quiet"),
        ),
      );
      const extra = el("div");
      item.append(extra);
      list.append(item);
    }
  }
  async function show(info?: Info) {
    stopWatch();
    list.hidden = true;
    const out = el("section"),
      filter = form(() => page(0));
    const model = input(filter, t("模型", "Model")),
      search = input(filter, t("正文检索", "Text search"));
    const issues = check(filter, t("只看异常", "Anomalies only"), false);
    const prompts = check(filter, t("我的需求", "My prompts"), false);
    filter.append(button(t("查询", "Search"), () => page(0)));
    const refresh = () => page(0);
    detail.replaceChildren(
      line(
        el("h2", info?.title ?? t("本地历史", "Local history")),
        button(t("返回", "Back"), () => {
          stopWatch();
          list.hidden = false;
          detail.replaceChildren();
        }),
      ),
      info ? observation(info.id, refresh) : review(refresh),
      muted(
        info
          ? t(
              "仅显示手动订阅的本地记录。工具次数是观察值，令牌与生成计时不可用。",
              "Locally observed records only. Tool counts may be partial. Token and generation timing unavailable.",
            )
          : t(
              "仅显示用户导入的记录。原生面板按轮汇总，耗时含工具，不提供请求级首响应和生成速度。",
              "Imported records only. Native elapsed time includes tools. Request TTFT and generation speed unavailable.",
            ),
      ),
      filter,
      out,
    );
    async function page(offset: number) {
      const query = {
        id: info?.id,
        local: !info,
        project: info ? "" : project.value,
        since: from(),
        model: model.value,
        q: search.value,
        anomalies: issues.checked,
        requests: prompts.checked,
        offset,
      };
      const { rows, total } = await api<Page>("history", query);
      out.replaceChildren(
        line(
          el("strong", t("记录 ", "Records ") + total),
          el(
            "small",
            info ? t("会话观察", "Observed") : t("手动导入", "Imported"),
          ),
        ),
      );
      if (!rows.length) {
        empty(out);
        return;
      }
      const measurements = rows.filter((r) => !r.role);
      if (measurements.length) {
        out.append(
          bar(
            button(
              t("导出本页脱敏统计", "Export redacted statistics"),
              async () => {
                const path = await api<string>("diagnostic", query);
                notify(t("已保存到 ", "Saved to ") + path);
              },
            ),
          ),
        );
        if (measurements.some((r) => r.hit != null))
          out.append(
            el(
              "p",
              t("本页命中率 · 早 → 晚  ", "Page cache · oldest first  ") +
                measurements
                  .slice()
                  .reverse()
                  .map((r) => num(r.hit, "%"))
                  .join(" › "),
              "accent",
            ),
          );
      }
      for (const r of rows) {
        const item = el("article");
        item.append(
          line(
            el("strong", r.project + " · " + (r.role || r.model || "—")),
            el("small", stamp(r.at)),
          ),
        );
        if (r.text) {
          const edit = el("div"),
            actions = bar(
              button(t("追加草稿", "Append"), () => append(r.text!)),
            );
          if (memory)
            actions.append(bookmark(edit, r.project, info?.id ?? "", r.text));
          item.append(el("p", r.text), actions, edit);
        } else {
          const m = el("div", "", "metrics");
          for (const [label, v] of [
            [t("输入", "Input"), num(r.usage?.inputTokens)],
            [t("输出", "Output"), num(r.usage?.outputTokens)],
            [t("缓存读", "Read"), num(r.usage?.cacheReadTokens)],
            [t("缓存写", "Write"), num(r.usage?.cacheWriteTokens)],
            [t("命中率", "Cache"), num(r.hit, "%")],
            [t("整轮", "Elapsed"), num(r.duration, " ms")],
            [
              t("工具 / 失败", "Tools / failed"),
              num(r.tools) + " / " + num(r.failed),
            ],
          ]) {
            const pair = el("div");
            pair.append(el("small", label), el("b", v));
            m.append(pair);
          }
          item.append(
            m,
            el(
              "small",
              [r.child ? "Agent" : null, r.state, ...(r.issues ?? [])]
                .filter(Boolean)
                .join(" · "),
              r.issues?.length || r.failed || r.state === "error"
                ? "warn"
                : "accent",
            ),
          );
        }
        out.append(item);
      }
      out.append(pager(offset, 12, offset + 12 < total, page));
    }
    await refresh();
  }
  await show();
}
