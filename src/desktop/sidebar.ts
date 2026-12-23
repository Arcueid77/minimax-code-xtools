const sidebar = '[data-testid="sidebar-content"]';
export function visible(n: HTMLElement) {
  const r = n.getBoundingClientRect();
  return (
    r.width > 0 &&
    r.height > 0 &&
    r.right > 0 &&
    r.left < innerWidth &&
    !n.closest("[hidden],[inert],[aria-hidden=true]") &&
    getComputedStyle(n).visibility !== "hidden"
  );
}
export function place() {
  for (const scope of document.querySelectorAll<HTMLElement>(sidebar)) {
    const find = (css: string) =>
      Array.from(scope.querySelectorAll<HTMLElement>(css)).find(
        (n) =>
          !n.closest("[data-xtools-entry],[data-session-id]") && visible(n),
      );
    const rail = find(
      '[data-testid="rail-nav-plugins"],[data-testid="rail-nav-search"]',
    );
    if (rail) return { scope, anchor: rail, rail: true, before: false };
    const nav = find(
      '.mavis-sidebar-item:is(.group\\/nav, :has(>button[aria-label])),[data-testid="web-sidebar-fixed-navigation"] .mavis-sidebar-item',
    );
    if (nav) return { scope, anchor: nav, rail: false, before: false };
    // Some Desktop builds render a direct button instead of a labelled wrapper.
    const direct = find(
      '.flex-col > button.mavis-sidebar-item:not([data-testid^="rail-nav-"])',
    );
    if (direct && !direct.closest('[data-testid="sidebar-session-list"]'))
      return { scope, anchor: direct, rail: false, before: false };
    const fallback = find(
      '[data-testid="sidebar-footer-actions"],[data-testid="sidebar-sections"],[data-testid="sidebar-session-list"]',
    );
    if (fallback) return { scope, anchor: fallback, rail: false, before: true };
  }
}
function entry(rail: boolean) {
  const wrap = document.createElement("div"),
    b = document.createElement("button");
  wrap.dataset.xtoolsEntry = rail ? "rail" : "full";
  wrap.style.cssText =
    "flex-shrink:0;display:flex;min-width:0;-webkit-app-region:no-drag";
  wrap.className =
    "desktop-text-ui-body mavis-sidebar-item group/nav flex items-center rounded-lg text-sm transition-colors text-text_default_primary hover:bg-bg_interaction_tertiary_hover";
  b.type = "button";
  b.title = "MiniMax Code XTools  ·  Ctrl + Alt + X";
  b.setAttribute("aria-label", "MiniMax Code XTools");
  b.setAttribute("aria-expanded", "false");
  b.setAttribute("aria-keyshortcuts", "Control+Alt+X");
  b.style.cssText =
    "display:flex;align-items:center;gap:8px;cursor:pointer;padding:0 8px;border:0;border-radius:8px;font:inherit;color:inherit;text-align:left;background:transparent;" +
    (rail
      ? "justify-content:center;width:36px;height:36px"
      : "width:100%;height:32px");
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 20 20");
  svg.setAttribute("width", "18");
  svg.setAttribute("height", "18");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(svg.namespaceURI, "path");
  path.setAttribute(
    "d",
    "M3 3.5h4.1L17 16.5h-4.1ZM3 16.5l4.1-5.3M13 8.8l4-5.3",
  );
  path.setAttribute("stroke", "currentColor");
  path.setAttribute("stroke-linejoin", "round");
  path.setAttribute("stroke-linecap", "round");
  path.setAttribute("fill", "none");
  path.setAttribute("stroke-width", "1.7");
  svg.append(path);
  b.append(svg);
  if (!rail) b.append("XTools");
  wrap.append(b);
  return { wrap, b };
}
export function mount(
  panel: HTMLElement,
  open: () => void,
  hide: () => void,
  theme: () => void,
) {
  let current: ReturnType<typeof entry> | undefined,
    host: ReturnType<typeof place>,
    tick = 0,
    disposed = false;
  const abort = new AbortController(),
    signal = abort.signal;
  function position() {
    const scope = host?.scope.getBoundingClientRect();
    const edge = scope?.width
      ? scope.right
      : (current?.b.getBoundingClientRect().right ?? 0) + 9;
    panel.style.left = (innerWidth - edge > 390 ? Math.max(0, edge) : 0) + "px";
  }
  function toggle(show: boolean, restore = true) {
    if (show === !panel.hidden) return;
    panel.hidden = !show;
    current?.b.setAttribute("aria-expanded", String(show));
    if (current)
      current.wrap.style.backgroundColor = show
        ? "color-mix(in srgb,currentColor 9%,transparent)"
        : "";
    if (show) {
      position();
      open();
    } else {
      hide();
      if (restore) current?.b.focus();
    }
  }
  const resize = new ResizeObserver(schedule);
  function sync() {
    tick = 0;
    if (disposed) return;
    if (panel.parentNode !== document.body && document.body)
      document.body.append(panel);
    const next = place();
    if (
      !current?.wrap.isConnected ||
      host?.anchor !== next?.anchor ||
      host?.rail !== next?.rail
    ) {
      current?.wrap.remove();
      current = undefined;
      resize.disconnect();
      host = next;
      if (next) {
        const n = (current = entry(next.rail));
        n.b.setAttribute("aria-expanded", String(!panel.hidden));
        n.b.onclick = (e) => {
          if (e.isTrusted) {
            e.stopPropagation();
            toggle(panel.hidden);
          }
        };
        if (next.before) next.anchor.before(n.wrap);
        else next.anchor.after(n.wrap);
        resize.observe(next.anchor);
      }
    }
    if (!panel.hidden) position();
    theme();
  }
  function schedule() {
    if (!disposed && !tick) tick = requestAnimationFrame(sync);
  }
  const ob = new MutationObserver((changes) => {
    if (
      current?.wrap.isConnected &&
      host?.anchor.isConnected &&
      panel.isConnected &&
      changes.every(
        (r) => r.type === "childList" && !host?.scope.contains(r.target),
      )
    )
      return;
    if (
      changes.some(
        (r) =>
          r.type === "attributes" ||
          Array.from(r.addedNodes).some((n) => n.nodeType === 1) ||
          Array.from(r.removedNodes).some((n) => n.nodeType === 1),
      )
    )
      schedule();
  });
  ob.observe(document, { subtree: true, childList: true });
  if (document.documentElement)
    ob.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["lang", "class", "data-theme", "style"],
      childList: true,
      subtree: false,
    });
  window.addEventListener("resize", schedule, { signal });
  document.addEventListener(
    "keydown",
    (e) => {
      if (!e.isTrusted || e.isComposing) return;
      if (
        (e.altKey && e.ctrlKey && e.code === "KeyX" && !e.repeat && current) ||
        (e.key === "Escape" && !panel.hidden)
      ) {
        e.preventDefault();
        e.stopImmediatePropagation();
        toggle(panel.hidden);
      }
    },
    { capture: true, signal },
  );
  document.addEventListener(
    "click",
    (e) => {
      if (
        !panel.hidden &&
        e.target instanceof Element &&
        e.target.closest(sidebar) &&
        !current?.wrap.contains(e.target)
      )
        toggle(false, false);
    },
    { capture: true, signal },
  );
  sync();
  return {
    open: () => toggle(true),
    close: (restore = true) => toggle(false, restore),
    dispose: () => {
      disposed = true;
      abort.abort();
      ob.disconnect();
      resize.disconnect();
      cancelAnimationFrame(tick);
      if (!panel.hidden) hide();
      current?.wrap.remove();
      panel.remove();
    },
  };
}
