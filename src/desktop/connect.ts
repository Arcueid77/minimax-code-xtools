import { Connection, isChat } from "./transport";
type Service = {
  route(op: string, args: unknown, signal: AbortSignal): Promise<unknown>;
  dispose(): void;
};
type View = {
  session: string;
  context?: number;
  document?: string;
  generation: number;
  work?: AbortController;
  service?: Service;
};
const binding = "__xtoolsLocalRequest";
export async function connect(
  c: Connection,
  script: string,
  make: () => Service,
  report: (state: "connected" | "failed") => void,
) {
  const views = new Map<string, View>();
  function clear(v: View) {
    v.generation++;
    v.context = undefined;
    v.document = undefined;
    v.work?.abort();
    v.service?.dispose();
    v.service = undefined;
  }
  async function load(v: View, frame?: any) {
    const send = (method: string, params?: object) =>
      c.send(method, params, v.session);
    const generation = v.generation;
    const f = frame ?? (await send("Page.getFrameTree")).frameTree.frame;
    if (generation !== v.generation) return;
    if (!isChat(f.url)) {
      clear(v);
      return;
    }
    if (v.document === f.loaderId && v.document) return;
    clear(v);
    v.document = f.loaderId;
    const stamp = v.generation;
    const { executionContextId: contextId } = await send(
      "Page.createIsolatedWorld",
      { frameId: f.id, worldName: "MiniMax Code XTools" },
    );
    if (v.generation !== stamp) return;
    await send("Runtime.addBinding", {
      name: binding,
      executionContextId: contextId,
    });
    if (v.generation !== stamp) return;
    v.context = contextId;
    const r = await send("Runtime.evaluate", {
      contextId,
      expression: script,
      returnByValue: true,
    });
    if (v.generation === stamp) {
      if (r.exceptionDetails) throw Error("view");
      report("connected");
    }
  }
  async function serve(v: View, params: any) {
    if (
      !v.context ||
      params.executionContextId !== v.context ||
      params.name !== binding ||
      typeof params.payload !== "string" ||
      params.payload.length > 250000
    )
      return;
    const ctx = v.context;
    const { id, op, arg } = JSON.parse(params.payload);
    if (
      !Number.isSafeInteger(id) ||
      id < 1 ||
      typeof op !== "string" ||
      !/^[a-z]{1,24}$/.test(op)
    )
      return;
    v.work?.abort();
    const job = (v.work = new AbortController());
    let response: string;
    try {
      v.service ??= make();
      const value = await v.service.route(op, arg, job.signal);
      const json = JSON.stringify({ value });
      if (json.length > 3000000) throw Error("limit");
      response = json;
    } catch {
      response = '{"failed":true}';
    }
    if (!job.signal.aborted && v.context === ctx)
      await c.send(
        "Runtime.evaluate",
        {
          contextId: ctx,
          expression:
            "globalThis.__xtoolsLocalReply?.(" + id + "," + response + ")",
        },
        v.session,
      );
  }
  async function handle({
    method,
    params,
    sessionId,
  }: Parameters<Connection["event"]>[0]) {
    if (
      method === "Target.targetCreated" ||
      method === "Target.targetInfoChanged"
    ) {
      const t = params.targetInfo;
      if (t.type !== "page" || views.has(t.targetId) || !isChat(t.url)) return;
      const v: View = { session: "", generation: 0 };
      views.set(t.targetId, v);
      try {
        v.session = (
          await c.send("Target.attachToTarget", {
            targetId: t.targetId,
            flatten: true,
          })
        ).sessionId;
        await c.send("Page.enable", {}, v.session);
        await load(v);
      } catch {
        clear(v);
        views.delete(t.targetId);
        if (v.session)
          await c.send("Target.detachFromTarget", { sessionId: v.session });
        throw Error("attach");
      }
      return;
    }
    for (const [key, v] of views) {
      if (
        (method === "Target.detachedFromTarget" &&
          params.sessionId === v.session) ||
        (method === "Target.targetDestroyed" && params.targetId === key)
      ) {
        clear(v);
        views.delete(key);
        return;
      }
      if (sessionId !== v.session || !v.session) continue;
      if (method === "Page.frameNavigated" && !params.frame.parentId)
        await load(v, params.frame);
      if (
        method === "Page.navigatedWithinDocument" &&
        (!v.context || !isChat(params.url))
      )
        await load(v);
      if (method === "Runtime.bindingCalled") await serve(v, params);
    }
  }
  c.event = (p) => {
    void handle(p).catch(() => report("failed"));
  };
  c.ended.then(() => {
    for (const v of views.values()) clear(v);
    views.clear();
  });
  await c.send("Target.setDiscoverTargets", {
    discover: true,
    filter: [{ type: "page" }],
  });
  return async () => {
    await Promise.allSettled(
      [...views.values()]
        .filter((v) => v.context)
        .map((v) =>
          c.send(
            "Runtime.evaluate",
            {
              contextId: v.context,
              expression: "globalThis.__xtoolsDispose?.()",
            },
            v.session,
          ),
        ),
    );
    c.close();
  };
}
