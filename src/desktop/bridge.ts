declare global {
  interface Window {
    __xtoolsLocalRequest: (payload: string) => void;
    __xtoolsLocalReply?: (
      id: number,
      reply: { value?: unknown; failed?: boolean },
    ) => void;
    __xtoolsDispose?: () => void;
  }
}
export function bridge() {
  let seq = 0;
  const pending = new Map<
    number,
    (reply?: { value?: unknown; failed?: boolean }) => void
  >();
  window.__xtoolsLocalReply = (id, reply) => pending.get(id)?.(reply);
  return {
    request(op: string, arg: unknown, signal: AbortSignal) {
      return new Promise<unknown>((resolve, reject) => {
        signal.throwIfAborted();
        const id = ++seq;
        const payload = JSON.stringify({ op, arg, id });
        if (payload.length > 250000) throw Error("limit");
        const abort = () => finish();
        const timeout = setTimeout(abort, 60000);
        const finish = (reply?: { value?: unknown; failed?: boolean }) => {
          clearTimeout(timeout);
          pending.delete(id);
          signal.removeEventListener("abort", abort);
          if (signal.aborted) reject(signal.reason);
          else if (!reply || reply.failed) reject(Error("unavailable"));
          else resolve(reply.value);
        };
        pending.set(id, finish);
        signal.addEventListener("abort", abort, { once: true });
        try {
          window.__xtoolsLocalRequest(payload);
        } catch {
          finish();
        }
      });
    },
    dispose() {
      for (const f of pending.values()) f();
      delete window.__xtoolsLocalReply;
    },
  };
}
