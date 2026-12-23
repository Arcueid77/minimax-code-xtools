import {
  Box,
  Button,
  Text,
  Input,
  Select,
  Switch,
  Progress,
} from "@minimax/mcode-plugin-extension/ui";
import {
  enabled,
  settings,
  rules,
  type Feature,
  type Rule,
} from "../core/features";
import { locate, type Archived } from "../core/archive";
import {
  agentTotals,
  selectTurns,
  usageMetrics,
  type Turn,
} from "../core/metrics";
import { short, redact } from "../core/privacy";
import { names, num, ruleName, time, type Props, type View } from "./view";
import { transfer, type PromptRow } from "../core/journal";
import { library } from "./library";
import type { Snippet } from "../core/snippets";
type Info = {
  id: string;
  name?: string;
  description: string;
  parentId?: string;
  status: string;
};
export function board(
  p: Props,
  items: Snippet[],
  agents: readonly Info[],
  archived: Archived[],
  selectedModel: string,
  prompts: PromptRow[] = [],
) {
  const { t, s, m, v, a, now } = p;
  const features: Feature[] = ["alerts", "diagnostics", "agents", "snippets"];
  const pages = [
    ["home", t("概览", "Overview")],
    ...features.filter((k) => enabled(s, k)).map((k) => [k, t(...names[k])]),
    ["settings", t("功能与设置", "Settings")],
  ];
  const page = pages.find((x) => x[0] === v.page)?.[0] ?? "home";
  const change = (patch: View) => a.onPress({ view: { ...v, ...patch } });
  const context = m.context,
    totals = m.totals;
  const setRule = (k: Rule, patch: object) =>
    a.onPress({
      prefs: { ...s, rules: { ...s.rules, [k]: { ...s.rules[k], ...patch } } },
    });
  function renderTurn(turn: Turn) {
    const met = usageMetrics(turn.usage),
      u = turn.usage;
    const details = v.selected === turn.id + (turn.agent ?? "");
    return (
      <Box
        key={turn.id + (turn.agent ?? "")}
        direction="column"
        gap="1"
        paddingY="2"
      >
        <Text weight="medium">
          {("project" in turn
            ? (turn as Archived).project +
              " · " +
              (turn as Archived).session +
              " · "
            : "") +
            new Date(turn.start).toLocaleString() +
            " · " +
            (turn.agent ? short(turn.agent, 22) : (turn.model ?? "—")) +
            " · " +
            turn.status}
        </Text>
        <Text tabular>
          {t("输入 / 输出 ", "In / out ") +
            num(u?.inputTokens) +
            " / " +
            num(u?.outputTokens) +
            " · " +
            time(turn.duration)}
        </Text>
        <Text tone="secondary">
          {t("缓存读 / 写 ", "Read / write ") +
            num(u?.cacheReadTokens) +
            " / " +
            num(u?.cacheWriteTokens) +
            " · " +
            num(met.hit) +
            "%"}
        </Text>
        {turn.issues.length > 0 && (
          <Text tone="warning">
            {turn.issues.map((i) => ruleName(i as Rule, t)).join(" · ")}
          </Text>
        )}
        <Button
          variant="plain"
          label={
            t("工具与轮次", "Tools and turn") +
            " · " +
            turn.tools.length +
            (turn.trimmed ? "+" : "")
          }
          onPress={() =>
            change({ selected: details ? "" : turn.id + (turn.agent ?? "") })
          }
        />
        {details && (
          <Box direction="column" gap="1">
            <Text mono size="xs">
              {turn.id}
            </Text>
            {turn.tools.map((c) => (
              <Text
                key={c.id}
                size="sm"
                tone={c.status && c.status !== "ok" ? "warning" : "secondary"}
              >
                {[
                  c.name,
                  time(c.ms ?? (!c.status ? now - c.start : undefined)),
                  c.status ?? "…",
                  c.reason,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </Text>
            ))}
          </Box>
        )}
      </Box>
    );
  }
  const offset = v.offset ?? 0;
  const history = v.archive
    ? selectTurns(
        archived,
        v.q,
        v.model,
        Number(v.days) ? now - Number(v.days) * 86400000 : 0,
        v.only,
      )
    : m.turns.filter((r) => !v.only || r.issues.length).reverse();
  const texts = prompts.filter((r) =>
    [r.project, r.text]
      .join(" ")
      .toLowerCase()
      .includes((v.q ?? "").toLowerCase()),
  );
  const pageRows = (v.prompts ? texts : (history as Archived[])).slice(
    offset,
    offset + 6,
  );
  const ranked = agentTotals(m.turns);
  const roster = ranked.filter(
    (r) => v.done || r.latest.status !== "completed" || !r.latest.agent,
  );
  const extra = agents.filter(
    (a) =>
      !ranked.some((r) => r.latest.agent === a.id) &&
      (v.done || a.status !== "completed"),
  );
  const max = Math.max(1, ...ranked.map((r) => r.total ?? 0));
  const paging = (n: number) => (
    <Box direction="row" gap="2" wrap>
      {offset > 0 && (
        <Button
          label={t("上一页", "Previous")}
          onPress={() => change({ offset: offset - 6 })}
        />
      )}
      {offset + 6 < n && (
        <Button
          label={t("下一页", "Next")}
          onPress={() => change({ offset: offset + 6 })}
        />
      )}
    </Box>
  );
  const labels = pages.map(([value, label]) => ({ value, label }));
  return (
    <Box direction="column" padding="3" gap="3">
      <Select
        label="XTools"
        value={page}
        options={labels}
        onSelect={(page) => a.onPress({ view: { page } })}
      />
      {s.safe && (
        <Text tone="warning">
          {t("安全模式 · 已暂停采集", "Safe mode · collection paused")}
        </Text>
      )}
      {page === "home" && (
        <Box direction="column" gap="2">
          {!s.safe && (
            <Text weight="medium">
              {t("当前模型 · ", "Selected model · ") + (selectedModel || "—")}
            </Text>
          )}
          {enabled(s, "alerts") &&
            m.alerts
              .filter((x) => s.rules[x.rule].enabled && now - x.time < 600000)
              .map((x) => (
                <Box direction="row" key={x.rule} wrap gap="1" align="center">
                  <Text tone="warning">
                    {ruleName(x.rule, t) +
                      " " +
                      x.value +
                      " · " +
                      short(x.agent ?? x.turn, 16)}
                  </Text>
                  <Button
                    label={t("忽略 15 分钟", "Mute 15 min")}
                    onPress={() => a.onPress({ ignore: x.rule })}
                  />
                  {enabled(s, "diagnostics") &&
                    locate(m.turns, x.turn, x.agent) && (
                      <Button
                        label={t("定位", "Locate")}
                        onPress={() =>
                          a.onPress({ view: locate(m.turns, x.turn, x.agent) })
                        }
                      />
                    )}
                </Box>
              ))}
          {enabled(s, "diagnostics") && (
            <Box direction="column" gap="1">
              <Text>
                {t("主会话累计 · ", "Session · ") +
                  num(usageMetrics(totals).tokens) +
                  " tokens"}
              </Text>
              {context?.percent != null ? (
                <Progress
                  label={t("上下文", "Context")}
                  value={context.percent}
                  max={100}
                />
              ) : (
                <Text tone="secondary">
                  {t("上下文尚未测量", "Context unmeasured")}
                </Text>
              )}
              <Text size="sm" tone="secondary">
                {num(context?.tokens) +
                  " / " +
                  num(context?.window) +
                  " · " +
                  (context?.breakdown
                    ?.map((b) => b.kind + " " + b.tokens)
                    .join(" · ") ?? "—")}
              </Text>
            </Box>
          )}
          <Text tone="secondary">
            {t(
              "从插件页打开 XTools 轻应用，可搜索历史、接力 CLI 会话和整理项目记忆。",
              "Open the XTools Mini App from Plugins for history, CLI handoff and project memory.",
            )}
          </Text>
        </Box>
      )}
      {page === "diagnostics" && (
        <Box direction="column" gap="1">
          <Text tone="secondary">
            {t(
              "整轮耗时包含工具。官方事件未提供请求级 TTFT 和 TPS。",
              "Turn duration includes tools. Request TTFT and TPS are unavailable.",
            )}
          </Text>
          <Switch
            label={t("跨会话历史", "Across sessions")}
            checked={!!v.archive}
            onChange={(archive) =>
              change({
                archive,
                prompts: false,
                transfer: false,
                offset: 0,
                q: "",
              })
            }
          />
          {v.archive && (
            <Switch
              label={t("我的需求", "My prompts")}
              checked={!!v.prompts}
              onChange={(prompts) =>
                change({ prompts, transfer: false, q: "", offset: 0 })
              }
            />
          )}
          {v.archive && !!pageRows.length && (
            <Button
              variant="plain"
              label={t("导出本页到轻应用", "Export page to Mini App")}
              onPress={() => change({ transfer: !v.transfer })}
            />
          )}
          {v.archive && v.transfer && !!pageRows.length && (
            <Box direction="column">
              <Text tone="warning">
                {v.prompts
                  ? t(
                      "含需求正文和项目名，检查后复制到轻应用的本地历史。",
                      "Includes prompts and project names. Review before copying to Local history.",
                    )
                  : t(
                      "含项目和模型名，复制到轻应用的本地历史。",
                      "Includes project and model names. Copy to Local history in the Mini App.",
                    )}
              </Text>
              <Input label="XTools JSON" value={transfer(pageRows)} rows={4} />
            </Box>
          )}
          {v.archive && v.prompts && (
            <Box direction="column" gap="2">
              <Text tone="secondary">
                {t(
                  "仅列出已选择记录的输入。可在设置中开启或清除。",
                  "Only opted-in inputs appear here. Enable or erase in Settings.",
                )}
              </Text>
              <Input
                label={t("项目或需求", "Project or prompt")}
                value={v.q ?? ""}
                onInput={(q) => change({ q, offset: 0 })}
              />
              {!texts.length && <Text>{t("暂无记录", "No records")}</Text>}
              {texts.slice(offset, offset + 6).map((r) => (
                <Box direction="column" key={r.id} gap="1">
                  <Text tone="secondary">
                    {r.project + " · " + new Date(r.start).toLocaleString()}
                  </Text>
                  <Text>{short(r.text, 500)}</Text>
                  <Button
                    label={t("追加到草稿", "Append to draft")}
                    onPress={() => a.onPress({ append: r.text })}
                  />
                </Box>
              ))}
              {paging(texts.length)}
            </Box>
          )}
          {!v.prompts && (
            <Box direction="column" gap="1">
              {v.archive && (
                <Box direction="column" gap="1">
                  <Input
                    label={t("项目", "Project")}
                    value={v.q ?? ""}
                    onInput={(q) => change({ q, offset: 0 })}
                  />
                  <Input
                    label={t("模型", "Model")}
                    value={v.model ?? ""}
                    onInput={(model) => change({ model, offset: 0 })}
                  />
                  <Select
                    label={t("时间", "Period")}
                    options={[
                      { label: t("全部", "All"), value: "0" },
                      { label: t("近一天", "Last day"), value: "1" },
                      { label: t("近七天", "Last week"), value: "7" },
                    ]}
                    value={v.days ?? "0"}
                    onSelect={(days) => change({ days, offset: 0 })}
                  />
                </Box>
              )}
              <Switch
                label={t("只看异常", "Anomalies only")}
                checked={!!v.only}
                onChange={(only) => change({ only, offset: 0 })}
              />
              <Text size="sm">
                {t("命中率趋势 · ", "Cache trend · ") +
                  history
                    .slice(0, 8)
                    .reverse()
                    .map((x) => num(usageMetrics(x.usage).hit))
                    .join(" → ")}
              </Text>
              {!history.length && (
                <Text tone="secondary">{t("暂无轮次", "No turns")}</Text>
              )}
              {history.slice(offset, offset + 6).map(renderTurn)}
              {paging(history.length)}
            </Box>
          )}
        </Box>
      )}
      {page === "agents" && (
        <Box direction="column" gap="2">
          <Switch
            label={t("展开已完成子任务", "Show completed children")}
            checked={!!v.done}
            onChange={(done) => change({ done, offset: 0 })}
          />
          <Text tone="secondary">
            {t(
              "按已观测 Token 排序 · + 表示有缺失",
              "Observed tokens, descending · + indicates incomplete data",
            )}
          </Text>
          {roster.slice(offset, offset + 6).map((r) => {
            const x = r.latest,
              info = agents.find((i) => i.id === x.agent);
            const name = x.agent
              ? redact(info?.name || info?.description || x.agent).text
              : t("主 Agent", "Main agent");
            return (
              <Box
                direction="column"
                key={x.agent ?? "root"}
                gap="1"
                paddingY="2"
              >
                <Text weight="semibold">
                  {(x.agent
                    ? (info?.parentId ?? t("主会话", "Main session")) + " → "
                    : "") + short(name, 100)}
                </Text>
                <Text>
                  {(x.model ?? "—") +
                    " · " +
                    (info?.status ?? x.status) +
                    " · " +
                    new Date(r.first).toLocaleTimeString() +
                    " · " +
                    time((x.end ?? now) - r.first)}
                </Text>
                {r.total != null ? (
                  <Progress
                    label={String(r.total) + (r.partial ? "+" : "") + " tokens"}
                    value={r.total}
                    max={max}
                  />
                ) : (
                  <Text>Tokens —</Text>
                )}
                <Text tone={r.failures ? "warning" : "secondary"}>
                  {t("失败 ", "Failures ") +
                    r.failures +
                    " · " +
                    (x.tools
                      .filter((c) => !c.status)
                      .map((c) => c.name)
                      .join(", ") || "—")}
                </Text>
                {x.overlaps.length > 0 && (
                  <Text tone="warning">
                    {t(
                      "可能同时写入同一文件 #",
                      "Possible simultaneous edit #",
                    ) + x.overlaps.join(", #")}
                  </Text>
                )}
              </Box>
            );
          })}
          {extra
            .slice(
              Math.max(0, offset - roster.length),
              Math.max(0, offset + 6 - roster.length),
            )
            .map((info) => (
              <Box key={info.id} direction="column">
                <Text weight="medium">
                  {(info.parentId ?? t("主会话", "Main session")) +
                    " → " +
                    short(
                      redact(info.name || info.description || info.id).text,
                    )}
                </Text>
                <Text tone="secondary">
                  {info.status +
                    " · " +
                    t(
                      "未观测到轮次，模型与用量不可用",
                      "No observed turns. Model and usage unavailable.",
                    )}
                </Text>
              </Box>
            ))}
          {!roster.length && !extra.length && (
            <Text tone="secondary">{t("暂无活动任务", "No active tasks")}</Text>
          )}
          {paging(roster.length + extra.length)}
        </Box>
      )}
      {page === "alerts" && (
        <Box direction="column" gap="3">
          {rules.map((k) => (
            <Box key={k} direction="column" gap="1">
              <Switch
                label={ruleName(k, t)}
                checked={s.rules[k].enabled}
                onChange={(enabled) => setRule(k, { enabled })}
              />
              <Box direction="row" wrap gap="2">
                {(["threshold", "cooldown"] as const).map((field) => (
                  <Input
                    key={field}
                    label={
                      field === "threshold"
                        ? t("阈值", "Threshold")
                        : t("冷却秒数", "Cooldown (s)")
                    }
                    value={String(s.rules[k][field])}
                    submitLabel={t("应用", "Apply")}
                    onSubmit={(n) => setRule(k, { [field]: Number(n) })}
                  />
                ))}
              </Box>
            </Box>
          ))}
        </Box>
      )}
      {page === "snippets" && library(p, items)}
      {page === "settings" && (
        <Box direction="column" gap="2">
          <Select
            label="语言 / Language"
            value={s.lang}
            options={[
              { label: t("运行环境", "Runtime locale"), value: "auto" },
              { label: "中文", value: "zh" },
              { label: "English", value: "en" },
            ]}
            onSelect={(lang) => a.onPress({ prefs: settings({ ...s, lang }) })}
          />
          <Switch
            label={t("安全模式", "Safe mode")}
            checked={s.safe}
            onChange={(safe) => a.onPress({ prefs: { ...s, safe } })}
          />
          {features.map((k) => (
            <Switch
              key={k}
              label={t(...names[k])}
              checked={!s.disabled.includes(k)}
              onChange={(on) =>
                a.onPress({
                  prefs: {
                    ...s,
                    disabled: on
                      ? s.disabled.filter((x) => x !== k)
                      : [...s.disabled, k],
                  },
                })
              }
            />
          ))}
          <Text weight="medium">
            {t(
              "本地历史 · 运行诊断开启时生效",
              "Local history · requires Diagnostics",
            )}
          </Text>
          <Switch
            label={t("保存用量和工具摘要", "Save usage and tool summaries")}
            checked={s.recordUsage}
            onChange={(recordUsage) =>
              a.onPress({ prefs: { ...s, recordUsage } })
            }
          />
          <Switch
            label={t(
              "保存我的需求正文（自动脱敏）",
              "Save my prompt text (redacted)",
            )}
            checked={s.recordPrompts}
            onChange={(recordPrompts) =>
              a.onPress({ prefs: { ...s, recordPrompts } })
            }
          />
          <Text tone="secondary">
            {t(
              "自动脱敏可能遗漏敏感信息。仅记录主会话文本前 4096 字，不含附件。关闭后已有记录保留。",
              "Redaction may miss secrets. Up to 4096 characters per main prompt, no attachments. Turning off keeps existing data.",
            )}
          </Text>
          {(["history", "prompts"] as const).map((k) => (
            <Button
              key={k}
              tone="danger"
              label={
                (v.confirm === k ? t("确认清除 · ", "Confirm · ") : "") +
                (k === "prompts"
                  ? t("清除需求正文", "Erase prompts")
                  : t("清除用量摘要", "Erase summaries"))
              }
              onPress={() =>
                v.confirm === k
                  ? a.onPress({ purge: k })
                  : change({ confirm: k })
              }
            />
          ))}
          <Button
            label={t("恢复默认设置", "Restore defaults")}
            onPress={() => a.onPress({ prefs: settings() })}
          />
          <Text tone="secondary">
            {t(
              "仅控制原生扩展。轻应用有独立的本地设置。",
              "Native extension only. Mini App settings are separate.",
            )}
          </Text>
        </Box>
      )}
    </Box>
  );
}
