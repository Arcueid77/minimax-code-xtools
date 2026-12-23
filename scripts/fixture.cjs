// Synthetic, hidden Electron page. No Desktop binary or profile is used.
const { app, BrowserWindow, protocol } = require("electron");
app.setPath("userData", process.env.XTOOLS_FIXTURE);
protocol.registerSchemesAsPrivileged([
  { scheme: "app", privileges: { standard: true, secure: true } },
]);
app.whenReady().then(async () => {
  protocol.handle(
    "app",
    () =>
      new Response(
        `<!doctype html><html lang="zh" class="dark"><style>aside {width:184px} body{font:14px sans-serif} [data-testid="sidebar-content"]{display:contents}</style><body><aside><div data-testid="sidebar-content"><div class="mavis-sidebar-item group/nav"><button aria-label="插件">插件</button></div><div data-session-id="first"><div class="sidebar-status-row"><button class="mavis-sidebar-item">Sample</button></div></div></div></aside><div data-testid="chat-composer-overlay" data-chat-panel-session-id="first"><div contenteditable="true" class="ProseMirror"><span contenteditable="false">@file</span> old draft</div></div></body></html>`,
        { headers: { "Content-Type": "text/html;charset=utf-8" } },
      ),
  );
  const win = new BrowserWindow({
    width: 980,
    height: 810,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });
  await win.loadURL("app://./archon");
});
setTimeout(() => app.quit(), 50000).unref();
