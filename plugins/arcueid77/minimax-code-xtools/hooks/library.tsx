import {
  Box,
  Button,
  Input,
  Switch,
  Text,
} from "@minimax/mcode-plugin-extension/ui";
import {
  findSnippets,
  expand,
  merge,
  save,
  variables,
  type Snippet,
} from "../core/snippets";
import type { Props, View } from "./view";
export function library({ v, t, a, now }: Props, list: Snippet[]) {
  const view = (patch: View) => a.onPress({ view: { ...v, ...patch } });
  const update = (fn: () => Snippet[]) => {
    try {
      return a.onPress({ library: fn(), view: { page: "snippets" } });
    } catch {
      return a.onPress({ warn: true });
    }
  };
  const edit = v.edit;
  if (edit)
    return (
      <Box direction="column" gap="2">
        {(["title", "category", "tags", "body"] as const).map((k, i) => (
          <Input
            key={k}
            label={
              [
                t("标题", "Title"),
                t("分类", "Category"),
                t("标签", "Tags"),
                t("正文 · {{变量}}", "Body · {{variable}}"),
              ][i]
            }
            value={edit[k]}
            rows={k === "body" ? 6 : 1}
            onInput={(value) => view({ edit: { ...edit, [k]: value } })}
          />
        ))}
        <Switch
          label={t("收藏", "Favorite")}
          checked={edit.star}
          onChange={(star) => view({ edit: { ...edit, star } })}
        />
        <Box direction="row" wrap gap="2">
          <Button
            label={t("保存", "Save")}
            tone="accent"
            onPress={() => update(() => save(list, edit))}
          />
          <Button
            label={t("取消", "Cancel")}
            onPress={() => view({ edit: undefined })}
          />
        </Box>
      </Box>
    );
  if (v.json !== undefined)
    return (
      <Box direction="column" gap="2">
        <Text tone="secondary">
          {t(
            "复制备份或粘贴 JSON 合并。重复 ID 会拒绝整批。",
            "Copy a backup or paste JSON to merge. Duplicate IDs reject the batch.",
          )}
        </Text>
        <Input
          label="JSON"
          value={v.json}
          rows={7}
          onInput={(json) => view({ json })}
        />
        <Button
          label={t("合并", "Merge")}
          onPress={() => update(() => merge(list, v.json!))}
        />
        <Button
          label={t("返回", "Back")}
          onPress={() => view({ json: undefined })}
        />
      </Box>
    );
  const rows = findSnippets(list, v.q ?? ""),
    o = v.offset ?? 0;
  return (
    <Box direction="column" gap="2">
      <Box direction="row" wrap gap="1">
        <Button
          icon="plus"
          label={t("新增", "New")}
          onPress={() =>
            view({
              edit: {
                id: String(now),
                title: "",
                category: "",
                tags: "",
                star: false,
                body: "",
              },
            })
          }
        />
        <Button
          label={t("导入 JSON", "Import JSON")}
          onPress={() => view({ json: "" })}
        />
        <Button
          label={t("导出 JSON", "Export JSON")}
          onPress={() => view({ json: JSON.stringify(list) })}
        />
      </Box>
      <Input
        label={t(
          "搜索标题、标签、分类或内容",
          "Search title, tags, category or text",
        )}
        value={v.q ?? ""}
        onInput={(q) => view({ q, offset: 0 })}
      />
      {!rows.length && (
        <Text tone="secondary">
          {t(
            "保存常用提示词，跨项目使用。",
            "Save a prompt to reuse across projects.",
          )}
        </Text>
      )}
      {rows.slice(o, o + 5).map((item) => {
        const keys = variables(item.body),
          selected = v.selected === item.id;
        const insert = () => {
          try {
            return a.onPress({ append: expand(item.body, v.vars ?? {}) });
          } catch {
            return a.onPress({ warn: true });
          }
        };
        return (
          <Box key={item.id} direction="column" gap="1" paddingY="2">
            <Text weight="semibold">
              {(item.star ? "★ " : "") + item.title}
            </Text>
            <Text tone="secondary" size="xs">
              {[item.category, item.tags].filter(Boolean).join(" · ")}
            </Text>
            <Text maxLines={3}>{item.body}</Text>
            {selected &&
              keys.map((k) => (
                <Input
                  key={k}
                  label={k}
                  value={v.vars?.[k] ?? ""}
                  onInput={(value) => view({ vars: { ...v.vars, [k]: value } })}
                />
              ))}
            <Box direction="row" wrap gap="1">
              <Button
                label={
                  keys.length && !selected
                    ? t("填写变量", "Variables")
                    : t("插入草稿", "Append")
                }
                tone="accent"
                onPress={() =>
                  keys.length && !selected
                    ? view({ selected: item.id, vars: {} })
                    : insert()
                }
              />
              <Button
                variant="plain"
                icon="edit"
                label={t("编辑", "Edit")}
                onPress={() => view({ edit: item })}
              />
              <Button
                variant="plain"
                icon="trash"
                label={
                  v.confirm === item.id
                    ? t("确认删除", "Confirm")
                    : t("删除", "Delete")
                }
                onPress={() =>
                  v.confirm === item.id
                    ? update(() => list.filter((x) => x.id !== item.id))
                    : view({ confirm: item.id })
                }
              />
            </Box>
          </Box>
        );
      })}
      <Box direction="row" gap="2">
        {o > 0 && (
          <Button
            label={t("上一页", "Previous")}
            onPress={() => view({ offset: o - 5 })}
          />
        )}
        {o + 5 < rows.length && (
          <Button
            label={t("下一页", "Next")}
            onPress={() => view({ offset: o + 5 })}
          />
        )}
      </Box>
    </Box>
  );
}
