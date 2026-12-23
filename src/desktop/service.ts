import { mkdir, readFile, writeFile, rename, unlink } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { checked } from "../node/files";
import { Catalog } from "../node/catalog";
import { Memory } from "../node/memory";
import { record, type Source } from "../node/formats";
import { handoff } from "../node/handoff";
import { preferences } from "./preferences";
import { enabled, type Feature } from "../core/features";
import { projectSessions, trends, report, messages, markdown } from "./history";
import { activity } from "./activity";

const operations: Record<string, Feature> = {
  agents: "agents",
  pulse: "alerts",
  projects: "diagnostics",
  trends: "diagnostics",
  messages: "diagnostics",
  report: "diagnostics",
  markdown: "diagnostics",
  catalog: "import",
  preview: "import",
  handoff: "import",
  notes: "memory",
  save: "memory",
  remove: "memory",
};
export function desktopService(home: string) {
  const root = join(home, ".minimax-code-xtools", "desktop");
  const path = join(root, "preferences.json");
  const memory = new Memory(root);
  let tail = Promise.resolve();
  async function directory() {
    for (const dir of [join(home, ".minimax-code-xtools"), root]) {
      try {
        await mkdir(dir, { mode: 0o700 });
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
      }
      await checked(home, dir, true);
    }
  }
  async function read() {
    try {
      const stats = await checked(home, path);
      if (stats.size > 200000) throw Error("limit");
      return preferences(JSON.parse(await readFile(path, "utf8")));
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") return preferences();
      throw e;
    }
  }
  function change(value: unknown) {
    const result = tail.then(async () => {
      const current = await read();
      const next = preferences(value);
      if (current.version !== next.version) throw Error("concurrent edit");
      next.version = randomUUID();
      await directory();
      const tmp = join(root, next.version + ".tmp");
      await writeFile(tmp, JSON.stringify(next), { mode: 0o600, flag: "wx" });
      try {
        await rename(tmp, path);
      } finally {
        await unlink(tmp).catch(() => {});
      }
      return next;
    });
    tail = result.then(
      () => {},
      () => {},
    );
    return result;
  }
  return () => {
    const catalog = new Catalog(home);
    return {
      async route(
        op: string,
        arg: unknown,
        signal: AbortSignal,
      ): Promise<unknown> {
        signal.throwIfAborted();
        if (op === "forget") {
          catalog.dispose();
          return true;
        }
        if (op === "preferences") return read();
        if (op === "configure") {
          const saved = await change(arg);
          if (!enabled(saved.features, "import")) catalog.dispose();
          return saved;
        }
        const config = (await read()).features;
        if (!Object.hasOwn(operations, op) || !enabled(config, operations[op]))
          throw Error("disabled");
        const a = record(arg);
        const str = (v: unknown) =>
          typeof v === "string" && v.length <= 512 ? v : "";
        const offset =
          Number.isSafeInteger(a.offset) && Number(a.offset) >= 0
            ? Number(a.offset)
            : 0;
        const id = str(a.id),
          q = str(a.q),
          project = str(a.project);
        signal.throwIfAborted();
        switch (op) {
          case "agents":
            return activity(home, a, config);
          case "pulse":
            return activity(home, a, config, true);
          case "projects":
            return projectSessions(home, a);
          case "trends":
            return trends(home, a, config);
          case "messages":
            return messages(home, a);
          case "report":
            return report(await trends(home, a, config));
          case "markdown":
            await directory();
            return markdown(root, a.entries);
          case "catalog":
            return catalog.list(
              str(a.source) as Source,
              q,
              project,
              offset,
              a.refresh === true,
            );
          case "preview":
            return catalog.preview(id, offset, q, signal);
          case "handoff": {
            if (!Array.isArray(a.ids)) throw Error("ids");
            const selected = catalog.selection(id, str(a.revision));
            await directory();
            return handoff(selected, a.ids, root, str(a.lang));
          }
          case "notes":
            return memory.list(q, project, str(a.kind), offset);
          case "save":
          case "remove":
            await directory();
            return memory.change(a.note, op === "remove");
          default:
            throw Error("unknown");
        }
      },
      dispose() {
        catalog.dispose();
      },
    };
  };
}
