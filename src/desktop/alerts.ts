import {
  bar,
  button,
  check,
  el,
  input,
  muted,
  notify,
  root,
  t,
  title,
} from "../client/ui";
import { enabled, settings, type Rule, type Settings } from "../core/features";
import { composer } from "./composer";
import type { Activity } from "./activity";
function labels() {
  return {
    cache: t("缓存命中率骤降 · 百分点", "Cache drop · pp"),
    turn: t("单轮用量 · tokens", "Turn · tokens"),
    repeat: t("连续同工具同路径 · 次", "Same tool and path · calls"),
    idle: t("无可观察进展 · 秒", "No observed progress · seconds"),
    slow: t("文件工具耗时 · 秒", "File tool · seconds"),
    agent: t("子会话累计 · tokens", "Child session · tokens"),
    context: t("上下文 · %", "Context · %"),
  };
}
function current() {
  const overlay = composer()?.closest<HTMLElement>(
    '[data-testid="chat-composer-overlay"][data-chat-panel-session-id]',
  );
  if (overlay?.dataset.chatPanelSessionId)
    return { overlay, id: overlay.dataset.chatPanelSessionId };
}
export function watcher(
  rpc: (op: string, arg: unknown, signal: AbortSignal) => Promise<unknown>,
  hidden: () => boolean,
  close: () => void,
  edit: () => void,
) {
  let timer = 0,
    run: AbortController | undefined,
    until = 0;
  const badge = el("div");
  badge.dataset.xtoolsAlerts = "";
  const surface = badge.attachShadow({ mode: "closed" });
  const content = el("div");
  surface.append(
    el(
      "style",
      ":host{display:block;flex:none;line-height:1.45;font:inherit;color:inherit}div{display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:4px 10px;font-size:12px}button{background:transparent;color:inherit;border:1px solid color-mix(in srgb,currentColor 18%,transparent);cursor:pointer;border-radius:6px;padding:2px 6px;font:inherit}span{opacity:.8}b{font-weight:600}",
    ),
    content,
  );
  content.setAttribute("aria-live", "off");
  function stop() {
    run?.abort();
    run = undefined;
    clearTimeout(timer);
    badge.remove();
    content.replaceChildren();
  }
  function start(s: Settings) {
    stop();
    const selected = current();
    if (!selected)
      return notify(t("请先打开一个本机聊天", "Open a local chat first"));
    const id = selected.id;
    until = Date.now() + 1800000;
    const mutedUntil = new Map<Rule, number>(),
      last = new Map<Rule, number>();
    const ctl = (run = new AbortController());
    let failures = 0;
    close();
    function render(data?: Activity) {
      const host = current();
      if (!host || host.id !== id) {
        stop();
        return;
      }
      if (badge.parentNode !== host.overlay) host.overlay.prepend(badge);
      content.replaceChildren(
        el(
          "span",
          "XTools · " +
            (data
              ? data.current != null
                ? t("本轮 ", "Turn ") +
                  data.current.toLocaleString() +
                  " tokens"
                : t("用量 —", "Usage —")
              : t("等待可用快照", "Waiting for snapshot")),
        ),
      );
      const now = Date.now(),
        seen = new Set<Rule>();
      content.setAttribute("aria-live", "off");
      for (const a of data?.alarms ?? []) {
        if (
          a.rule === "failed" ||
          seen.has(a.rule) ||
          (mutedUntil.get(a.rule) ?? 0) > now
        )
          continue;
        seen.add(a.rule);
        const key = a.rule;
        if (now - (last.get(key) ?? 0) >= s.rules[key].cooldown * 1000) {
          last.set(key, now);
          content.setAttribute("aria-live", "polite");
        }
        const issue = el("b", labels()[key] + " " + a.value);
        content.append(
          issue,
          button(t("忽略 15 分钟", "Mute 15 min"), () => {
            mutedUntil.set(key, Date.now() + 900000);
            render(data);
          }),
        );
      }
      content.append(
        button(t("预警设置", "Alert settings"), edit),
        button(t("结束监测", "Stop watching"), stop),
      );
    }
    async function poll() {
      if (ctl.signal.aborted) return;
      if (Date.now() >= until || current()?.id !== id) {
        stop();
        return;
      }
      if (hidden() && !document.hidden) {
        try {
          const data = (await rpc(
            "pulse",
            { ids: [id] },
            ctl.signal,
          )) as Activity;
          if (ctl.signal.aborted) return;
          failures = 0;
          render(data);
        } catch {
          if (ctl.signal.aborted) return;
          render();
          if (++failures >= 3) {
            stop();
            return;
          }
        }
      }
      if (!ctl.signal.aborted) timer = window.setTimeout(poll, 15000);
    }
    render();
    timer = window.setTimeout(poll, 300);
  }
  function view(config: Settings, save: (v: Settings) => Promise<void>) {
    title(
      t("运行预警", "Run alerts"),
      t(
        "手动开启后，在输入框上方显示本机会话快照。每 15 秒检查一次，最多 30 分钟。切换会话即停止。仅提醒，快照可能滞后。",
        "Start manually to show local snapshots above the composer every 15 seconds for up to 30 minutes. Stops on chat change. Advisory only. Snapshots may lag.",
      ),
    );
    const controls = bar(
      button(
        t("监测当前会话", "Watch this chat"),
        () => start(config),
        "primary",
      ),
    );
    if (run)
      controls.append(
        button(t("结束监测", "Stop watching"), () => {
          stop();
          view(config, save);
        }),
      );
    root.append(
      controls,
      muted(
        t(
          "文件工具仅覆盖本机变更日志，无法可靠判断相同命令连续失败。单轮合计在样本超限时不可用。",
          "File tools cover the local change journal. Repeated command failures are unavailable. Turn totals are omitted if the sample is incomplete.",
        ),
      ),
    );
    const next = settings(config);
    for (const [key, name] of Object.entries(labels())) {
      const policy = next.rules[key as Rule];
      const row = bar();
      check(row, name, policy.enabled, (v) => (policy.enabled = v));
      const limit = input(
          row,
          t("阈值", "Threshold"),
          String(policy.threshold),
        ),
        cool = input(
          row,
          t("冷却秒数", "Cooldown seconds"),
          String(policy.cooldown),
        );
      limit.oninput = () => (policy.threshold = Number(limit.value));
      cool.oninput = () => (policy.cooldown = Number(cool.value));
      root.append(row);
    }
    root.append(
      button(
        t("保存预警规则", "Save rules"),
        async () => {
          await save(settings(next));
          stop();
          view(settings(next), save);
          notify(
            t(
              "已保存，请按需重新开启监测",
              "Saved. Restart monitoring when ready.",
            ),
          );
        },
        "primary",
      ),
    );
  }
  return {
    stop,
    view,
    reconcile: (s: Settings) => {
      if (!enabled(s, "alerts")) stop();
    },
  };
}
