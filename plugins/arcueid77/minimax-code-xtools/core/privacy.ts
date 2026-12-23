export function redact(value: string) {
  const counts: Record<string, number> = {};
  const mark = (type: string) => {
    counts[type] = (counts[type] || 0) + 1;
    return "[REDACTED " + type + "]";
  };
  const text = value
    .replace(
      /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z0-9 ]*PRIVATE KEY-----|$)/gi,
      () => mark("private-key"),
    )
    .replace(/\b(Bearer|Basic)[ \t]+[^\s"'<>;,]+/gi, (_, kind: string) =>
      mark(kind.toLowerCase()),
    )
    .replace(
      /(https?:\/\/)[^/\s@]+@/gi,
      (_, scheme) => scheme + mark("url") + "@",
    )
    .replace(
      /(["']?(?:\b[\w.-]{0,72}?(?:api[ _-]?key|password|passwd|secret|access[_-]?key|token|authorization|credential|pwd)\b|密钥|密码|口令)["']?[ \t]{0,24}[=:：][ \t]{0,24}|--(?:password|passwd|api-key|token|secret)[ \t]+)(?!(?:[ \t"']*)\[REDACTED)(?:"(?:[^"\\]|\\.)*(?:"|$)|'[^']*(?:'|$)|[^\s,;}]+)/gi,
      (_, prefix: string) =>
        prefix +
        mark(/pass|pwd|密码|口令/i.test(prefix) ? "password" : "credential"),
    )
    .replace(
      /\b(?:sk[-_][\w-]{8,}|(?:gh[pousr]_|github_pat_|xox[baprs]-|AKIA)[\w-]{10,}|AIza[\w-]{20,}|eyJ[\w-]+\.[\w-]+\.[\w-]+)\b/g,
      () => mark("key"),
    )
    .replace(
      /(?:[A-Za-z]:[\\/]Users[\\/]|\/(?:home|Users)\/)[^\\/\s"']+/gi,
      () => mark("home"),
    );
  return { text, counts };
}
export function fingerprint(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++)
    h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}
export function bucket(path: string) {
  return (
    redact(path.split(/[\\/]/).filter(Boolean).pop() || "—").text.slice(0, 60) +
    " · " +
    fingerprint(path)
  );
}
export function short(text: string, n = 100) {
  return text.length <= n ? text : text.slice(0, n) + "…";
}
