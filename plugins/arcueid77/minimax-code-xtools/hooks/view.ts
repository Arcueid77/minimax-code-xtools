import type { Rule, Settings, Feature } from "../core/features";
import type { Snippet } from "../core/snippets";
import { initial, type Monitor } from "../core/monitor";
import { settings } from "../core/features";
export type View = {
  page?: string;
  q?: string;
  archive?: boolean;
  prompts?: boolean;
  transfer?: boolean;
  model?: string;
  days?: string;
  offset?: number;
  done?: boolean;
  only?: boolean;
  selected?: string;
  edit?: Snippet;
  vars?: Record<string, string>;
  confirm?: string;
  json?: string;
};
export function read<T>(raw: unknown, fallback: T): T {
  try {
    return typeof raw === "string" && raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}
export function prefs(raw: unknown) {
  return settings(read(raw, {}));
}
export function live(raw: string) {
  return read<Monitor>(raw, initial());
}
export type Translate = (zh: string, en: string) => string;
export type Actions = {
  onPress: (action: {
    view?: View;
    prefs?: Settings;
    ignore?: Rule;
    library?: Snippet[];
    append?: string;
    warn?: boolean;
    purge?: "history" | "prompts";
  }) => Promise<void>;
};
export type Props = {
  v: View;
  s: Settings;
  t: Translate;
  a: Actions;
  now: number;
  m: Monitor;
};
export const names: Record<Feature, [string, string]> = {
  alerts: ["预警", "Alerts"],
  diagnostics: ["运行诊断", "Diagnostics"],
  agents: ["Agent 监控", "Agents"],
  import: ["会话导入", "Handoff"],
  memory: ["项目记忆", "Memory"],
  snippets: ["提示词", "Snippets"],
};
const labels: Record<Rule, [string, string]> = {
  cache: ["缓存命中下降 · 百分点", "Cache drop · pp"],
  turn: ["单轮用量 · tokens", "Turn · tokens"],
  repeat: ["重复调用 · 次", "Repeated calls"],
  failed: ["连续失败 · 次", "Consecutive failures"],
  idle: ["无可见进展 · 秒", "No progress · s"],
  slow: ["工具耗时 · 秒", "Slow tool · s"],
  agent: ["子任务用量 · tokens", "Child · tokens"],
  context: ["上下文 · %", "Context · %"],
};
export function ruleName(k: Rule, t: Translate) {
  return t(...labels[k]);
}
export const num = (x?: number) => x ?? "—";
export const time = (ms?: number) =>
  ms == null ? "—" : ms < 1000 ? ms + " ms" : Math.round(ms / 100) / 10 + " s";
