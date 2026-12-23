import {
  api,
  bar,
  button,
  check,
  el,
  empty,
  jump,
  line,
  muted,
  root,
  stamp,
  t,
  title,
} from "../client/ui";
import type { Activity } from "./activity";
import { visibleIds } from "./diagnostics";
import { redact } from "../core/privacy";
export function agents() {
  title(
    t("Agent 监控", "Agents"),
    t(
      "显示桌面可见的任务。按需读取本机父子会话、累计用量与可追踪的文件工具。",
      "Visible tasks plus on-demand local session trees, cumulative usage and recorded file tools.",
    ),
  );
  const live = el("section"),
    area = el("section");
  const actions = bar(
    button(
      t("读取本机任务与用量", "Read local tasks and usage"),
      read,
      "primary",
    ),
  );
  const hide = check(actions, t("折叠已完成", "Collapse finished"), true, draw);
  const tree = check(actions, t("按消耗排行", "Rank by usage"), false, draw);
  root.append(actions, live, area);
  let data: Activity | undefined;
  function current() {
    live.replaceChildren();
    for (const row of Array.from(
      document.querySelectorAll<HTMLElement>(
        '[data-testid="agent-task-row"],[data-testid="background-task-notice-row"]',
      ),
    ).slice(0, 40)) {
      if (!row.getClientRects().length) continue;
      live.append(
        line(
          el("strong", redact(row.innerText).text.slice(0, 240)),
          el("small", row.dataset.taskStatus),
        ),
      );
    }
  }
  current();
  async function read() {
    current();
    const ids = visibleIds();
    if (!ids.length) {
      area.replaceChildren();
      empty(area);
      return;
    }
    data = await api<Activity>("agents", { ids });
    draw();
  }
  function draw() {
    if (!data) return;
    const { members, conflicts, limited } = data;
    area.replaceChildren(
      muted(
        t(
          "工具状态限本机变更日志。时间为最近一轮从接收到完成，未观测到的字段显示 —。",
          "File journal coverage only. Duration is last turn acceptance to completion. Missing data shows —.",
        ),
      ),
    );
    if (limited)
      area.append(
        muted(
          t(
            "已达到快照上限，部分数据未列出。",
            "Snapshot limit reached. Some records omitted.",
          ),
        ),
      );
    const seen = new Set<string>();
    function item(m: (typeof members)[number], depth = 0) {
      if (seen.has(m.id)) return;
      seen.add(m.id);
      const row = el("article"),
        details = el("details");
      row.style.marginInlineStart = Math.min(4, depth) * 14 + "px";
      const parent = members.find((x) => x.id === m.parent);
      const name = m.name || m.title || "Agent";
      details.open =
        !hide.checked ||
        !["completed", "finished", "done", "success"].includes(m.state);
      details.append(
        el(
          "summary",
          (parent && tree.checked
            ? (parent.name || parent.title) + " → "
            : "") +
            name +
            " · " +
            (m.state || "—") +
            " · " +
            (m.tokens?.toLocaleString() ?? "—") +
            " tokens",
          m.failed ? "warn" : "",
        ),
      );
      if (conflicts.includes(m.id))
        row.append(
          el(
            "b",
            t("可能同时修改了同一文件", "Possible overlapping edits"),
            "warn",
          ),
        );
      details.append(
        line(
          el("strong", m.title),
          button(t("原会话", "Open session"), () => jump(m.id), "quiet"),
        ),
        muted(
          (m.model || "—") +
            " · " +
            (m.start ? stamp(m.start) : "—") +
            t(" · 最近一轮 ", " · Last turn ") +
            (m.ms != null ? m.ms + " ms" : "—") +
            " · " +
            (m.total?.toLocaleString() ?? "—") +
            " tokens",
        ),
      );
      for (const c of m.calls)
        details.append(
          line(
            el("span", c.name),
            el(
              "small",
              (c.status || "—") + " · " + (c.ms != null ? c.ms + " ms" : "—"),
              c.failed ? "warn" : "",
            ),
          ),
        );
      row.append(details);
      area.append(row);
      if (!tree.checked)
        for (const child of members.filter((x) => x.parent === m.id))
          item(child, depth + 1);
    }
    if (!tree.checked)
      for (const m of members.filter(
        (x) => !members.some((p) => p.id === x.parent),
      ))
        item(m);
    for (const m of members) item(m);
  }
}
