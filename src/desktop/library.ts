import {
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
  notify,
  root,
  t,
  title,
} from "../client/ui";
import {
  type Snippet,
  save,
  variables,
  expand,
  merge,
  findSnippets,
} from "../core/snippets";
import { redact } from "../core/privacy";
import { composer, draft } from "./composer";
export function checkDraft() {
  const editor = composer();
  if (!editor)
    return notify(
      t(
        "当前没有唯一可用的聊天草稿",
        "A single visible chat draft is required",
      ),
    );
  const value = draft(editor);
  if (value.length > 100000) return notify(t("草稿过长", "Draft too long"));
  const { counts } = redact(value);
  const risks = Object.entries(counts)
    .map(([key, n]) => key + " × " + n)
    .join(" · ");
  notify(
    risks
      ? t("请检查草稿中的敏感内容 · ", "Check sensitive draft content · ") +
          risks
      : t(
          "未匹配常见敏感格式，请自行复核。",
          "No common patterns found. Review before sending.",
        ),
  );
}
export function library(
  list: Snippet[],
  write: (v: Snippet[]) => Promise<void>,
) {
  title(
    t("提示词", "Snippets"),
    t(
      "跨项目复用，用 {{变量}} 标记待填字段。仅保存在本机，请勿保存密钥。",
      "Reuse across projects. Write {{name}} for a variable. Local storage only. Keep secrets out.",
    ),
  );
  const f = form(draw),
    q = input(
      f,
      t("搜索名称、分类、标签或正文", "Search title, category, tags or text"),
    ),
    edit = el("section"),
    rows = el("section");
  async function update(next: Snippet[]) {
    await write(next);
    list = next;
    edit.replaceChildren();
    draw();
  }
  function editor(item?: Snippet) {
    const f = form(commit);
    const name = input(f, t("名称", "Name"), item?.title),
      category = input(f, t("分类", "Category"), item?.category),
      tags = input(f, t("标签", "Tags"), item?.tags);
    const body = input(f, t("正文", "Text"), item?.body, 6);
    const star = check(f, t("收藏", "Favorite"), !!item?.star);
    async function commit() {
      await update(
        save(list, {
          title: name.value,
          body: body.value,
          id: item?.id ?? "s" + Date.now(),
          tags: tags.value,
          category: category.value,
          star: star.checked,
        }),
      );
    }
    f.append(
      button(t("保存", "Save"), commit, "primary"),
      button(t("取消", "Cancel"), () => edit.replaceChildren()),
    );
    edit.replaceChildren(f);
    name.focus();
  }
  function use(item: Snippet) {
    const names = variables(item.body);
    if (!names.length) return append(item.body);
    const f = form(run);
    const controls = names.map((n) => [n, input(f, n)] as const);
    function run() {
      return append(
        expand(
          item.body,
          Object.fromEntries(controls.map(([n, c]) => [n, c.value])),
        ),
      );
    }
    f.append(button(t("追加到草稿", "Append to draft"), run, "primary"));
    edit.replaceChildren(f);
    controls[0][1].focus();
  }
  function draw() {
    rows.replaceChildren();
    for (const item of findSnippets(list, q.value)) {
      const r = el("article"),
        remove = button(
          t("删除", "Delete"),
          () => {
            if (!remove.dataset.confirm) {
              remove.dataset.confirm = "1";
              remove.textContent = t("确认删除", "Confirm deletion");
              return;
            }
            return update(list.filter((s) => s.id !== item.id));
          },
          "quiet",
        );
      r.append(
        line(
          el("strong", (item.star ? "★  " : "") + item.title),
          button(t("插入", "Insert"), () => use(item)),
        ),
        muted([item.category, item.tags].filter(Boolean).join(" · ")),
        el("p", item.body),
        bar(
          button(t("编辑", "Edit"), () => editor(item)),
          button(item.star ? t("取消收藏", "Unstar") : t("收藏", "Star"), () =>
            update(save(list, { ...item, star: !item.star })),
          ),
          remove,
        ),
      );
      rows.append(r);
    }
    if (!rows.childElementCount) empty(rows);
  }
  q.oninput = draw;
  f.append(
    button(t("新增", "New"), () => editor(), "primary"),
    button(t("导入 JSON", "Import JSON"), () => {
      edit.replaceChildren();
      const value = input(
        edit,
        t(
          "粘贴 JSON 数组，重复 ID 将拒绝合并",
          "Paste JSON array. Duplicate IDs are rejected.",
        ),
        "",
        5,
      );
      edit.append(
        button(t("合并", "Merge"), () => update(merge(list, value.value))),
      );
    }),
    button(t("导出 JSON", "Export JSON"), () => {
      edit.replaceChildren();
      const data = input(
        edit,
        t("复制到本地文件", "Copy to a local file"),
        JSON.stringify(list),
        5,
      );
      data.readOnly = true;
      data.select();
    }),
  );
  root.append(f, edit, rows);
  draw();
}
