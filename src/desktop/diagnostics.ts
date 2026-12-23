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
  notify,
  pager,
  root,
  select,
  stamp,
  t,
  title,
} from "../client/ui";
import { editNote } from "../client/notes";
import type { projectSessions, Excerpt, Trends, messages } from "./history";
import { sessionRows, composer } from "./composer";
import { fingerprint } from "../core/privacy";
type Sessions = Awaited<ReturnType<typeof projectSessions>>;
const num = (v: number | undefined, suffix = "") =>
  v == null ? "—" : v.toLocaleString() + suffix;
export function visibleIds() {
  const id = composer()?.closest<HTMLElement>("[data-chat-panel-session-id]")
    ?.dataset.chatPanelSessionId;
  return [...new Set([...(id ? [id] : []), ...sessionRows().keys()])]
    .filter((v) => /^[\w.:-]{1,160}$/.test(v))
    .slice(0, 100);
}
function calendar(data: Trends) {
  const days = new Map(data.daily.map((d) => [d.day, d]));
  const heat = el("div", "", "heat"),
    caption = muted(
      t(
        "近 53 周 · 每日请求次数，悬停查看用量",
        "53 weeks · Daily request counts. Hover for usage.",
      ),
    );
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() - 364 - ((date.getDay() + 6) % 7));
  for (
    let i = 0;
    i < 371 && date.getTime() <= Date.now() + 86400000;
    i++, date.setDate(date.getDate() + 1)
  ) {
    if (
      date.toDateString() !== new Date().toDateString() &&
      date.getTime() > Date.now()
    )
      break;
    const key = [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0"),
    ].join("-");
    const d = days.get(key),
      cell = el("span");
    cell.title =
      key +
      " · " +
      (d?.requests ?? 0) +
      t(" 次请求", " requests") +
      (d ? " · " + num(d.tokens) + " tokens" : "");
    cell.setAttribute("aria-label", cell.title);
    cell.dataset.level = d
      ? String(Math.min(4, 1 + Math.floor(Math.log2(d.requests))))
      : "0";
    heat.append(cell);
  }
  const box = el("div", "", "calendar");
  box.append(heat, caption);
  box.tabIndex = 0;
  return box;
}
export function diagnostics(canSave: boolean) {
  title(
    t("运行诊断", "Diagnostics"),
    t(
      "按需读取左栏和当前会话的本机只读快照，最多 100 个。未落盘记录可能延迟。正文只在选择消息查询后读取。",
      "Read a local snapshot for up to 100 current and sidebar sessions. Recent writes may lag. Text is read only on message queries.",
    ),
  );
  const area = el("section");
  root.append(
    bar(button(t("读取会话列表", "Read session list"), load, "primary")),
    area,
  );
  async function load() {
    const ids = visibleIds();
    if (!ids.length) {
      area.replaceChildren();
      empty(area);
      return;
    }
    const sessions = await api<Sessions>("projects", { ids });
    area.replaceChildren();
    if (!sessions.length) {
      empty(area);
      return;
    }
    const f = form(() => usage(0)),
      results = el("section"),
      selection = el("section"),
      chosen = new Map<string, Excerpt>();
    const projects = select(
      f,
      t("项目", "Project"),
      [
        ["", t("所有项目", "All projects")],
        ...[...new Set(sessions.map((s) => s.project))].map((p) => [p, p]),
      ],
      "",
    );
    const session = select(f, t("会话", "Session"), [], "");
    function choices() {
      session.replaceChildren();
      session.add(new Option(t("全部", "All"), ""));
      for (const s of sessions.filter(
        (s) => !projects.value || s.project === projects.value,
      ))
        session.add(new Option(s.title || s.id, s.id));
    }
    choices();
    projects.onchange = choices;
    const days = select(
      f,
      t("时间", "Range"),
      [
        ["371", t("53 周", "53 weeks")],
        ["30", t("30 天", "30 days")],
        ["7", t("7 天", "7 days")],
        ["0", t("全部", "All")],
      ],
      "371",
    );
    const model = input(f, t("用量模型", "Usage model")),
      anomaly = check(f, t("仅缓存骤降", "Cache drops only"), false);
    f.append(button(t("查看用量", "Usage"), () => usage(0), "primary"));
    const search = form(() => body(0)),
      q = input(search, t("正文或代码", "Text or code")),
      requests = check(search, t("仅我的需求", "My prompts only"), false);
    search.append(button(t("搜索消息", "Search messages"), () => body(0)));
    area.append(f, search, selection, results);
    const info = (id: string) => sessions.find((s) => s.id === id)!;
    function filter() {
      const since = new Date();
      since.setHours(0, 0, 0, 0);
      since.setDate(since.getDate() - Number(days.value) + 1);
      return {
        ids: sessions
          .filter(
            (s) =>
              (!projects.value || projects.value === s.project) &&
              (!session.value || s.id === session.value),
          )
          .map((s) => s.id),
        since: days.value === "0" ? 0 : since.getTime(),
      };
    }
    async function usage(offset: number) {
      const args = {
        ...filter(),
        offset,
        model: model.value,
        anomaly: anomaly.checked,
      };
      const data = await api<Trends>("trends", args);
      results.replaceChildren(
        calendar(data),
        muted(
          t(
            "请求明细限最近 1,000 条。同会话、同模型 5 分钟内对比。缺失值为 —。",
            "Latest 1,000 requests. Compare the same model and session within 5 minutes. Missing values show —.",
          ),
        ),
      );
      if (!data.total) empty(results);
      else
        results.append(
          button(t("脱敏导出本页 JSON", "Redacted page JSON"), async () => {
            const text = await api<string>("report", args);
            const ctl = input(
              results,
              t("复制脱敏数据", "Copy redacted data"),
              text,
              6,
            );
            ctl.readOnly = true;
            ctl.select();
          }),
        );
      for (const r of data.requests) {
        const item = el("article");
        item.append(
          line(
            el("strong", r.model + " · " + num(r.tokens) + " tokens"),
            el("small", stamp(r.at)),
          ),
          muted(info(r.id).project + " · " + info(r.id).title),
          el(
            "p",
            t("输入 / 输出  ", "In / out  ") +
              num(r.inputTokens) +
              " / " +
              num(r.outputTokens) +
              t("   ·   缓存读 / 写  ", "   ·   Cache read / write  ") +
              num(r.cacheReadTokens) +
              " / " +
              num(r.cacheWriteTokens),
          ),
          el(
            "span",
            t("命中率 ", "Hit ") +
              num(r.hit, "%") +
              (r.delta != null
                ? "   " + (r.delta > 0 ? "+" : "") + r.delta + " pp"
                : "") +
              (r.alert ? t(" · 骤降", " · drop") : ""),
            r.alert ? "warn" : "accent",
          ),
        );
        if (r.turn)
          item.append(
            button(
              t("查看本轮消息", "Read turn"),
              () => body(0, r.id, r.turn),
              "quiet",
            ),
          );
        results.append(item);
      }
      results.append(pager(offset, 20, offset + 20 < data.total, usage));
    }
    function selected() {
      selection.replaceChildren();
      if (!chosen.size) return;
      selection.append(
        bar(
          el("strong", t("已选 ", "Selected ") + chosen.size),
          button(t("合并导出 Markdown", "Export Markdown"), async () => {
            const file = await api<string>("markdown", {
              entries: [...chosen.values()],
            });
            notify(t("已保存脱敏摘录 · ", "Redacted excerpts saved · ") + file);
          }),
          button(t("清空", "Clear"), () => {
            chosen.clear();
            results
              .querySelectorAll<HTMLInputElement>("input[type=checkbox]")
              .forEach((c) => (c.checked = false));
            selected();
          }),
        ),
      );
    }
    async function body(offset: number, id?: string, turn?: string) {
      const data = await api<Awaited<ReturnType<typeof messages>>>(
        "messages",
        id
          ? { ids: [id], offset, turn }
          : { ...filter(), q: q.value, requests: requests.checked, offset },
      );
      results.replaceChildren(
        muted(
          t(
            "正文为脱敏摘录。TTFT 前的 ≈ 表示估算，TPS 只使用解码时间。",
            "Redacted excerpts. ≈ indicates estimated TTFT. TPS uses decode time only.",
          ),
        ),
      );
      if (!data.rows.length) empty(results);
      for (const r of data.rows) {
        const row = el("article"),
          s = info(r.id),
          edit = el("div");
        const key = fingerprint(
          JSON.stringify([r.id, r.at, r.turn, r.role, r.text]),
        );
        if (r.text)
          check(row, r.role + " · " + stamp(r.at), chosen.has(key), (on) => {
            if (on) chosen.set(key, r);
            else chosen.delete(key);
            selected();
          });
        row.append(
          muted(s.project + " · " + s.title),
          el("p", r.text + (r.clipped ? " […]" : "") || r.compression || "—"),
        );
        if (r.role === "assistant")
          row.append(
            muted(
              "TTFT " +
                (r.timing.estimated && r.timing.ttft != null ? "≈" : "") +
                num(r.timing.ttft, " ms") +
                " · TPS " +
                num(r.timing.tps) +
                " · " +
                t("请求 ", "Request ") +
                num(r.timing.request, " ms") +
                " · " +
                t("上下文 ", "Context ") +
                num(r.context) +
                " / " +
                num(r.limit),
            ),
          );
        const actions = bar(
          button(t("原会话", "Open session"), () => jump(r.id)),
        );
        if (r.text) {
          actions.append(button(t("追加草稿", "Append"), () => append(r.text)));
          if (canSave)
            actions.append(
              button(t("收藏", "Bookmark"), () =>
                editNote(
                  edit,
                  {
                    project: s.project,
                    kind: r.role === "user" ? "requirement" : "bookmark",
                    session: r.id,
                    turn: r.turn,
                    text: r.text,
                  },
                  () => notify(t("已收藏", "Saved")),
                ),
              ),
            );
        }
        row.append(actions, edit);
        results.append(row);
      }
      results.append(pager(offset, 12, data.more, (o) => body(o, id, turn)));
    }
  }
}
