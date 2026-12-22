export type Snippet = {
  id: string;
  title: string;
  category: string;
  tags: string;
  body: string;
  star: boolean;
};
export function parseLibrary(text: string): Snippet[] {
  if (text.length > 60000) throw Error("limit");
  const input: unknown = JSON.parse(text);
  if (!Array.isArray(input) || input.length > 100) throw Error("limit");
  const seen = new Set<string>();
  return input.map((v) => {
    if (
      !v ||
      typeof v !== "object" ||
      !["id", "title", "body", "category", "tags"].every(
        (k) =>
          typeof v[k] === "string" &&
          v[k].length <= (k === "body" ? 6000 : 120),
      ) ||
      !v.title.trim() ||
      !v.body.trim() ||
      !/^[a-z0-9_-]{1,64}$/i.test(v.id) ||
      seen.has(v.id)
    )
      throw Error("format");
    seen.add(v.id);
    return {
      id: v.id,
      title: v.title.trim(),
      category: v.category,
      tags: v.tags,
      body: v.body,
      star: v.star === true,
    };
  });
}
export function save(list: Snippet[], draft: Snippet) {
  return parseLibrary(
    JSON.stringify([draft, ...list.filter((x) => x.id !== draft.id)]),
  );
}
export function merge(list: Snippet[], json: string) {
  const batch = parseLibrary(json);
  if (list.some((x) => batch.some((y) => y.id === x.id)))
    throw Error("duplicate");
  return parseLibrary(JSON.stringify([...list, ...batch]));
}
export function findSnippets(list: Snippet[], q: string) {
  return list
    .filter((x) =>
      [x.title, x.category, x.tags, x.body]
        .join(" ")
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
    )
    .sort((a, b) => Number(b.star) - Number(a.star));
}
const variable = /\{\{\s*([\w\u3400-\u9fff.-]{1,32})\s*\}\}/g;
export function variables(text: string) {
  return [...new Set(Array.from(text.matchAll(variable), (m) => m[1]))];
}
export function expand(text: string, values: Record<string, string>) {
  const result = text.replace(variable, (_, k: string) => {
    if (!Object.hasOwn(values, k) || !values[k].trim()) throw Error("variable");
    return values[k];
  });
  if (result.length > 16000) throw Error("limit");
  return result;
}
export function addition(text: string) {
  return { text: "\n" + text, mode: "append" as const };
}
