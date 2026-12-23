import { bar, button, check, el, muted, notify, t } from "./ui";
let current: AbortController | undefined;
export function stopWatch() {
  current?.abort();
  current = undefined;
}
export function observation(id: string, refresh: () => Promise<void>) {
  const section = el("section");
  const choices = bar();
  const usage = check(
    choices,
    t("模型、状态和工具次数", "Model, status and tool counts"),
    true,
  );
  const text = check(
    choices,
    t("保存脱敏回复正文", "Save redacted replies"),
    false,
  );
  const indicator = el("span", "", "accent");
  indicator.setAttribute("role", "status");
  const stop = button(t("停止记录", "Stop recording"), stopWatch);
  stop.hidden = true;
  const start = button(t("记录此会话的新轮次", "Record new turns"), () => {
    if (!usage.checked && !text.checked) {
      notify(t("请至少选择一项", "Select at least one option"));
      return;
    }
    stopWatch();
    const controller = (current = new AbortController());
    start.hidden = true;
    stop.hidden = false;
    usage.disabled = text.disabled = true;
    indicator.textContent = t("正在连接…", "Connecting…");
    void read(controller);
  });
  async function read(controller: AbortController) {
    let state = t(
      "订阅已结束，检查会话权限后可重新开启。",
      "Subscription ended. Check session access before restarting.",
    );
    try {
      const res = await fetch("/api/watch", {
        method: "POST",
        body: JSON.stringify({ id, usage: usage.checked, text: text.checked }),
        headers: { "Content-Type": "application/json", "X-XTools": "1" },
        signal: controller.signal,
      });
      if (!res.ok || !res.body) throw Error("unavailable");
      const stream = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let rest = "";
      while (!controller.signal.aborted) {
        const { value, done } = await stream.read();
        if (done) break;
        rest += value;
        const lines = rest.split("\n");
        rest = lines.pop()!;
        for (const line of lines) {
          const row = JSON.parse(line);
          if (row.problem) throw Error("unavailable");
          if (typeof row.saved === "number") {
            indicator.textContent =
              t("订阅中 · 新增 ", "Subscribed · saved ") + row.saved;
          }
        }
      }
    } catch {
      state = t(
        "订阅不可用，请在插件详情检查会话读取权限。",
        "Subscription unavailable. Check session access in plugin details.",
      );
    } finally {
      if (controller.signal.aborted)
        state = t("记录已停止", "Recording stopped");
      if (current === controller) current = undefined;
      controller.abort();
      usage.disabled = text.disabled = false;
      stop.hidden = true;
      start.hidden = false;
      indicator.textContent = state;
      if (section.isConnected && !document.hidden)
        void refresh().catch(() => {});
    }
  }
  section.append(
    choices,
    muted(
      t(
        "仅观察本页打开期间开始并结束的轮次。离开后停止，不补录。工具事件可能丢失。正文默认关闭，自动脱敏可能遗漏敏感信息。",
        "Only complete new turns while here. Leaving stops recording. Tool events may be missing. Text is off by default and redaction may miss secrets.",
      ),
    ),
    bar(start, stop, indicator),
  );
  return section;
}
