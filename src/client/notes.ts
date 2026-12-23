import {
  api,
  append,
  bar,
  button,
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
} from "./ui";
import type { Memory, Note } from "../node/memory";
function options() {
  return [
    ["bookmark", t("书签", "Bookmark")],
    ["requirement", t("需求", "Requirement")],
    ["decision", t("决策", "Decision")],
    ["tried", t("已尝试", "Tried")],
    ["abandoned", t("已放弃", "Abandoned")],
    ["open", t("遗留问题", "Open issue")],
    ["resolved", t("已解决", "Resolved")],
    ["superseded", t("已被替代", "Superseded")],
  ];
}
export function editNote(
  parent: HTMLElement,
  n: Partial<Note>,
  done: () => void,
) {
  const f = form(save);
  const project = input(f, t("项目", "Project"), n.project),
    kind = select(f, t("类型", "Kind"), options(), n.kind ?? "bookmark");
  const tags = input(f, t("标签", "Tags"), n.tags),
    text = input(f, t("内容", "Text"), n.text, 5),
    note = input(f, t("备注", "Note"), n.note, 2);
  async function save() {
    await api("save", {
      note: {
        ...n,
        project: project.value,
        kind: kind.value,
        tags: tags.value,
        text: text.value,
        note: note.value,
      },
    });
    f.remove();
    await done();
  }
  f.append(
    button(t("保存", "Save"), save, "primary"),
    button(t("取消", "Cancel"), () => f.remove()),
  );
  parent.replaceChildren(f);
  text.focus();
}
export function notes() {
  title(
    t("项目记忆", "Project memory"),
    t(
      "手动整理，不调用模型。可收藏已保存的消息和最近回复。",
      "Organize notes manually or bookmark saved messages or the latest reply. No model calls.",
    ),
  );
  const f = form(() => load(0)),
    edit = el("div"),
    list = el("section");
  const project = input(f, t("项目", "Project")),
    kind = select(
      f,
      t("类型", "Kind"),
      [["", t("全部", "All")], ...options()],
      "",
    );
  const q = input(f, t("内容、备注或标签", "Text, notes or tags"));
  f.append(
    button(t("查询", "Search"), () => load(0)),
    button(
      t("新增", "New"),
      () => editNote(edit, { project: project.value }, () => load(0)),
      "primary",
    ),
  );
  root.append(f, edit, list);
  async function load(offset: number) {
    const data = await api<Awaited<ReturnType<Memory["list"]>>>("notes", {
      q: q.value,
      offset,
      kind: kind.value,
      project: project.value,
    });
    list.replaceChildren();
    if (!data.total) empty(list);
    for (const n of data.rows) {
      const row = el("article");
      const remove = button(
        t("删除", "Delete"),
        async () => {
          if (remove.dataset.confirm) {
            await api("remove", { note: n });
            return load(0);
          }
          remove.textContent = t("确认删除", "Confirm deletion");
          remove.dataset.confirm = "1";
        },
        "quiet",
      );
      const tools = bar(
        button(t("追加草稿", "Append"), () => append(n.text)),
        button(
          t("编辑", "Edit"),
          () => editNote(edit, n, () => load(offset)),
          "quiet",
        ),
        remove,
      );
      if (n.session)
        tools.append(
          button(t("原会话", "Open session"), () => jump(n.session), "quiet"),
        );
      row.append(
        line(
          el(
            "strong",
            n.project + " · " + options().find(([k]) => k === n.kind)?.[1],
          ),
          el("small", stamp(n.updated)),
        ),
        el("p", n.text),
        muted([n.tags, n.note, n.turn].filter(Boolean).join(" · ")),
        tools,
      );
      list.append(row);
    }
    list.append(pager(offset, 10, data.total > offset + 10, load));
  }
  return load(0);
}
