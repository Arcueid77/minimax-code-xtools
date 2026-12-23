"use strict";
const one = (selector) => document.querySelector(selector);
const all = (selector) => [...document.querySelectorAll(selector)];
const on = (element, type, fn) => element.addEventListener(type, fn);
const root = document.documentElement;
const repository = "https://github.com/Arcueid77/minimax-code-xtools";
const raw = "https://raw.githubusercontent.com/Arcueid77/minimax-code-xtools/main";
let language = startLanguage;
let mode = valid(requested) ? requested : valid(saved) ? saved : "auto";
const local = (zh, en) => (language === "en" ? en : zh);
const selector = one("#language");
const menu = one(".mobile");
const choices = one("#choices");
const nav = one("#menu");
const tabs = all("#tabs a");
const message = one("#message");
const hit = one("#hit");
const folder = one("#folder");

// The demo fixes the sample window and varies only the second cache hit rate.
function updateSample() {
  const current = Number(hit.value),
    drop = 86 - current;
  one("#pct").textContent = current + "%";
  hit.setAttribute("aria-valuetext", current + "%");
  const result = one("#result");
  result.classList.toggle("warn", drop >= 30);
  result.textContent =
    drop >= 30
      ? local(
          "触发预警，下降 " + drop + " 个百分点。",
          "Alert triggered. Cache hits dropped by " + drop + " percentage points.",
        )
      : local("未触发预警，命中率在阈值内。", "No alert. The drop is below the threshold.");
}
function fillSample() {
  const value = folder.value.trim();
  one("#expanded").textContent = value
    ? local(
        "检查 " + value + " 中的并发写入风险，列出需要补充的测试。",
        "Review " + value + " for concurrent writes and list missing tests.",
      )
    : local("请填写目录。", "Enter a folder.");
}
on(hit, "input", updateSample);
on(folder, "input", fillSample);

function loadPanelImage(panel) {
  const shot = panel.querySelector("[data-image]");
  if (!shot) return;
  const image = shot.querySelector("img");
  if (image.src !== shot.href) image.src = shot.href;
}

function applyLanguage(next) {
  language = next;
  root.lang = local("zh-CN", "en");
  document.title =
    "MiniMax Code XTools · " + local("本地编程助手工具箱", "Local toolkit for MiniMax Code Desktop");
  one("meta[name=description]").content = local(
    "MiniMax Code Desktop 的开源工具箱。追踪 Token 消耗，发现 Agent 异常，把其他 CLI 的进度接回当前草稿。",
    "An open-source toolkit for MiniMax Code Desktop. Track token usage, spot agent issues and bring work from other CLIs into your draft.",
  );
  for (const el of all("[data-label],[data-alt]")) {
    const attr = el.dataset.label ? "aria-label" : "alt";
    el.dataset.original ??= el.getAttribute(attr);
    el.setAttribute(attr, local(el.dataset.original, el.dataset.label || el.dataset.alt));
  }
  for (const el of all("[data-image]")) {
    el.href = "./assets/" + el.dataset.image + "-" + language + ".webp";
  }
  loadPanelImage(one(".feature:not([hidden])"));
  for (const link of all("[data-guide]"))
    link.href = repository + "/blob/main/" + local("README.md", "README.en.md");
  for (const el of all("[data-lang]")) el.setAttribute("aria-pressed", String(el.dataset.lang === mode));
  message.textContent = "";
  updateSample();
  fillSample();
}

function toggle(button, open) {
  button.setAttribute("aria-expanded", String(open));
  if (button === menu) nav.classList.toggle("open", open);
  else choices.hidden = !open;
}
function hideMenus() {
  toggle(menu, false);
  toggle(selector, false);
}
function showLanguage() {
  const open = choices.hidden;
  hideMenus();
  toggle(selector, open);
  if (open) choices.querySelector("[aria-pressed=true]").focus({ preventScroll: true });
}
on(selector, "click", showLanguage);
on(selector, "keydown", (e) => {
  if (e.key === "ArrowDown") {
    e.preventDefault();
    showLanguage();
  }
});
on(choices, "keydown", (e) => {
  const items = all("[data-lang]");
  const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
  if (step) {
    e.preventDefault();
    items[(items.indexOf(e.target) + items.length + step) % items.length].focus();
  }
});
for (const button of all("[data-lang]")) {
  on(button, "click", () => {
    mode = button.dataset.lang;
    const url = new URL(location.href);
    if (valid(mode)) url.searchParams.set("lang", mode);
    else url.searchParams.delete("lang");
    try {
      if (valid(mode)) localStorage.setItem(languageKey, mode);
      else localStorage.removeItem(languageKey);
    } catch {}
    history.replaceState(null, "", url);
    applyLanguage(valid(mode) ? mode : fromBrowser());
    hideMenus();
    selector.focus({ preventScroll: true });
  });
}
on(window, "languagechange", () => {
  if (mode === "auto") applyLanguage(fromBrowser());
});
on(menu, "click", () => {
  const open = !nav.classList.contains("open");
  hideMenus();
  toggle(menu, open);
  if (open) nav.querySelector("a").focus({ preventScroll: true });
});
on(nav, "click", hideMenus);
on(document, "keydown", (e) => {
  if (e.key !== "Escape") return;
  if (!choices.hidden) selector.focus();
  if (nav.classList.contains("open")) menu.focus();
  hideMenus();
});
function dismiss(e) {
  if (!e.target.closest(".language")) toggle(selector, false);
  if (!e.target.closest("#menu,.mobile")) toggle(menu, false);
}
on(document, "pointerdown", dismiss);
on(document, "focusin", dismiss);
on(matchMedia("(max-width:940px)"), "change", hideMenus);

// Each link is also a normal in-page anchor if JavaScript is disabled.
one("#tabs").setAttribute("role", "tablist");
function activate(active, user = false) {
  for (const tab of tabs) {
    const selected = tab === active,
      panel = one(tab.hash);
    if (selected && !root.classList.contains("pending")) loadPanelImage(panel);
    tab.tabIndex = selected ? 0 : -1;
    tab.setAttribute("aria-selected", String(selected));
    panel.hidden = !selected;
    panel.classList.toggle("show", selected && user);
  }
  if (user) {
    history.replaceState(null, "", active.hash);
    active.focus({ preventScroll: true });
  }
}
tabs.forEach((tab, n) => {
  const panel = one(tab.hash);
  tab.setAttribute("role", "tab");
  tab.setAttribute("aria-controls", panel.id);
  panel.setAttribute("role", "tabpanel");
  panel.setAttribute("aria-labelledby", tab.id);
  panel.tabIndex = 0;
  on(tab, "click", (e) => {
    if (e.ctrlKey || e.shiftKey || e.altKey || e.metaKey) return;
    e.preventDefault();
    activate(tab, true);
  });
  on(tab, "keydown", (e) => {
    const keys = { ArrowLeft: n - 1, ArrowRight: n + 1, Home: 0, End: tabs.length - 1, " ": n };
    if (!Object.hasOwn(keys, e.key)) return;
    e.preventDefault();
    activate(tabs[(keys[e.key] + tabs.length) % tabs.length], true);
  });
});
function fromHash(initial = false) {
  const tab = tabs.find((t) => t.hash === location.hash);
  if (tab) {
    activate(tab);
    one("#features").scrollIntoView({ behavior: "instant" });
  } else if (initial) activate(tabs[0]);
}
on(window, "hashchange", () => fromHash());
fromHash(true);
applyLanguage(startLanguage);
root.classList.remove("pending");

// Preserve native dialog semantics, focus restoration and touch scrolling.
const dialog = one("dialog"),
  pan = one(".pan"),
  full = one(".pan img");
let scale = 1,
  opener;
function zoom(delta) {
  scale = Math.min(4, Math.max(1, scale + delta));
  full.style.width = scale * 100 + "%";
  one("#shrink").disabled = scale === 1;
  one("#grow").disabled = scale === 4;
}
for (const shot of all(".shot"))
  on(shot, "click", (e) => {
    if (e.ctrlKey || e.shiftKey || e.metaKey || !dialog.showModal) return;
    e.preventDefault();
    opener = shot;
    full.src = shot.href;
    full.alt = shot.querySelector("img").alt;
    one("#caption").textContent = one(
      "#tab-" + shot.dataset.image + ' span[lang="' + root.lang + '"]',
    ).textContent;
    zoom(-4);
    dialog.showModal();
    pan.scrollTo(0, 0);
    one("#close").focus();
  });
on(one("#grow"), "click", () => zoom(0.5));
on(one("#shrink"), "click", () => zoom(-0.5));
on(dialog, "keydown", (e) => {
  if (!e.ctrlKey && !e.metaKey && ["+", "=", "-"].includes(e.key)) zoom(e.key === "-" ? -0.5 : 0.5);
});
on(one("#close"), "click", () => dialog.close());
on(dialog, "click", (e) => {
  if (e.target === dialog) dialog.close();
});
on(dialog, "close", () => opener?.focus({ preventScroll: true }));

// Put the URL next to step one on small screens, with just one focusable copy control.
const narrow = matchMedia("(max-width:700px)");
function placeDirectory() {
  const directory = one("#directory");
  if (narrow.matches) one(".steps li").append(directory);
  else one(".get strong").after(directory);
}
placeDirectory();
on(narrow, "change", placeDirectory);
on(one("#copy"), "click", async () => {
  const url = one("#url");
  try {
    await navigator.clipboard.writeText(url.textContent.trim());
    message.textContent = local("已复制 Windows 版下载链接。", "Windows download URL copied.");
  } catch {
    const selection = window.getSelection();
    selection?.selectAllChildren(url);
    message.textContent = local("已选中链接，请手动复制。", "URL selected. Copy it manually.");
  }
});

// Refresh only from the public distribution. Keep both links paired on failure.
async function publishedPackage() {
  try {
    const options = { credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(5500) };
    const response = await fetch(
      raw + "/package.json",
      options,
    );
    if (!response.ok) return;
    const { name, version } = await response.json();
    if (
      name !== "minimax-code-xtools" ||
      !/^\d+\.\d+\.\d+$/.test(version) ||
      version.localeCompare(one("[data-version]").textContent.slice(1), "en", { numeric: true }) <= 0
    )
      return;
    const path = "/packages/" + name + "-desktop-" + version + ".zip";
    const checksum = await fetch(raw + path + ".sha256", options);
    if (!checksum.ok || !/^[a-f0-9]{64}\s/i.test(await checksum.text())) return;
    one("#zip").href = raw + path;
    one("#url").textContent = raw + path;
    one("#digest").href = repository + "/blob/main" + path + ".sha256";
    for (const label of all("[data-version]")) label.textContent = "v" + version;
  } catch {
    /* Offline or unavailable. The pinned archive remains usable. */
  }
}
on(window, "load", publishedPackage);
