export type UIState = { language: string; theme: "dark" | "light" };
type Mini = {
  host?: {
    ui?: {
      getState(): Promise<UIState>;
      subscribe(fn: (s: UIState) => void): { dispose(): void };
    };
    composer?: { append(value: string): Promise<void> };
    navigation?: {
      open(o: {
        id: "session";
        sessionId: string;
        source: "local";
      }): Promise<{ status: string }>;
    };
  };
  session?: { list: Function };
};
declare global {
  interface Window {
    miniapp?: Mini;
  }
}
export let root = document.querySelector("main")!;
type Desktop = {
  surface: ShadowRoot;
  request: (op: string, arg: unknown, signal: AbortSignal) => Promise<unknown>;
  insert: (text: string) => void;
  navigate: (id: string) => void;
};
let desktop: Desktop | undefined;
export function useDesktop(d: Desktop) {
  desktop = d;
  root = d.surface.querySelector("main")!;
}
let english = false;
export function locale(en: boolean) {
  english = en;
  ((desktop?.surface.host as HTMLElement) ?? document.documentElement).lang = en
    ? "en"
    : "zh";
}
export function t(zh: string, en: string) {
  return english ? en : zh;
}
export function el<K extends keyof HTMLElementTagNameMap>(
  key: K,
  text = "",
  cls = "",
) {
  const n = document.createElement(key);
  if (text) n.textContent = text;
  if (cls) n.className = cls;
  return n;
}
export function line(...nodes: Node[]) {
  const n = el("div", "", "line");
  n.append(...nodes);
  return n;
}
export function bar(...nodes: Node[]) {
  const n = el("div", "", "bar");
  n.append(...nodes);
  return n;
}
export function muted(text: string) {
  return el("p", text, "muted");
}
export function notify(msg: string) {
  const n = (desktop?.surface ?? document).querySelector("#status")!;
  n.replaceChildren();
  if (msg)
    n.append(
      line(
        el("span", msg),
        button(t("关闭", "Dismiss"), () => notify(""), "quiet"),
      ),
    );
}
function failure(e: unknown) {
  if (e instanceof Error && e.name === "AbortError") return;
  if (
    e instanceof Error &&
    ["PERMISSION_DENIED", "APPROVAL_REQUIRED", "NOT_PERMITTED"].includes(
      e.message,
    )
  )
    return notify(
      t(
        "会话读取不可用，请在插件详情检查会话权限。本地导入和项目记忆仍可用。",
        "Session access unavailable. Check plugin permissions. Imports and project memory still work.",
      ),
    );
  notify(
    t(
      "操作未完成。请检查授权、数据格式或客户端版本。",
      "Could not complete. Check permission, data format or client version.",
    ),
  );
}
export function button(text: string, click: () => unknown, cls = "") {
  const n = el("button", text, cls);
  n.type = "button";
  n.onclick = async () => {
    n.disabled = true;
    try {
      await click();
    } catch (e) {
      failure(e);
    } finally {
      n.disabled = false;
    }
  };
  return n;
}
export function form(submit: () => unknown, ...nodes: Node[]) {
  const f = el("form");
  f.append(...nodes);
  f.onsubmit = async (e) => {
    e.preventDefault();
    try {
      await submit();
    } catch (e) {
      failure(e);
    }
  };
  return f;
}
export function input(
  parent: HTMLElement,
  name: string,
  value = "",
  lines = 0,
) {
  const l = el("label", name, "field" + (lines ? " long" : ""));
  const ctl = lines ? el("textarea") : el("input");
  ctl.value = value;
  if (ctl instanceof HTMLTextAreaElement) ctl.rows = lines;
  else ctl.type = "text";
  l.append(ctl);
  parent.append(l);
  return ctl;
}
export function select(
  parent: HTMLElement,
  name: string,
  options: string[][],
  value: string,
) {
  const l = el("label", name, "field"),
    ctl = el("select");
  for (const [v, label] of options) {
    const o = el("option", label);
    o.value = v;
    ctl.append(o);
  }
  ctl.value = value;
  l.append(ctl);
  parent.append(l);
  return ctl;
}
export function check(
  parent: HTMLElement,
  name: string,
  checked: boolean,
  update?: (v: boolean) => void,
) {
  const l = el("label"),
    i = el("input");
  i.type = "checkbox";
  i.checked = checked;
  i.onchange = () => update?.(i.checked);
  l.append(i, name);
  parent.append(l);
  return i;
}
export function pager(
  offset: number,
  size: number,
  more: boolean,
  load: (o: number) => unknown,
) {
  const row = el("div", "", "pager");
  if (offset)
    row.append(
      button(t("上一页", "Previous"), () => load(Math.max(0, offset - size))),
    );
  if (offset || more)
    row.append(el("span", String(Math.floor(offset / size) + 1)));
  if (more) row.append(button(t("下一页", "Next"), () => load(offset + size)));
  return row;
}
export function stamp(at: number) {
  return Number.isFinite(at)
    ? new Date(at).toLocaleString(english ? "en-US" : "zh-CN")
    : "—";
}
let current: AbortController | undefined;
export function cancel() {
  current?.abort();
  current = undefined;
  root.removeAttribute("aria-busy");
}
export async function api<T>(op: string, body: unknown = {}): Promise<T> {
  cancel();
  const c = (current = new AbortController());
  root.setAttribute("aria-busy", "true");
  try {
    if (desktop) {
      const result = await desktop.request(op, body, c.signal);
      c.signal.throwIfAborted();
      return result as T;
    }
    const r = await fetch("/api/" + op, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-XTools": "1" },
      body: JSON.stringify(body),
      signal: c.signal,
    });
    const payload = await r.json();
    c.signal.throwIfAborted();
    if (!r.ok) throw Error(payload.problem || "unavailable");
    return payload;
  } finally {
    if (current === c) {
      root.removeAttribute("aria-busy");
      current = undefined;
    }
  }
}
export function append(text: string) {
  if (desktop) return desktop.insert(text);
  const composer = window.miniapp?.host?.composer;
  if (!composer)
    return notify(
      t(
        "请从本地聊天打开轻应用，或复制预览文字。",
        "Open from a local chat or copy the preview.",
      ),
    );
  return composer.append("\n" + text).then(
    () => notify(t("已追加至草稿，未发送。", "Added to draft. Nothing sent.")),
    () =>
      notify(
        t(
          "追加未确认，请先检查输入框。",
          "Append unconfirmed. Check the composer.",
        ),
      ),
  );
}
export function jump(sessionId: string) {
  if (desktop) return desktop.navigate(sessionId);
  const nav = window.miniapp?.host?.navigation;
  if (!nav)
    return notify(
      t("当前宿主不支持会话跳转", "Session navigation unavailable"),
    );
  return nav.open({ id: "session", sessionId, source: "local" }).then((r) => {
    if (r.status !== "opened") notify(t("已取消", "Cancelled"));
  });
}
export function title(text: string, help: string) {
  root.replaceChildren(el("h1", text), muted(help));
  root.focus();
}
export function empty(node: HTMLElement) {
  node.append(muted(t("没有匹配记录", "No matching records")));
}
