// The only endpoint we accept is the ephemeral browser address printed by our child.
export function endpoint(stderr: string) {
  const m =
    /(?:^|\n)DevTools listening on (ws:\/\/127\.0\.0\.1:(\d{1,5})\/devtools\/browser\/[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12})\r?\n/i.exec(
      stderr,
    );
  if (m && +m[2] >= 1024 && +m[2] < 65536) return m[1];
}
export function isChat(url: string) {
  return /^app:\/\/\.\/archon\/?(?:[?#][^\r\n]*)?$/.test(url);
}
export function owned(list: string, port: string, pid: number) {
  const rows = list
    .split(/\r?\n/)
    .map((s) => s.trim().split(/\s+/))
    .filter(
      (a) =>
        a[0] === "TCP" && a[1]?.endsWith(":" + port) && a[3] === "LISTENING",
    );
  return (
    rows.length === 1 &&
    rows[0][1] === "127.0.0.1:" + port &&
    rows[0][4] === String(pid)
  );
}
type Packet = {
  id?: number;
  method: string;
  sessionId?: string;
  params: any;
  result?: any;
  error?: unknown;
};
export class Connection {
  private seq = 0;
  private pending = new Map<number, (v?: Packet) => void>();
  private socket: WebSocket;
  readonly opened: Promise<void>;
  readonly ended: Promise<void>;
  event: (p: Packet) => void = () => {};
  constructor(url: string) {
    this.socket = new WebSocket(url);
    this.opened = new Promise((ok, no) => {
      this.socket.onopen = () => ok();
      this.socket.onerror = () => no(Error("connection"));
    });
    this.ended = new Promise((resolve) => {
      this.socket.onclose = () => {
        for (const finish of this.pending.values()) finish();
        this.event = () => {};
        resolve();
      };
    });
    this.socket.onmessage = ({ data }) => {
      if (typeof data !== "string" || data.length > 8000000) return;
      try {
        const p = JSON.parse(data) as Packet;
        if (p.id) this.pending.get(p.id)?.(p);
        else this.event(p);
      } catch {
        /* Ignore malformed events. Never print host payloads. */
      }
    };
  }
  async send(method: string, params: object = {}, sessionId?: string) {
    await this.opened;
    if (this.socket.readyState !== WebSocket.OPEN || this.pending.size >= 128)
      throw Error("closed");
    const id = ++this.seq;
    return new Promise<any>((resolve, reject) => {
      const timer = setTimeout(() => this.pending.get(id)?.(), 10000);
      this.pending.set(id, (p) => {
        this.pending.delete(id);
        clearTimeout(timer);
        if (p && !p.error) resolve(p.result);
        else reject(Error(method));
      });
      this.socket.send(JSON.stringify({ id, method, params, sessionId }));
    });
  }
  close() {
    this.socket.close();
  }
}
