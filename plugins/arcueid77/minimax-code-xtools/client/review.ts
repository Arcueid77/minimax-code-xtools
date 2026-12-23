import {
  api,
  bar,
  button,
  check,
  el,
  input,
  muted,
  notify,
  select,
  stamp,
  t,
} from "./ui";
import type { PendingImports } from "../node/import-history";
export function review(reload: () => Promise<void>) {
  const box = el("details"),
    controls = el("form"),
    out = el("section");
  box.append(
    el("summary", t("导入记录", "Import records")),
    muted(
      t(
        "从原生面板的「跨会话历史」复制 XTools JSON。也可选择文本、Markdown 或带 messages 数组的 JSON。只写入本地历史，缺失时间使用导入时间。",
        "Copy XTools JSON from Across sessions in the native pane or choose text, Markdown or JSON with a messages array. Imports stay here. Missing dates use import time.",
      ),
    ),
  );
  const kind = select(
    controls,
    t("格式", "Format"),
    [
      ["json", "JSON"],
      ["user", t("需求文本", "Prompt text")],
      ["assistant", t("回复文本", "Reply text")],
    ],
    "json",
  );
  const project = input(
    controls,
    t("项目（手动导入）", "Project (manual imports)"),
  );
  const file = el("input");
  file.type = "file";
  file.accept = ".json,.txt,.md";
  const label = el(
    "label",
    t("选择本地文件 · 上限 120 KB", "Local file · up to 120 KB"),
    "field",
  );
  label.append(file);
  controls.append(label);
  const raw = input(controls, t("历史内容", "History content"), "", 5);
  raw.placeholder = '{"messages":[{"role":"user","text":"…"}]}';
  file.onchange = async () => {
    const f = file.files?.[0];
    if (!f) return;
    invalidate();
    raw.value = "";
    if (f.size > 120000) {
      notify(
        t("文件超过 120 KB，请拆分后导入。", "Split files larger than 120 KB."),
      );
      return;
    }
    try {
      const text = await f.text();
      if (file.files?.[0] !== f) return;
      raw.value = text;
      kind.value = /\.json$/i.test(f.name) ? "json" : "user";
    } catch {
      notify(t("文件读取失败", "Cannot read file"));
    }
  };
  const invalidate = () => {
    out.replaceChildren();
  };
  controls.oninput = invalidate;
  controls.onsubmit = (e) => e.preventDefault();
  controls.append(
    button(t("预览脱敏结果", "Preview redactions"), async () => {
      invalidate();
      if (new TextEncoder().encode(raw.value).length > 120000) {
        notify(
          t("请将内容拆分为 120 KB 以内的小段。", "Use batches up to 120 KB."),
        );
        return;
      }
      const r = await api<ReturnType<PendingImports["preview"]>>("review", {
        project: project.value,
        raw: raw.value,
        kind: kind.value,
      });
      const picked = new Set<number>();
      out.replaceChildren(
        el(
          "strong",
          t("脱敏 · ", "Redactions · ") +
            (Object.entries(r.counts)
              .map(([k, n]) => k + " × " + n)
              .join(", ") || "0"),
        ),
        muted(
          t(
            "只保存勾选项，请先检查遗漏。预览 5 分钟有效。",
            "Only checked items are saved. Check for missed secrets. Preview expires in 5 minutes.",
          ),
        ),
      );
      const all = check(out, t("全选", "Select all"), false, (on) => {
        out
          .querySelectorAll<HTMLInputElement>("article input")
          .forEach((x, i) => {
            x.checked = on;
            if (on) picked.add(i);
            else picked.delete(i);
          });
      });
      r.items.forEach((m, i) => {
        const row = el("article");
        check(
          row,
          [m.project, stamp(m.at), m.role || m.state, m.model]
            .filter(Boolean)
            .join(" · "),
          false,
          (on) => {
            if (on) picked.add(i);
            else picked.delete(i);
            all.checked = picked.size === r.items.length;
          },
        );
        row.append(el("p", m.text ?? JSON.stringify(m.usage ?? {})));
        out.append(row);
      });
      const consent = r.items.some((m) => m.text)
        ? check(
            out,
            t("允许保存已勾选的正文", "Allow storage of selected text"),
            false,
          )
        : undefined;
      out.append(
        bar(
          button(
            t("保存选中记录", "Save selected records"),
            async () => {
              const selected = [...picked];
              if (
                !selected.length ||
                (!consent?.checked && selected.some((i) => r.items[i].text))
              ) {
                notify(
                  t(
                    "请勾选记录，含正文时需另行确认。",
                    "Select records and confirm text storage separately.",
                  ),
                );
                return;
              }
              const result = await api<{ added: number; evicted: number }>(
                "savehistory",
                { token: r.token, selected, allowText: !!consent?.checked },
              );
              out.replaceChildren();
              raw.value = file.value = "";
              box.open = false;
              notify(
                t("已新增 ", "Added ") +
                  result.added +
                  t(" · 淘汰旧记录 ", " · Old rows evicted ") +
                  result.evicted,
              );
              await reload();
            },
            "primary",
          ),
          button(t("取消", "Cancel"), async () => {
            raw.value = file.value = "";
            invalidate();
            await api("discard");
          }),
        ),
      );
    }),
  );
  box.append(controls, out);
  return box;
}
