import { homedir } from "node:os";
import { launch } from "./process";
import { Connection } from "./transport";
import { connect } from "./connect";
import { desktopService } from "./service";
declare const XTOOLS_RENDERER: string;
async function main() {
  if (Number(process.versions.node.split(".")[0]) < 24) throw Error("node");
  console.log(
    "MiniMax Code XTools · 0.3.0\n请保留此启动窗口。Keep this launcher open.",
  );
  const { child, url } = await launch();
  const c = new Connection(url);
  child.once("exit", () => c.close());
  let announced = false;
  try {
    const stop = await connect(
      c,
      XTOOLS_RENDERER,
      desktopService(homedir()),
      (state) => {
        if (state === "connected" && !announced) {
          console.log(
            "聊天页已连接。请在左侧查找 XTools。Chat connected. Look for XTools on the left.",
          );
          announced = true;
        } else if (state === "failed")
          console.warn("页面连接不可用。Page integration unavailable.");
      },
    );
    process.once("SIGINT", () => {
      void stop();
    });
    await c.ended;
  } finally {
    c.close();
  }
}
main().catch((e) => {
  console.error(
    e.message === "running"
      ? "MiniMax Code 正在运行。请先从托盘完全退出，再运行 Launch.cmd。\nQuit MiniMax Code from the system tray, then retry Launch.cmd."
      : e.message === "node"
        ? "需要 Node.js 24 或更高版本。Node.js 24+ required."
        : "未能连接。请检查 Windows 默认安装路径和版本。如客户端已打开，请完全退出以关闭临时调试端口。\nConnection unavailable. Check the default Windows installation and quit the client to close its temporary debugging port.",
  );
  process.exitCode = 1;
});
