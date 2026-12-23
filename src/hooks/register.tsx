import type { Register, AgentInfo } from "@minimax/mcode-plugin-extension";
import { Box, Button, Text } from "@minimax/mcode-plugin-extension/ui";
import { track, compact, ignore, clearAlerts, initial } from "../core/monitor";
import { enabled, language, settings, type Settings } from "../core/features";
import { addition, parseLibrary, type Snippet } from "../core/snippets";
import { archive, type Archived } from "../core/archive";
import { partition, keys, withPrompt, type PromptRow } from "../core/journal";
import { board } from "./board";
import {
  live,
  prefs,
  read,
  ruleName,
  type Translate,
  type View,
  type Actions,
} from "./view";
export { state } from "./state";
const pane = { id: "minimax-code-xtools", title: "XTools", focus: true };
function translate(s: Settings): Translate {
  let locale = "zh";
  try {
    locale = Intl.DateTimeFormat().resolvedOptions().locale;
  } catch {}
  return (zh, en) => (language(s, locale) === "en" ? en : zh);
}
function monitoring(s: Settings) {
  return (
    enabled(s, "alerts") || enabled(s, "diagnostics") || enabled(s, "agents")
  );
}
function event(
  raw: string,
  config: string,
  now: number,
  e: Parameters<typeof track>[1],
) {
  const s = prefs(config);
  return monitoring(s)
    ? JSON.stringify(compact(track(live(raw), e, s, now)))
    : "";
}
export const register: Register = (on) => {
  on("session.start", async (ctx) => {
    let pref = "";
    try {
      const stored = await ctx.store.get("config");
      if (typeof stored === "string") pref = stored;
    } catch {}
    await ctx.state.set("prefs", pref);
    await ctx.state.set("armed", false);
    const s = prefs(pref);
    const m = track(
      live(ctx.state.get("live")),
      { type: "reset" },
      s,
      ctx.clock.now(),
    );
    if (monitoring(s))
      try {
        const usage = await ctx.session.usage();
        m.context = usage.context;
        m.totals = usage.totals;
      } catch {}
    await ctx.state.set("live", JSON.stringify(compact(m)));
    try {
      await ctx.command.register({
        name: "xtools",
        description: "MiniMax Code XTools",
        argumentHint: "snippets | agents | diagnostics",
      });
    } catch {}
    try {
      ctx.store.onDidChange(async (change) => {
        if (
          (change.key.startsWith("history") ||
            change.key.startsWith("prompts.")) &&
          !read<View>(ctx.state.get("view"), {}).archive
        )
          return;
        if (change.key === "config") {
          const raw = typeof change.value === "string" ? change.value : "";
          await ctx.state.set("prefs", raw);
          if (!monitoring(prefs(raw))) await ctx.state.set("live", "");
          if (!enabled(prefs(raw), "snippets")) await ctx.state.set("view", "");
        }
        ctx.ui.invalidate();
      });
    } catch {}
  });
  on("command.run", { command: "xtools" }, async (ctx, e) => {
    const page = e.args.trim().toLowerCase();
    await ctx.state.set("view", JSON.stringify({ page: page || "home" }));
    await ctx.ui.open(pane);
  });
  on("turn.start", async (ctx, e) => {
    const config = ctx.state.get("prefs"),
      now = ctx.clock.now(),
      model = ctx.session.model;
    const preferences = prefs(config);
    if (!monitoring(preferences)) return;
    const active = ctx.state.get("armed");
    await ctx.state.update("live", (raw) =>
      event(raw, config, now, { type: "start", ...e, model }),
    );
    if (
      enabled(preferences, "diagnostics") &&
      preferences.recordPrompts &&
      !e.agentId &&
      e.prompt?.text
    ) {
      try {
        const key = partition(ctx.session.id, true);
        const rows = read<PromptRow[]>(await ctx.store.get(key), []);
        const next = withPrompt(
          rows,
          ctx.session.id,
          ctx.session.root ?? ctx.session.cwd,
          e.turnId,
          e.startedAt,
          e.prompt.text,
        );
        if (
          prefs(ctx.state.get("prefs")).recordPrompts &&
          enabled(prefs(ctx.state.get("prefs")), "diagnostics")
        )
          await ctx.store.set(key, JSON.stringify(next));
      } catch {
        /* Storage failures leave the turn and alert timer running. */
      }
    }
    if (!active) {
      const timer = ctx.clock.every(10000, async () => {
        const config = ctx.state.get("prefs"),
          now = ctx.clock.now();
        if (
          !monitoring(prefs(config)) ||
          !live(ctx.state.get("live")).turns.some((t) => !t.end)
        ) {
          timer.dispose();
          await ctx.state.set("armed", false);
          return;
        }
        await ctx.state.update("live", (raw) =>
          event(raw, config, now, { type: "tick" }),
        );
        ctx.ui.invalidate();
      });
      await ctx.state.set("armed", true);
    }
  });
  on("turn.complete", async (ctx, e) => {
    const config = ctx.state.get("prefs"),
      now = ctx.clock.now();
    if (monitoring(prefs(config)))
      await ctx.state.update("live", (raw) =>
        event(raw, config, now, { type: "end", ...e }),
      );
    if (enabled(prefs(config), "diagnostics") && prefs(config).recordUsage) {
      const current = live(ctx.state.get("live")).turns.find(
        (t) => t.id === e.turnId && t.agent === e.agentId,
      );
      if (current)
        try {
          const key = partition(ctx.session.id);
          const rows = read<Archived[]>(await ctx.store.get(key), []);
          await ctx.store.set(
            key,
            JSON.stringify(
              archive(
                rows,
                current,
                ctx.session.root ?? ctx.session.cwd,
                ctx.session.id,
              ),
            ),
          );
        } catch {
          /* a store failure must not interrupt event observation */
        }
    }
  });
  on("tool.call", async (ctx, e) => {
    const config = ctx.state.get("prefs"),
      now = ctx.clock.now();
    if (monitoring(prefs(config)))
      await ctx.state.update("live", (raw) =>
        event(raw, config, now, { type: "call", ...e }),
      );
  });
  on("tool.result", async (ctx, e) => {
    const config = ctx.state.get("prefs"),
      now = ctx.clock.now();
    if (monitoring(prefs(config)))
      await ctx.state.update("live", (raw) =>
        event(raw, config, now, { type: "result", ...e }),
      );
  });
  on("session.measure", async (ctx, e) => {
    const config = ctx.state.get("prefs"),
      now = ctx.clock.now();
    if (monitoring(prefs(config)))
      await ctx.state.update("live", (raw) =>
        event(raw, config, now, { type: "measure", ...e }),
      );
  });
  on("ui.close", { id: "minimax-code-xtools" }, async (ctx) => {
    await ctx.state.set("view", "");
  });
  on("ui.render", { site: "above-prompt" }, (ctx) => {
    const s = prefs(ctx.state.get("prefs")),
      m = live(ctx.state.get("live")),
      t = translate(s);
    const x = enabled(s, "alerts")
      ? m.alerts.find(
          (x) => s.rules[x.rule].enabled && ctx.clock.now() - x.time < 600000,
        )
      : undefined;
    const count = enabled(s, "agents")
      ? m.turns.filter((t) => !t.end && t.agent).length
      : 0;
    return (
      <Box direction="row" gap="1" align="center" wrap>
        <Button
          label="XTools"
          icon={x ? "warning" : "plugin"}
          variant="plain"
          tone={x ? "warning" : "secondary"}
          size="sm"
          onPress={async () => {
            await ctx.state.set("view", "");
            await ctx.ui.open(pane);
          }}
        />
        {x && (
          <Text tone="warning" size="sm" truncate>
            {ruleName(x.rule, t) + " " + x.value}
          </Text>
        )}
        {x && (
          <Button
            size="sm"
            variant="plain"
            label={t("忽略", "Mute")}
            onPress={async () => {
              const now = ctx.clock.now();
              await ctx.state.update("live", (raw) => {
                const m = live(raw);
                ignore(m, x.rule, now);
                return JSON.stringify(m);
              });
            }}
          />
        )}
        {!x && count > 0 && (
          <Text tone="secondary" size="xs">
            {"Agent × " + count}
          </Text>
        )}
      </Box>
    );
  });
  on(
    "ui.render",
    { site: "pane", id: "minimax-code-xtools" },
    async (ctx, e, next) => {
      const s = prefs(ctx.state.get("prefs")),
        m = live(ctx.state.get("live")),
        t = translate(s),
        v = read<View>(ctx.state.get("view"), {});
      const now = ctx.clock.now();
      let archived: Archived[] = [],
        prompts: PromptRow[] = [];
      let items: Snippet[] = [],
        agents: readonly AgentInfo[] = [],
        unavailable = false;
      if (v.page === "snippets" && enabled(s, "snippets"))
        try {
          items = parseLibrary(
            String((await ctx.store.get("library")) ?? "[]"),
          );
        } catch {
          unavailable = true;
        }
      if (v.page === "diagnostics" && v.archive && enabled(s, "diagnostics"))
        try {
          const buckets = await Promise.all(
            keys(!!v.prompts).map(async (key) => await ctx.store.get(key)),
          );
          if (v.prompts)
            prompts = buckets
              .flatMap((b) => read<PromptRow[]>(b, []))
              .sort((a, b) => b.start - a.start);
          else
            archived = buckets
              .flatMap((b) => read<Archived[]>(b, []))
              .sort((a, b) => b.start - a.start);
        } catch {
          unavailable = true;
        }
      if (v.page === "agents" && enabled(s, "agents"))
        try {
          agents = await ctx.agent.list();
        } catch {}
      const a: Actions = {
        onPress: async (action) => {
          try {
            if (action.warn) throw Error();
            if (action.purge && v.confirm === action.purge) {
              for (const key of keys(action.purge === "prompts"))
                await ctx.store.delete(key);
              await ctx.state.set("view", JSON.stringify({ page: "settings" }));
            }
            if (action.prefs) {
              const value = settings(action.prefs),
                serialized = JSON.stringify(value);
              await ctx.store.set("config", serialized);
              await ctx.state.set("prefs", serialized);
              if (!enabled(value, "alerts"))
                await ctx.state.update("live", (raw) => {
                  const next = monitoring(value) ? live(raw) : initial();
                  clearAlerts(next);
                  return JSON.stringify(next);
                });
            }
            if (action.ignore) {
              const at = ctx.clock.now();
              await ctx.state.update("live", (raw) => {
                const updated = live(raw);
                ignore(updated, action.ignore!, at);
                return JSON.stringify(updated);
              });
            }
            if (action.library) {
              if (
                unavailable ||
                !enabled(prefs(ctx.state.get("prefs")), "snippets") ||
                JSON.stringify(items) !==
                  String((await ctx.store.get("library")) ?? "[]")
              )
                throw Error();
              await ctx.store.set("library", JSON.stringify(action.library));
            }
            if (action.append) {
              if (
                !enabled(
                  prefs(ctx.state.get("prefs")),
                  v.page === "diagnostics" ? "diagnostics" : "snippets",
                )
              )
                throw Error();
              const result = await ctx.prompt.fill(addition(action.append));
              if (!result.written)
                await ctx.ui.toast(
                  t("草稿不可用，请稍后重试", "Draft unavailable"),
                  { tone: "warning" },
                );
            }
            if (action.view && JSON.stringify(action.view).length > 15000)
              throw Error();
            if (action.view)
              await ctx.state.set("view", JSON.stringify(action.view));
            ctx.ui.invalidate();
          } catch {
            await ctx.ui.toast(
              t(
                "请检查内容、变量、大小或宿主权限",
                "Check fields, variables, size and host permissions",
              ),
              { tone: "warning" },
            );
          }
        },
      };
      return (
        <Box direction="column">
          {unavailable && (
            <Text tone="warning">{t("存储不可用", "Storage unavailable")}</Text>
          )}
          {board(
            { s, m, v, t, now, a },
            items,
            agents,
            archived,
            ctx.session.model,
            prompts,
          )}
          {await next()}
        </Box>
      );
    },
  );
};
