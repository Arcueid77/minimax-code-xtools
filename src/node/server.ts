import { createServer, type IncomingMessage } from "node:http";
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { Catalog } from "./catalog";
import { record, parse, type Source } from "./formats";
import {
  sessions,
  history,
  messages,
  diagnosticExport,
  summary,
  type SessionApi,
} from "./history";
import { Memory } from "./memory";
import { handoff } from "./handoff";
import { redact } from "../core/privacy";
export type Host = {
  listen: { host: string; port: number };
  dataDir: string;
  pluginRoot: string;
  session: SessionApi;
  signal: AbortSignal;
};
async function body(req: IncomingMessage) {
  let total = 0;
  const list: Buffer[] = [];
  for await (const data of req) {
    total += data.length;
    if (total > 250000) throw Error("limit");
    list.push(data);
  }
  return parse(Buffer.concat(list).toString("utf8"));
}
export function router(host: Host, home: string) {
  const catalog = new Catalog(home),
    notes = new Memory(host.dataDir);
  async function route(op: string, arg: unknown, signal?: AbortSignal) {
    const o = record(arg);
    const str = (v: unknown) =>
      typeof v === "string" && v.length <= 512 ? v : "";
    const q = str(o.q),
      project = str(o.project),
      offset =
        Number.isSafeInteger(o.offset) && Number(o.offset) >= 0
          ? Number(o.offset)
          : 0;
    const filter = {
      q,
      project,
      model: str(o.model),
      offset,
      since: typeof o.since === "number" ? o.since : 0,
      requests: o.requests === true,
      anomalies: o.anomalies === true,
    };
    const id = str(o.id),
      api = host.session;
    switch (op) {
      case "catalog":
        return catalog.list(
          str(o.source) as Source,
          q,
          project,
          offset,
          o.refresh === true,
        );
      case "preview":
        return catalog.preview(id, offset, q, signal);
      case "handoff": {
        if (!Array.isArray(o.ids)) throw Error("invalid");
        const book = catalog.selection(id, str(o.revision));
        return handoff(book, o.ids, host.dataDir, str(o.lang));
      }
      case "forget":
        catalog.dispose();
        return true;
      case "sessions":
        return sessions(api, filter);
      case "last": {
        const session = await api.get(id);
        if (session.sessionId !== id) throw Error("id");
        return {
          info: summary(session),
          answer: redact(session.lastAssistantText ?? "").text.slice(0, 32000),
        };
      }
      case "history":
        return history(home, api, id, filter);
      case "diagnostic": {
        const report = diagnosticExport(await history(home, api, id, filter));
        const { writeFile } = await import("node:fs/promises");
        const { randomUUID } = await import("node:crypto");
        const file = join(host.dataDir, "diagnostic-" + randomUUID() + ".json");
        await writeFile(file, report, { flag: "wx", mode: 0o600 });
        return file;
      }
      case "messages":
        return messages(home, api, id, filter, str(o.turn));
      case "notes":
        return notes.list(q, project, str(o.kind), offset);
      case "save":
        return notes.change(o.note);
      case "remove":
        return notes.change(o.note, true);
      default:
        throw Error("route");
    }
  }
  return { route, dispose: () => catalog.dispose() };
}
export async function start(context: Host) {
  if (context.listen.host !== "127.0.0.1" || !context.listen.port)
    throw Error("Loopback required");
  const handlers = router(context, homedir());
  const assets = new Map([
    ["/xtools", ["index.html", "text/html"]],
    ["/client.js", ["client.js", "text/javascript"]],
    ["/style.css", ["style.css", "text/css"]],
  ]);
  // The Mini App host installs an authentication guard on node:http before loading this module.
  const server = createServer(async (req, res) => {
    const controller = new AbortController();
    res.once("close", () => {
      if (!res.writableFinished) controller.abort();
    });
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'",
    );
    try {
      const url = req.url?.split("?")[0] ?? "";
      const item = assets.get(url);
      if (req.method === "GET" && item) {
        const data = await readFile(
          join(context.pluginRoot, "miniapp/client", item[0]),
        );
        res
          .writeHead(200, { "Content-Type": item[1] + "; charset=utf-8" })
          .end(data);
        return;
      }
      if (
        req.method !== "POST" ||
        !/^\/api\/[a-z]+$/.test(url) ||
        req.headers["content-type"] !== "application/json" ||
        req.headers["x-xtools"] !== "1"
      ) {
        res.writeHead(404).end();
        return;
      }
      const result = await handlers.route(
        url.slice(5),
        await body(req),
        controller.signal,
      );
      res
        .writeHead(200, { "Content-Type": "application/json; charset=utf-8" })
        .end(JSON.stringify(result));
    } catch (err) {
      const code = record(err).code;
      const problem =
        typeof code === "string" &&
        [
          "PERMISSION_DENIED",
          "APPROVAL_REQUIRED",
          "NOT_PERMITTED",
          "SESSION_NOT_FOUND",
        ].includes(code)
          ? code
          : "unavailable";
      res
        .writeHead(400, { "Content-Type": "application/json" })
        .end(JSON.stringify({ problem }));
    }
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(context.listen.port, context.listen.host, resolve);
  });
  let stopping: Promise<void> | undefined;
  function dispose() {
    if (!stopping)
      stopping = new Promise<void>((resolve) => {
        context.signal.removeEventListener("abort", onAbort);
        handlers.dispose();
        server.close(() => resolve());
        server.closeAllConnections();
      });
    return stopping;
  }
  function onAbort() {
    void dispose();
  }
  context.signal.addEventListener("abort", onAbort, { once: true });
  if (context.signal.aborted) await dispose();
  return { dispose };
}
