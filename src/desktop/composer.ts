import { visible } from "./sidebar";
export function composer() {
  const targets = Array.from(
    document.querySelectorAll<HTMLElement>(
      '[data-testid="chat-composer-overlay"] :is(.ProseMirror[contenteditable="true"],textarea:not(:disabled):not([readonly]))',
    ),
  ).filter(visible);
  if (targets.length === 1) return targets[0];
}
export function draft(node: HTMLElement) {
  return node instanceof HTMLTextAreaElement ? node.value : node.innerText;
}
export function insert(text: string) {
  const node = composer();
  if (!node || !text.trim() || text.length > 32000) return false;
  const old = draft(node);
  node.focus();
  if (
    node !== document.activeElement ||
    node !== composer() ||
    draft(node) !== old
  )
    return false;
  if (node instanceof HTMLTextAreaElement)
    node.setSelectionRange(old.length, old.length);
  else {
    const sel = document.getSelection();
    if (!sel) return false;
    const range = document.createRange();
    range.selectNodeContents(node);
    range.collapse(false);
    sel.removeAllRanges();
    sel.addRange(range);
  }
  // Use the editor's native undoable insertion. Never dispatch a key or replace its document.
  if (
    !document.execCommand(
      "insertText",
      false,
      (old || node.querySelector("[contenteditable=false]") ? "\n" : "") + text,
    )
  )
    return false;
  const after = draft(node).replace(/\s/g, "");
  return (
    after.startsWith(old.replace(/\s/g, "")) &&
    after.endsWith(text.replace(/\s/g, ""))
  );
}
export function sessionRows() {
  const rows = new Map<string, HTMLButtonElement>();
  for (const node of document.querySelectorAll<HTMLElement>(
    '[data-testid="sidebar-content"] [data-session-id]',
  )) {
    const id = node.dataset.sessionId,
      b = node.querySelector<HTMLButtonElement>(
        ".sidebar-status-row > button.mavis-sidebar-item",
      );
    if (id && b && visible(b) && !b.disabled) rows.set(id, b);
  }
  return rows;
}
