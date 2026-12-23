import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { Window } from "happy-dom";
import vm from "node:vm";
test("native navigation slot, collapsed rail, safe composer selection and disposal", async () => {
  const { outputFiles } = await build({
    entryPoints: ["src/desktop/sidebar.ts", "src/desktop/composer.ts"],
    write: false,
    bundle: true,
    outdir: "out",
    globalName: "xt",
  });
  const w = new Window({ url: "https://fixture.invalid" });
  try {
    const ctx = w as any;
    ctx.HTMLElement.prototype.getBoundingClientRect = () => ({
      width: 100,
      height: 32,
      left: 0,
      right: 100,
    });
    const d = w.document;
    d.body.innerHTML =
      '<div data-testid="sidebar-content"><div class="mavis-sidebar-item group/nav"><button aria-label="插件"></button></div></div><textarea></textarea>';
    const read = (file: string) =>
      vm.runInContext(
        outputFiles.find((f) => f.path.endsWith(file + ".js"))!.text + ";xt",
        w as any,
      );
    const side = read("sidebar"),
      compose = read("composer");
    const scope = d.body.firstElementChild!,
      panel = d.createElement("div");
    panel.hidden = true;
    const mounted = side.mount(
      panel,
      () => {},
      () => {},
      () => {},
    );
    assert.equal(scope.lastElementChild?.textContent, "XTools");
    assert.equal(compose.composer(), undefined);
    scope.innerHTML = '<button data-testid="rail-nav-plugins"></button>';
    const wait = () => new Promise((r) => setTimeout(r, 65));
    await wait();
    assert.equal(scope.querySelectorAll("[data-xtools-entry=rail]").length, 1);
    scope.innerHTML =
      '<div class="flex flex-col"><button type="button" class="mavis-sidebar-item">Plugins</button></div><div data-testid="sidebar-session-list"></div>';
    await wait();
    assert.equal(
      scope.firstElementChild?.lastElementChild?.textContent,
      "XTools",
    );
    const overlay = d.createElement("div");
    overlay.dataset.testid = "chat-composer-overlay";
    overlay.innerHTML = "<textarea>original</textarea>";
    d.body.append(overlay);
    assert.equal(compose.draft(compose.composer()), "original");
    overlay.append(d.createElement("textarea"));
    assert.equal(compose.insert("abc"), false);
    scope.innerHTML =
      "<div data-session-id='id'><div class='sidebar-status-row'><button class='mavis-sidebar-item'>item</button><button>delete</button></div></div>";
    await wait();
    assert.equal(side.place(), undefined);
    assert.equal(compose.sessionRows().get("id").textContent, "item");
    mounted.dispose();
    assert.equal(panel.isConnected, false);
    assert.equal(d.querySelector("[data-xtools-entry]"), null);
  } finally {
    await w.happyDOM.close();
  }
});
