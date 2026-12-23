// core/features.ts
var modules = [
  "alerts",
  "diagnostics",
  "agents",
  "import",
  "memory",
  "snippets"
];
var limits = {
  cache: 30,
  turn: 8e4,
  repeat: 4,
  failed: 3,
  idle: 180,
  slow: 90,
  agent: 5e4,
  context: 90
};
var rules = Object.keys(limits);
function settings(input2) {
  const s = input2;
  return {
    safe: s?.safe === true,
    recordUsage: s?.recordUsage !== false,
    recordPrompts: s?.recordPrompts === true,
    lang: s?.lang === "en" || s?.lang === "zh" ? s.lang : "auto",
    disabled: modules.filter(
      (m) => Array.isArray(s?.disabled) && s.disabled.includes(m)
    ),
    rules: Object.fromEntries(
      rules.map((key2) => {
        const item = s?.rules?.[key2], max = ["context", "cache"].includes(key2) ? 100 : 1e9;
        return [
          key2,
          {
            enabled: item?.enabled !== false,
            threshold: positive(item?.threshold, limits[key2], max),
            cooldown: positive(item?.cooldown, 60, 86400)
          }
        ];
      })
    )
  };
}
function positive(v, fallback, max) {
  return typeof v === "number" && Number.isSafeInteger(v) && v > 0 && v <= max ? v : fallback;
}
function enabled(s, id) {
  return !s.safe && !s.disabled.includes(id);
}
function language(s, locale2 = "zh") {
  return s.lang === "auto" ? /^en/i.test(locale2) ? "en" : "zh" : s.lang;
}
var FeatureManager = class {
  units = /* @__PURE__ */ new Map();
  active = /* @__PURE__ */ new Map();
  blocked = /* @__PURE__ */ new Set();
  register(unit) {
    if (this.units.has(unit.id)) throw new Error("duplicate feature");
    this.units.set(unit.id, unit);
    return this;
  }
  has(id) {
    return this.active.has(id);
  }
  reconcile(s) {
    this.blocked.clear();
    const requested = /* @__PURE__ */ new Set();
    const visit = (id, path) => {
      const u = this.units.get(id);
      if (!u || !enabled(s, id) || path.includes(id)) return false;
      if (requested.has(id)) return true;
      try {
        if (u.supported && !u.supported()) return false;
      } catch {
        return false;
      }
      if (u.needs && !u.needs.every((n) => visit(n, [...path, id])))
        return false;
      requested.add(id);
      return true;
    };
    for (const id of this.units.keys()) visit(id, []);
    for (const id of [...this.active.keys()].reverse())
      if (!requested.has(id)) this.stop(id);
    for (const id of requested) {
      if (this.active.has(id)) continue;
      const u = this.units.get(id);
      if (u.needs?.some((n) => !this.has(n))) continue;
      try {
        this.active.set(id, u.start() || (() => {
        }));
      } catch {
        this.blocked.add(id);
      }
    }
    return [...this.units.keys()].filter(
      (id) => enabled(s, id) && (!this.has(id) || this.blocked.has(id))
    );
  }
  stop(id) {
    const off2 = this.active.get(id);
    this.active.delete(id);
    try {
      off2?.();
    } catch {
    }
  }
  dispose() {
    for (const id of [...this.active.keys()].reverse()) this.stop(id);
  }
};

// client/ui.ts
var root = document.querySelector("main");
var english = false;
function locale(en) {
  english = en;
  document.documentElement.lang = en ? "en" : "zh";
}
function t(zh, en) {
  return english ? en : zh;
}
function el(key2, text = "", cls = "") {
  const n = document.createElement(key2);
  if (text) n.textContent = text;
  if (cls) n.className = cls;
  return n;
}
function line(...nodes) {
  const n = el("div", "", "line");
  n.append(...nodes);
  return n;
}
function bar(...nodes) {
  const n = el("div", "", "bar");
  n.append(...nodes);
  return n;
}
function muted(text) {
  return el("p", text, "muted");
}
function notify(msg) {
  const n = document.querySelector("#status");
  n.replaceChildren();
  if (msg)
    n.append(
      line(
        el("span", msg),
        button(t("\u5173\u95ED", "Dismiss"), () => notify(""), "quiet")
      )
    );
}
function failure(e) {
  if (e instanceof Error && e.name === "AbortError") return;
  if (e instanceof Error && ["PERMISSION_DENIED", "APPROVAL_REQUIRED", "NOT_PERMITTED"].includes(
    e.message
  ))
    return notify(
      t(
        "\u4F1A\u8BDD\u8BFB\u53D6\u4E0D\u53EF\u7528\uFF0C\u8BF7\u5728\u63D2\u4EF6\u8BE6\u60C5\u68C0\u67E5\u4F1A\u8BDD\u6743\u9650\u3002\u672C\u5730\u5BFC\u5165\u548C\u9879\u76EE\u8BB0\u5FC6\u4ECD\u53EF\u7528\u3002",
        "Session access unavailable. Check plugin permissions. Imports and project memory still work."
      )
    );
  notify(
    t(
      "\u64CD\u4F5C\u672A\u5B8C\u6210\u3002\u8BF7\u68C0\u67E5\u6388\u6743\u3001\u6570\u636E\u683C\u5F0F\u6216\u5BA2\u6237\u7AEF\u7248\u672C\u3002",
      "Could not complete. Check permission, data format or client version."
    )
  );
}
function button(text, click, cls = "") {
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
function form(submit, ...nodes) {
  const f = el("form");
  f.append(...nodes);
  f.onsubmit = async (e) => {
    e.preventDefault();
    try {
      await submit();
    } catch (e2) {
      failure(e2);
    }
  };
  return f;
}
function input(parent, name, value = "", lines = 0) {
  const l = el("label", name, "field" + (lines ? " long" : ""));
  const ctl = lines ? el("textarea") : el("input");
  ctl.value = value;
  if (ctl instanceof HTMLTextAreaElement) ctl.rows = lines;
  else ctl.type = "text";
  l.append(ctl);
  parent.append(l);
  return ctl;
}
function select(parent, name, options2, value) {
  const l = el("label", name, "field"), ctl = el("select");
  for (const [v, label] of options2) {
    const o = el("option", label);
    o.value = v;
    ctl.append(o);
  }
  ctl.value = value;
  l.append(ctl);
  parent.append(l);
  return ctl;
}
function check(parent, name, checked, update) {
  const l = el("label"), i = el("input");
  i.type = "checkbox";
  i.checked = checked;
  i.onchange = () => update?.(i.checked);
  l.append(i, name);
  parent.append(l);
  return i;
}
function pager(offset, size, more, load) {
  const row = el("div", "", "pager");
  if (offset)
    row.append(
      button(t("\u4E0A\u4E00\u9875", "Previous"), () => load(Math.max(0, offset - size)))
    );
  if (offset || more)
    row.append(el("span", String(Math.floor(offset / size) + 1)));
  if (more) row.append(button(t("\u4E0B\u4E00\u9875", "Next"), () => load(offset + size)));
  return row;
}
function stamp(at) {
  return Number.isFinite(at) ? new Date(at).toLocaleString(english ? "en-US" : "zh-CN") : "\u2014";
}
var current;
function cancel() {
  current?.abort();
  current = void 0;
  root.removeAttribute("aria-busy");
}
async function api(op, body = {}) {
  cancel();
  const c = current = new AbortController();
  root.setAttribute("aria-busy", "true");
  try {
    const r = await fetch("/api/" + op, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-XTools": "1" },
      body: JSON.stringify(body),
      signal: c.signal
    });
    const payload = await r.json();
    c.signal.throwIfAborted();
    if (!r.ok) throw Error(payload.problem || "unavailable");
    return payload;
  } finally {
    if (current === c) {
      root.removeAttribute("aria-busy");
      current = void 0;
    }
  }
}
function append(text) {
  const composer = window.miniapp?.host?.composer;
  if (!composer)
    return notify(
      t(
        "\u8BF7\u4ECE\u672C\u5730\u804A\u5929\u6253\u5F00\u8F7B\u5E94\u7528\uFF0C\u6216\u590D\u5236\u9884\u89C8\u6587\u5B57\u3002",
        "Open from a local chat or copy the preview."
      )
    );
  return composer.append("\n" + text).then(
    () => notify(t("\u5DF2\u8FFD\u52A0\u81F3\u8349\u7A3F\uFF0C\u672A\u53D1\u9001\u3002", "Added to draft. Nothing sent.")),
    () => notify(
      t(
        "\u8FFD\u52A0\u672A\u786E\u8BA4\uFF0C\u8BF7\u5148\u68C0\u67E5\u8F93\u5165\u6846\u3002",
        "Append unconfirmed. Check the composer."
      )
    )
  );
}
function jump(sessionId) {
  const nav2 = window.miniapp?.host?.navigation;
  if (!nav2)
    return notify(
      t("\u5F53\u524D\u5BBF\u4E3B\u4E0D\u652F\u6301\u4F1A\u8BDD\u8DF3\u8F6C", "Session navigation unavailable")
    );
  return nav2.open({ id: "session", sessionId, source: "local" }).then((r) => {
    if (r.status !== "opened") notify(t("\u5DF2\u53D6\u6D88", "Cancelled"));
  });
}
function title(text, help) {
  root.replaceChildren(el("h1", text), muted(help));
  root.focus();
}
function empty(node) {
  node.append(muted(t("\u6CA1\u6709\u5339\u914D\u8BB0\u5F55", "No matching records")));
}

// client/import.ts
function imports() {
  title(
    t("\u4F1A\u8BDD\u5BFC\u5165", "Session handoff"),
    t(
      "\u9009\u62E9\u6765\u6E90\u540E\u518D\u8BFB\u53D6\u3002\u672C\u5730\u53EA\u8BFB\uFF0C\u751F\u6210\u53EF\u5BA1\u9605\u7684\u6458\u5F55\uFF0C\u4E0D\u8FC1\u79FB\u539F\u4F1A\u8BDD\u3002",
      "Read on demand. Prepare excerpts locally without migrating the original session."
    )
  );
  const results = el("section"), preview = el("section");
  const options2 = [
    ["claude", "Claude Code"],
    ["codex", "Codex CLI"],
    ["kimi", "Kimi Code"],
    ["gemini", "Gemini CLI"],
    ["opencode", "OpenCode"],
    ["cursor", "Cursor \xB7 " + t("\u6587\u672C\u8BB0\u5F55", "transcripts")]
  ];
  const controls = form(() => load(0));
  const source = select(controls, t("\u6765\u6E90", "Source"), options2, "claude");
  const project = input(controls, t("\u9879\u76EE", "Project")), q = input(controls, t("\u6807\u9898\u6216 ID", "Title or ID"));
  const scan = button(t("\u67E5\u627E\u4F1A\u8BDD", "Find sessions"), () => load(0), "primary");
  controls.append(
    scan,
    button(t("\u91CD\u65B0\u8BFB\u53D6", "Rescan"), () => load(0, true))
  );
  source.onchange = () => {
    cancel();
    results.hidden = false;
    results.replaceChildren();
    preview.replaceChildren();
  };
  root.append(controls, results, preview);
  async function load(offset, refresh = false) {
    const data = await api("catalog", {
      source: source.value,
      project: project.value,
      q: q.value,
      offset,
      refresh
    });
    preview.replaceChildren();
    results.hidden = false;
    results.replaceChildren(
      el(
        "h2",
        source.selectedOptions[0].textContent + " \xB7 " + data.total + (data.limited ? "+" : "")
      )
    );
    if (!data.total) empty(results);
    for (const r of data.rows) {
      const article = el("article");
      article.append(
        line(
          el("strong", r.title),
          button(t("\u9884\u89C8", "Preview"), () => show(r.handle, r.title))
        ),
        el("small", r.project + " \xB7 " + stamp(r.updated))
      );
      results.append(article);
    }
    results.append(pager(offset, 20, data.total > offset + 20, load));
  }
  async function show(id, name) {
    let revision = "";
    const selected = /* @__PURE__ */ new Map(), list = el("section"), action = el("div"), draft = el("section");
    const f = form(() => page2(0)), search = input(f, t("\u641C\u7D22\u6D88\u606F\u6B63\u6587", "Search message text"));
    f.append(button(t("\u67E5\u627E", "Find"), () => page2(0)));
    const heading = line(
      el("strong", name),
      button(t("\u8FD4\u56DE\u5217\u8868", "Back to list"), () => {
        results.hidden = false;
        preview.replaceChildren();
      })
    );
    function selection() {
      const counts = {};
      for (const c of selected.values())
        for (const [k, v] of Object.entries(c))
          counts[k] = (counts[k] ?? 0) + v;
      action.replaceChildren(
        bar(
          el("strong", t("\u5DF2\u9009 ", "Selected ") + selected.size),
          button(t("\u751F\u6210\u4EA4\u63A5", "Prepare handoff"), prepare, "primary"),
          button(t("\u6E05\u7A7A", "Clear"), () => {
            selected.clear();
            list.querySelectorAll("input").forEach((i) => i.checked = false);
            selection();
          })
        ),
        muted(
          t("\u8131\u654F \xB7 ", "Redactions \xB7 ") + (Object.entries(counts).map(([k, n]) => k + " \xD7 " + n).join(", ") || "0")
        )
      );
      draft.replaceChildren();
    }
    async function page2(offset) {
      const p = await api("preview", { id, q: search.value, offset });
      if (revision !== p.revision) selected.clear();
      revision = p.revision;
      results.hidden = true;
      preview.replaceChildren(heading, f, action, draft, list);
      list.replaceChildren(
        muted(
          t("\u53EF\u89C1\u6D88\u606F ", "Visible messages ") + p.total + " \xB7 " + t("\u8DF3\u8FC7\u6216\u622A\u65AD ", "Skipped or dropped ") + p.skipped
        )
      );
      if (!p.total) empty(list);
      for (const r of p.rows) {
        const item = el("article");
        check(
          item,
          "#" + (r.id + 1) + " \xB7 " + r.role + (r.clipped ? " [\u2026]" : ""),
          selected.has(r.id),
          (on) => {
            if (on) selected.set(r.id, r.counts);
            else selected.delete(r.id);
            selection();
          }
        );
        item.append(
          el("p", r.text),
          el(
            "small",
            Object.entries(r.counts).map(([k, n]) => k + " \xD7 " + n).join(" \xB7 "),
            "warn"
          )
        );
        list.append(item);
      }
      list.append(pager(offset, 8, offset + 8 < p.total, page2));
      selection();
    }
    async function prepare() {
      if (!selected.size) {
        draft.replaceChildren(
          muted(t("\u8BF7\u5148\u52FE\u9009\u6D88\u606F", "Select messages first"))
        );
        return;
      }
      const result = await api("handoff", {
        id,
        revision,
        ids: [...selected.keys()],
        lang: document.documentElement.lang
      });
      draft.replaceChildren();
      const text = input(
        draft,
        result.file ? t(
          "Markdown \u5DF2\u4FDD\u5B58 \xB7 \u6838\u5BF9\u540E\u8FFD\u52A0\u8DEF\u5F84",
          "Markdown saved \xB7 review file reference"
        ) : t(
          "\u4EA4\u63A5\u8349\u7A3F \xB7 \u8BF7\u68C0\u67E5\u6B8B\u7559\u654F\u611F\u5185\u5BB9",
          "Draft \xB7 check for remaining sensitive data"
        ),
        result.draft,
        6
      );
      draft.append(
        bar(
          button(
            t("\u8FFD\u52A0\u5230\u8F93\u5165\u6846", "Append to draft"),
            () => append(text.value),
            "primary"
          )
        )
      );
    }
    await page2(0);
  }
}

// client/notes.ts
function options() {
  return [
    ["bookmark", t("\u4E66\u7B7E", "Bookmark")],
    ["requirement", t("\u9700\u6C42", "Requirement")],
    ["decision", t("\u51B3\u7B56", "Decision")],
    ["tried", t("\u5DF2\u5C1D\u8BD5", "Tried")],
    ["abandoned", t("\u5DF2\u653E\u5F03", "Abandoned")],
    ["open", t("\u9057\u7559\u95EE\u9898", "Open issue")],
    ["resolved", t("\u5DF2\u89E3\u51B3", "Resolved")],
    ["superseded", t("\u5DF2\u88AB\u66FF\u4EE3", "Superseded")]
  ];
}
function editNote(parent, n, done) {
  const f = form(save2);
  const project = input(f, t("\u9879\u76EE", "Project"), n.project), kind = select(f, t("\u7C7B\u578B", "Kind"), options(), n.kind ?? "bookmark");
  const tags = input(f, t("\u6807\u7B7E", "Tags"), n.tags), text = input(f, t("\u5185\u5BB9", "Text"), n.text, 5), note = input(f, t("\u5907\u6CE8", "Note"), n.note, 2);
  async function save2() {
    await api("save", {
      note: {
        ...n,
        project: project.value,
        kind: kind.value,
        tags: tags.value,
        text: text.value,
        note: note.value
      }
    });
    f.remove();
    await done();
  }
  f.append(
    button(t("\u4FDD\u5B58", "Save"), save2, "primary"),
    button(t("\u53D6\u6D88", "Cancel"), () => f.remove())
  );
  parent.replaceChildren(f);
  text.focus();
}
function notes() {
  title(
    t("\u9879\u76EE\u8BB0\u5FC6", "Project memory"),
    t(
      "\u624B\u52A8\u6574\u7406\uFF0C\u4E0D\u8C03\u7528\u6A21\u578B\u3002\u53EF\u6536\u85CF\u5DF2\u4FDD\u5B58\u7684\u6D88\u606F\u548C\u6700\u8FD1\u56DE\u590D\u3002",
      "Organize notes manually or bookmark saved messages or the latest reply. No model calls."
    )
  );
  const f = form(() => load(0)), edit = el("div"), list = el("section");
  const project = input(f, t("\u9879\u76EE", "Project")), kind = select(
    f,
    t("\u7C7B\u578B", "Kind"),
    [["", t("\u5168\u90E8", "All")], ...options()],
    ""
  );
  const q = input(f, t("\u5185\u5BB9\u3001\u5907\u6CE8\u6216\u6807\u7B7E", "Text, notes or tags"));
  f.append(
    button(t("\u67E5\u8BE2", "Search"), () => load(0)),
    button(
      t("\u65B0\u589E", "New"),
      () => editNote(edit, { project: project.value }, () => load(0)),
      "primary"
    )
  );
  root.append(f, edit, list);
  async function load(offset) {
    const data = await api("notes", {
      q: q.value,
      offset,
      kind: kind.value,
      project: project.value
    });
    list.replaceChildren();
    if (!data.total) empty(list);
    for (const n of data.rows) {
      const row = el("article");
      const remove = button(
        t("\u5220\u9664", "Delete"),
        async () => {
          if (remove.dataset.confirm) {
            await api("remove", { note: n });
            return load(0);
          }
          remove.textContent = t("\u786E\u8BA4\u5220\u9664", "Confirm deletion");
          remove.dataset.confirm = "1";
        },
        "quiet"
      );
      const tools = bar(
        button(t("\u8FFD\u52A0\u8349\u7A3F", "Append"), () => append(n.text)),
        button(
          t("\u7F16\u8F91", "Edit"),
          () => editNote(edit, n, () => load(offset)),
          "quiet"
        ),
        remove
      );
      if (n.session)
        tools.append(
          button(t("\u539F\u4F1A\u8BDD", "Open session"), () => jump(n.session), "quiet")
        );
      row.append(
        line(
          el(
            "strong",
            n.project + " \xB7 " + options().find(([k]) => k === n.kind)?.[1]
          ),
          el("small", stamp(n.updated))
        ),
        el("p", n.text),
        muted([n.tags, n.note, n.turn].filter(Boolean).join(" \xB7 ")),
        tools
      );
      list.append(row);
    }
    list.append(pager(offset, 10, data.total > offset + 10, load));
  }
  return load(0);
}

// client/observe.ts
var current2;
function stopWatch() {
  current2?.abort();
  current2 = void 0;
}
function observation(id, refresh) {
  const section = el("section");
  const choices = bar();
  const usage = check(
    choices,
    t("\u6A21\u578B\u3001\u72B6\u6001\u548C\u5DE5\u5177\u6B21\u6570", "Model, status and tool counts"),
    true
  );
  const text = check(
    choices,
    t("\u4FDD\u5B58\u8131\u654F\u56DE\u590D\u6B63\u6587", "Save redacted replies"),
    false
  );
  const indicator = el("span", "", "accent");
  indicator.setAttribute("role", "status");
  const stop = button(t("\u505C\u6B62\u8BB0\u5F55", "Stop recording"), stopWatch);
  stop.hidden = true;
  const start = button(t("\u8BB0\u5F55\u6B64\u4F1A\u8BDD\u7684\u65B0\u8F6E\u6B21", "Record new turns"), () => {
    if (!usage.checked && !text.checked) {
      notify(t("\u8BF7\u81F3\u5C11\u9009\u62E9\u4E00\u9879", "Select at least one option"));
      return;
    }
    stopWatch();
    const controller = current2 = new AbortController();
    start.hidden = true;
    stop.hidden = false;
    usage.disabled = text.disabled = true;
    indicator.textContent = t("\u6B63\u5728\u8FDE\u63A5\u2026", "Connecting\u2026");
    void read(controller);
  });
  async function read(controller) {
    let state = t(
      "\u8BA2\u9605\u5DF2\u7ED3\u675F\uFF0C\u68C0\u67E5\u4F1A\u8BDD\u6743\u9650\u540E\u53EF\u91CD\u65B0\u5F00\u542F\u3002",
      "Subscription ended. Check session access before restarting."
    );
    try {
      const res = await fetch("/api/watch", {
        method: "POST",
        body: JSON.stringify({ id, usage: usage.checked, text: text.checked }),
        headers: { "Content-Type": "application/json", "X-XTools": "1" },
        signal: controller.signal
      });
      if (!res.ok || !res.body) throw Error("unavailable");
      const stream = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let rest = "";
      while (!controller.signal.aborted) {
        const { value, done } = await stream.read();
        if (done) break;
        rest += value;
        const lines = rest.split("\n");
        rest = lines.pop();
        for (const line2 of lines) {
          const row = JSON.parse(line2);
          if (row.problem) throw Error("unavailable");
          if (typeof row.saved === "number") {
            indicator.textContent = t("\u8BA2\u9605\u4E2D \xB7 \u65B0\u589E ", "Subscribed \xB7 saved ") + row.saved;
          }
        }
      }
    } catch {
      state = t(
        "\u8BA2\u9605\u4E0D\u53EF\u7528\uFF0C\u8BF7\u5728\u63D2\u4EF6\u8BE6\u60C5\u68C0\u67E5\u4F1A\u8BDD\u8BFB\u53D6\u6743\u9650\u3002",
        "Subscription unavailable. Check session access in plugin details."
      );
    } finally {
      if (controller.signal.aborted)
        state = t("\u8BB0\u5F55\u5DF2\u505C\u6B62", "Recording stopped");
      if (current2 === controller) current2 = void 0;
      controller.abort();
      usage.disabled = text.disabled = false;
      stop.hidden = true;
      start.hidden = false;
      indicator.textContent = state;
      if (section.isConnected && !document.hidden)
        void refresh().catch(() => {
        });
    }
  }
  section.append(
    choices,
    muted(
      t(
        "\u4EC5\u89C2\u5BDF\u672C\u9875\u6253\u5F00\u671F\u95F4\u5F00\u59CB\u5E76\u7ED3\u675F\u7684\u8F6E\u6B21\u3002\u79BB\u5F00\u540E\u505C\u6B62\uFF0C\u4E0D\u8865\u5F55\u3002\u5DE5\u5177\u4E8B\u4EF6\u53EF\u80FD\u4E22\u5931\u3002\u6B63\u6587\u9ED8\u8BA4\u5173\u95ED\uFF0C\u81EA\u52A8\u8131\u654F\u53EF\u80FD\u9057\u6F0F\u654F\u611F\u4FE1\u606F\u3002",
        "Only complete new turns while here. Leaving stops recording. Tool events may be missing. Text is off by default and redaction may miss secrets."
      )
    ),
    bar(start, stop, indicator)
  );
  return section;
}

// client/review.ts
function review(reload) {
  const box = el("details"), controls = el("form"), out = el("section");
  box.append(
    el("summary", t("\u5BFC\u5165\u8BB0\u5F55", "Import records")),
    muted(
      t(
        "\u4ECE\u539F\u751F\u9762\u677F\u7684\u300C\u8DE8\u4F1A\u8BDD\u5386\u53F2\u300D\u590D\u5236 XTools JSON\u3002\u4E5F\u53EF\u9009\u62E9\u6587\u672C\u3001Markdown \u6216\u5E26 messages \u6570\u7EC4\u7684 JSON\u3002\u53EA\u5199\u5165\u672C\u5730\u5386\u53F2\uFF0C\u7F3A\u5931\u65F6\u95F4\u4F7F\u7528\u5BFC\u5165\u65F6\u95F4\u3002",
        "Copy XTools JSON from Across sessions in the native pane or choose text, Markdown or JSON with a messages array. Imports stay here. Missing dates use import time."
      )
    )
  );
  const kind = select(
    controls,
    t("\u683C\u5F0F", "Format"),
    [
      ["json", "JSON"],
      ["user", t("\u9700\u6C42\u6587\u672C", "Prompt text")],
      ["assistant", t("\u56DE\u590D\u6587\u672C", "Reply text")]
    ],
    "json"
  );
  const project = input(
    controls,
    t("\u9879\u76EE\uFF08\u624B\u52A8\u5BFC\u5165\uFF09", "Project (manual imports)")
  );
  const file = el("input");
  file.type = "file";
  file.accept = ".json,.txt,.md";
  const label = el(
    "label",
    t("\u9009\u62E9\u672C\u5730\u6587\u4EF6 \xB7 \u4E0A\u9650 120 KB", "Local file \xB7 up to 120 KB"),
    "field"
  );
  label.append(file);
  controls.append(label);
  const raw = input(controls, t("\u5386\u53F2\u5185\u5BB9", "History content"), "", 5);
  raw.placeholder = '{"messages":[{"role":"user","text":"\u2026"}]}';
  file.onchange = async () => {
    const f = file.files?.[0];
    if (!f) return;
    invalidate();
    raw.value = "";
    if (f.size > 12e4) {
      notify(
        t("\u6587\u4EF6\u8D85\u8FC7 120 KB\uFF0C\u8BF7\u62C6\u5206\u540E\u5BFC\u5165\u3002", "Split files larger than 120 KB.")
      );
      return;
    }
    try {
      const text = await f.text();
      if (file.files?.[0] !== f) return;
      raw.value = text;
      kind.value = /\.json$/i.test(f.name) ? "json" : "user";
    } catch {
      notify(t("\u6587\u4EF6\u8BFB\u53D6\u5931\u8D25", "Cannot read file"));
    }
  };
  const invalidate = () => {
    out.replaceChildren();
  };
  controls.oninput = invalidate;
  controls.onsubmit = (e) => e.preventDefault();
  controls.append(
    button(t("\u9884\u89C8\u8131\u654F\u7ED3\u679C", "Preview redactions"), async () => {
      invalidate();
      if (new TextEncoder().encode(raw.value).length > 12e4) {
        notify(
          t("\u8BF7\u5C06\u5185\u5BB9\u62C6\u5206\u4E3A 120 KB \u4EE5\u5185\u7684\u5C0F\u6BB5\u3002", "Use batches up to 120 KB.")
        );
        return;
      }
      const r = await api("review", {
        project: project.value,
        raw: raw.value,
        kind: kind.value
      });
      const picked = /* @__PURE__ */ new Set();
      out.replaceChildren(
        el(
          "strong",
          t("\u8131\u654F \xB7 ", "Redactions \xB7 ") + (Object.entries(r.counts).map(([k, n]) => k + " \xD7 " + n).join(", ") || "0")
        ),
        muted(
          t(
            "\u53EA\u4FDD\u5B58\u52FE\u9009\u9879\uFF0C\u8BF7\u5148\u68C0\u67E5\u9057\u6F0F\u3002\u9884\u89C8 5 \u5206\u949F\u6709\u6548\u3002",
            "Only checked items are saved. Check for missed secrets. Preview expires in 5 minutes."
          )
        )
      );
      const all = check(out, t("\u5168\u9009", "Select all"), false, (on) => {
        out.querySelectorAll("article input").forEach((x, i) => {
          x.checked = on;
          if (on) picked.add(i);
          else picked.delete(i);
        });
      });
      r.items.forEach((m, i) => {
        const row = el("article");
        check(
          row,
          [m.project, stamp(m.at), m.role || m.state, m.model].filter(Boolean).join(" \xB7 "),
          false,
          (on) => {
            if (on) picked.add(i);
            else picked.delete(i);
            all.checked = picked.size === r.items.length;
          }
        );
        row.append(el("p", m.text ?? JSON.stringify(m.usage ?? {})));
        out.append(row);
      });
      const consent = r.items.some((m) => m.text) ? check(
        out,
        t("\u5141\u8BB8\u4FDD\u5B58\u5DF2\u52FE\u9009\u7684\u6B63\u6587", "Allow storage of selected text"),
        false
      ) : void 0;
      out.append(
        bar(
          button(
            t("\u4FDD\u5B58\u9009\u4E2D\u8BB0\u5F55", "Save selected records"),
            async () => {
              const selected = [...picked];
              if (!selected.length || !consent?.checked && selected.some((i) => r.items[i].text)) {
                notify(
                  t(
                    "\u8BF7\u52FE\u9009\u8BB0\u5F55\uFF0C\u542B\u6B63\u6587\u65F6\u9700\u53E6\u884C\u786E\u8BA4\u3002",
                    "Select records and confirm text storage separately."
                  )
                );
                return;
              }
              const result = await api(
                "savehistory",
                { token: r.token, selected, allowText: !!consent?.checked }
              );
              out.replaceChildren();
              raw.value = file.value = "";
              box.open = false;
              notify(
                t("\u5DF2\u65B0\u589E ", "Added ") + result.added + t(" \xB7 \u6DD8\u6C70\u65E7\u8BB0\u5F55 ", " \xB7 Old rows evicted ") + result.evicted
              );
              await reload();
            },
            "primary"
          ),
          button(t("\u53D6\u6D88", "Cancel"), async () => {
            raw.value = file.value = "";
            invalidate();
            await api("discard");
          })
        )
      );
    })
  );
  box.append(controls, out);
  return box;
}

// client/history.ts
var num = (v, unit = "") => v == null ? "\u2014" : v + unit;
function bookmark(edit, project, session, text, turn = "") {
  return button(
    t("\u6536\u85CF", "Bookmark"),
    () => editNote(
      edit,
      { session, project, text, turn },
      () => notify(t("\u5DF2\u4FDD\u5B58\u4E66\u7B7E", "Bookmark saved"))
    )
  );
}
async function diagnostics(memory) {
  title(
    t("\u8FD0\u884C\u8BCA\u65AD", "Diagnostics"),
    t(
      "\u67E5\u770B\u672C\u5730\u8BB0\u5F55\uFF0C\u6216\u6309\u9700\u8BFB\u53D6\u6700\u8FD1 50 \u4E2A\u7528\u6237\u4F1A\u8BDD\u3002\u7528\u91CF\u4E0E\u7F13\u5B58\u6570\u636E\u53EF\u4ECE\u539F\u751F\u9762\u677F\u5BFC\u5165\u3002",
      "Review local records or request up to 50 recent chats. Import token and cache figures from the native pane."
    )
  );
  const list = el("section"), detail = el("section");
  const f = form(load);
  const project = input(f, t("\u9879\u76EE", "Project")), q = input(f, t("\u4F1A\u8BDD\u6807\u9898", "Session title"));
  const since = select(
    f,
    t("\u65F6\u95F4", "Period"),
    [
      ["0", t("\u4E0D\u9650", "All")],
      ["1", t("\u8FD1 24 \u5C0F\u65F6", "Last 24h")],
      ["7", t("\u8FD1 7 \u5929", "7 days")],
      ["30", t("\u8FD1 30 \u5929", "30 days")]
    ],
    "0"
  );
  const from = () => +since.value ? Date.now() - Number(since.value) * 864e5 : 0;
  f.append(
    button(t("\u8BFB\u53D6\u4F1A\u8BDD", "Load sessions"), load, "primary"),
    button(t("\u672C\u5730\u5386\u53F2", "Local history"), () => show())
  );
  root.append(f, list, detail);
  async function load() {
    stopWatch();
    detail.replaceChildren();
    list.replaceChildren();
    list.hidden = false;
    const rows = await api("sessions", {
      q: q.value,
      project: project.value,
      since: from()
    });
    if (!rows.length) empty(list);
    for (const info of rows) {
      const item = el("article");
      item.append(
        line(el("strong", info.title), el("small", info.status)),
        el("small", info.project + " \xB7 " + stamp(info.at)),
        bar(
          button(t("\u89C2\u5BDF\u4E0E\u56DE\u770B", "Observe and review"), () => show(info)),
          button(
            t("\u6700\u8FD1\u56DE\u590D", "Last reply"),
            async () => {
              const r = await api("last", { id: info.id });
              const edit = el("div"), answer = el("p", r.answer || "\u2014");
              extra.replaceChildren(answer, edit);
              if (r.answer) {
                const actions = bar(
                  button(t("\u8FFD\u52A0\u8349\u7A3F", "Append"), () => append(r.answer))
                );
                if (memory)
                  actions.append(
                    bookmark(edit, info.project, info.id, r.answer)
                  );
                extra.insertBefore(actions, edit);
              }
            },
            "quiet"
          ),
          button(t("\u6253\u5F00", "Open"), () => jump(info.id), "quiet")
        )
      );
      const extra = el("div");
      item.append(extra);
      list.append(item);
    }
  }
  async function show(info) {
    stopWatch();
    list.hidden = true;
    const out = el("section"), filter = form(() => page2(0));
    const model = input(filter, t("\u6A21\u578B", "Model")), search = input(filter, t("\u6B63\u6587\u68C0\u7D22", "Text search"));
    const issues = check(filter, t("\u53EA\u770B\u5F02\u5E38", "Anomalies only"), false);
    const prompts = check(filter, t("\u6211\u7684\u9700\u6C42", "My prompts"), false);
    filter.append(button(t("\u67E5\u8BE2", "Search"), () => page2(0)));
    const refresh = () => page2(0);
    detail.replaceChildren(
      line(
        el("h2", info?.title ?? t("\u672C\u5730\u5386\u53F2", "Local history")),
        button(t("\u8FD4\u56DE", "Back"), () => {
          stopWatch();
          list.hidden = false;
          detail.replaceChildren();
        })
      ),
      info ? observation(info.id, refresh) : review(refresh),
      muted(
        info ? t(
          "\u4EC5\u663E\u793A\u624B\u52A8\u8BA2\u9605\u7684\u672C\u5730\u8BB0\u5F55\u3002\u5DE5\u5177\u6B21\u6570\u662F\u89C2\u5BDF\u503C\uFF0C\u4EE4\u724C\u4E0E\u751F\u6210\u8BA1\u65F6\u4E0D\u53EF\u7528\u3002",
          "Locally observed records only. Tool counts may be partial. Token and generation timing unavailable."
        ) : t(
          "\u4EC5\u663E\u793A\u7528\u6237\u5BFC\u5165\u7684\u8BB0\u5F55\u3002\u539F\u751F\u9762\u677F\u6309\u8F6E\u6C47\u603B\uFF0C\u8017\u65F6\u542B\u5DE5\u5177\uFF0C\u4E0D\u63D0\u4F9B\u8BF7\u6C42\u7EA7\u9996\u54CD\u5E94\u548C\u751F\u6210\u901F\u5EA6\u3002",
          "Imported records only. Native elapsed time includes tools. Request TTFT and generation speed unavailable."
        )
      ),
      filter,
      out
    );
    async function page2(offset) {
      const query = {
        id: info?.id,
        local: !info,
        project: info ? "" : project.value,
        since: from(),
        model: model.value,
        q: search.value,
        anomalies: issues.checked,
        requests: prompts.checked,
        offset
      };
      const { rows, total } = await api("history", query);
      out.replaceChildren(
        line(
          el("strong", t("\u8BB0\u5F55 ", "Records ") + total),
          el(
            "small",
            info ? t("\u4F1A\u8BDD\u89C2\u5BDF", "Observed") : t("\u624B\u52A8\u5BFC\u5165", "Imported")
          )
        )
      );
      if (!rows.length) {
        empty(out);
        return;
      }
      const measurements = rows.filter((r) => !r.role);
      if (measurements.length) {
        out.append(
          bar(
            button(
              t("\u5BFC\u51FA\u672C\u9875\u8131\u654F\u7EDF\u8BA1", "Export redacted statistics"),
              async () => {
                const path = await api("diagnostic", query);
                notify(t("\u5DF2\u4FDD\u5B58\u5230 ", "Saved to ") + path);
              }
            )
          )
        );
        if (measurements.some((r) => r.hit != null))
          out.append(
            el(
              "p",
              t("\u672C\u9875\u547D\u4E2D\u7387 \xB7 \u65E9 \u2192 \u665A  ", "Page cache \xB7 oldest first  ") + measurements.slice().reverse().map((r) => num(r.hit, "%")).join(" \u203A "),
              "accent"
            )
          );
      }
      for (const r of rows) {
        const item = el("article");
        item.append(
          line(
            el("strong", r.project + " \xB7 " + (r.role || r.model || "\u2014")),
            el("small", stamp(r.at))
          )
        );
        if (r.text) {
          const edit = el("div"), actions = bar(
            button(t("\u8FFD\u52A0\u8349\u7A3F", "Append"), () => append(r.text))
          );
          if (memory)
            actions.append(bookmark(edit, r.project, info?.id ?? "", r.text));
          item.append(el("p", r.text), actions, edit);
        } else {
          const m = el("div", "", "metrics");
          for (const [label, v] of [
            [t("\u8F93\u5165", "Input"), num(r.usage?.inputTokens)],
            [t("\u8F93\u51FA", "Output"), num(r.usage?.outputTokens)],
            [t("\u7F13\u5B58\u8BFB", "Read"), num(r.usage?.cacheReadTokens)],
            [t("\u7F13\u5B58\u5199", "Write"), num(r.usage?.cacheWriteTokens)],
            [t("\u547D\u4E2D\u7387", "Cache"), num(r.hit, "%")],
            [t("\u6574\u8F6E", "Elapsed"), num(r.duration, " ms")],
            [
              t("\u5DE5\u5177 / \u5931\u8D25", "Tools / failed"),
              num(r.tools) + " / " + num(r.failed)
            ]
          ]) {
            const pair = el("div");
            pair.append(el("small", label), el("b", v));
            m.append(pair);
          }
          item.append(
            m,
            el(
              "small",
              [r.child ? "Agent" : null, r.state, ...r.issues ?? []].filter(Boolean).join(" \xB7 "),
              r.issues?.length || r.failed || r.state === "error" ? "warn" : "accent"
            )
          );
        }
        out.append(item);
      }
      out.append(pager(offset, 12, offset + 12 < total, page2));
    }
    await refresh();
  }
  await show();
}

// client/app.ts
var nav = document.querySelector("nav");
var key = "xtools.v1.preferences";
var pref = settings();
var page = "home";
var host = {
  theme: matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light",
  language: navigator.language
};
try {
  pref = settings(JSON.parse(localStorage.getItem(key) ?? "{}"));
} catch {
}
var manager = new FeatureManager();
var features = ["diagnostics", "import", "memory"];
for (const id of features)
  manager.register({
    id,
    supported: () => typeof fetch === "function",
    start() {
      return () => {
        if (page === id) cancel();
      };
    }
  });
function save(p) {
  pref = p;
  try {
    localStorage.setItem(key, JSON.stringify(pref));
  } catch {
    notify(t("\u4EC5\u672C\u6B21\u6709\u6548", "Changes apply to this view only"));
  }
  draw("settings");
  if (pref.safe || pref.disabled.includes("import"))
    void api("forget").catch(() => {
    });
}
function draw(next) {
  stopWatch();
  cancel();
  document.documentElement.dataset.theme = host.theme;
  locale(language(pref, host.language) === "en");
  const missing = manager.reconcile(pref);
  const labels = {
    home: t("\u6982\u89C8", "Overview"),
    diagnostics: t("\u8FD0\u884C\u8BCA\u65AD", "Diagnostics"),
    import: t("\u4F1A\u8BDD\u5BFC\u5165", "Handoff"),
    memory: t("\u9879\u76EE\u8BB0\u5FC6", "Memory"),
    settings: t("\u529F\u80FD\u4E0E\u8BBE\u7F6E", "Settings"),
    alerts: "",
    agents: "",
    snippets: ""
  };
  page = next === "settings" || next === "home" || manager.has(next) ? next : "home";
  const tabs = [
    "home",
    ...features.filter((f) => manager.has(f)),
    "settings"
  ];
  nav.replaceChildren(
    ...tabs.map((id) => {
      const n = button(labels[id], () => draw(id));
      if (id === page) n.setAttribute("aria-current", "page");
      return n;
    })
  );
  if (page === "settings") {
    title(
      labels.settings,
      t(
        "\u8F7B\u5E94\u7528\u8BBE\u7F6E\u4FDD\u7559\u5728\u672C\u5730\u3002\u539F\u751F\u9884\u8B66\u7B49\u529F\u80FD\u53EF\u5728\u8F93\u5165\u6846\u4E0A\u65B9\u7684 XTools \u4E2D\u7BA1\u7406\u3002",
        "Mini App preferences stay local. Manage native alerts and snippets in XTools above the composer."
      )
    );
    const l = bar();
    select(
      l,
      "\u8BED\u8A00 / Language",
      [
        ["auto", t("\u8DDF\u968F\u5BA2\u6237\u7AEF", "Follow client")],
        ["zh", "\u4E2D\u6587"],
        ["en", "English"]
      ],
      pref.lang
    ).onchange = (e) => save(settings({ ...pref, lang: e.target.value }));
    root.append(l);
    const row = el("article");
    check(
      row,
      t("\u5B89\u5168\u6A21\u5F0F \xB7 \u6682\u505C\u8F7B\u5E94\u7528\u529F\u80FD", "Safe mode \xB7 pause Mini App features"),
      pref.safe,
      (safe) => save({ ...pref, safe })
    );
    root.append(row);
    for (const id of features) {
      const row2 = el("article");
      check(
        row2,
        labels[id],
        !pref.disabled.includes(id),
        (on) => save({
          ...pref,
          disabled: on ? pref.disabled.filter((x) => x !== id) : [...pref.disabled, id]
        })
      );
      if (missing.includes(id))
        row2.append(muted(t("\u5F53\u524D\u5BBF\u4E3B\u63A5\u53E3\u4E0D\u53EF\u7528", "Host API unavailable")));
      root.append(row2);
    }
    root.append(
      button(t("\u6062\u590D\u9ED8\u8BA4\u8BBE\u7F6E", "Restore defaults"), () => save(settings()))
    );
    const erase = el("article");
    erase.append(
      el("h2", t("\u7BA1\u7406\u672C\u5730\u5386\u53F2", "Manage local history")),
      muted(
        t(
          "\u6700\u591A\u4FDD\u5B58 10,000 \u6761\u5BFC\u5165\u548C\u89C2\u5BDF\u8BB0\u5F55\u3002\u6E05\u9664\u64CD\u4F5C\u4F1A\u505C\u6B62\u6240\u6709\u7A97\u53E3\u7684\u8BB0\u5F55\uFF0C\u4E0D\u5F71\u54CD\u9879\u76EE\u8BB0\u5FC6\u3001\u539F\u751F\u9762\u677F\u6216\u539F\u4F1A\u8BDD\u3002",
          "Up to 10,000 imported and observed records. Erasing stops recording in all windows and leaves notes, native history and source chats intact."
        )
      )
    );
    const modes = bar();
    for (const [mode, label] of [
      ["text", t("\u6E05\u9664\u6B63\u6587", "Erase text")],
      ["usage", t("\u6E05\u9664\u7EDF\u8BA1", "Erase metrics")],
      ["all", t("\u6E05\u9664\u5168\u90E8\u8BB0\u5F55", "Erase all records")]
    ]) {
      const b = button(label, async () => {
        if (!b.dataset.confirm) {
          b.dataset.confirm = "yes";
          b.textContent = t("\u786E\u8BA4 \xB7 ", "Confirm \xB7 ") + label;
          return;
        }
        const count = await api("erase", { confirm: true, mode });
        delete b.dataset.confirm;
        b.textContent = label;
        notify(t("\u5DF2\u6E05\u9664 ", "Erased ") + count);
      });
      modes.append(b);
    }
    erase.append(modes);
    root.append(erase);
  } else if (page === "diagnostics")
    void diagnostics(manager.has("memory")).catch((e) => {
      if (e?.name !== "AbortError")
        notify(t("\u672C\u5730\u7D22\u5F15\u4E0D\u53EF\u7528", "Local index unavailable"));
    });
  else if (page === "import") imports();
  else if (page === "memory")
    void notes().catch((e) => {
      if (e?.name !== "AbortError")
        notify(t("\u8BFB\u53D6\u5931\u8D25", "Could not read notes"));
    });
  else {
    title(
      t("\u672C\u5730\u5DE5\u5177\u7BB1", "Local tools"),
      t(
        "\u4ECE\u804A\u5929\u4E2D\u6253\u5F00\u53EF\u5C06\u9009\u4E2D\u5185\u5BB9\u8FFD\u52A0\u5230\u8349\u7A3F\u3002\u6240\u6709\u53D1\u9001\u64CD\u4F5C\u7531\u4F60\u786E\u8BA4\u3002",
        "Open from a chat to append selected text. You decide what to send."
      )
    );
    if (pref.safe)
      root.append(el("p", t("\u5B89\u5168\u6A21\u5F0F\u5DF2\u5F00\u542F", "Safe mode is on"), "warn"));
    const tips = [
      t(
        "\u67E5\u770B\u8F6E\u6B21\u7528\u91CF\u3001\u7F13\u5B58\u8D8B\u52BF\u548C\u5DF2\u4FDD\u5B58\u7684\u6D88\u606F",
        "Review turn usage, cache trends and saved messages"
      ),
      t(
        "\u9009\u53D6 CLI \u5386\u53F2\u6D88\u606F\uFF0C\u8131\u654F\u540E\u751F\u6210\u4EA4\u63A5\u8349\u7A3F",
        "Prepare a redacted draft from selected CLI messages"
      ),
      t(
        "\u6574\u7406\u9700\u6C42\u3001\u51B3\u7B56\u4E0E\u5F85\u529E\u95EE\u9898",
        "Organize requirements, decisions and open issues"
      )
    ];
    features.forEach((id, i) => {
      if (manager.has(id)) {
        const row = el("article");
        row.append(
          button(labels[id] + " \u2192", () => draw(id), "quiet"),
          muted(tips[i])
        );
        root.append(row);
      }
    });
    root.append(
      el("h2", t("\u5728\u804A\u5929\u4E2D\u4F7F\u7528", "In a chat")),
      muted(
        t(
          "\u5728\u8F93\u5165\u6846\u4E0A\u65B9\u9009\u62E9 XTools \u67E5\u770B\u9884\u8B66\u548C Agent\uFF0C\u8F93\u5165 /xtools snippets \u6253\u5F00\u63D0\u793A\u8BCD\u5E93\u3002",
          "Choose XTools above the prompt to see alerts and agents. Use /xtools snippets for the prompt library."
        )
      )
    );
    if (missing.length)
      root.append(
        muted(
          t(
            "\u90E8\u5206\u529F\u80FD\u7F3A\u5C11\u5BBF\u4E3B\u63A5\u53E3\uFF0C\u8BE6\u89C1\u8BBE\u7F6E\u3002",
            "Some host APIs are unavailable. See Settings."
          )
        )
      );
  }
}
draw("home");
var off;
function apply(ui) {
  const changed = ui.language !== host.language;
  host = ui;
  document.documentElement.dataset.theme = ui.theme;
  if (changed && pref.lang === "auto") draw(page);
}
try {
  const ui = window.miniapp?.host?.ui;
  if (ui) off = ui.subscribe(apply);
} catch {
}
function dispose() {
  stopWatch();
  off?.dispose();
  cancel();
  manager.dispose();
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) stopWatch();
});
window.addEventListener("pagehide", dispose, { once: true });
