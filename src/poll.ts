import type { Action } from "./types.ts";
import type { Snapshot } from "./network.ts";
export function poll(
  name: string,
  code: string,
  update: (s: Snapshot) => void,
  status: (v: string) => void,
) {
  let token = code ? localStorage.getItem("chess:" + code) || "" : "";
  let version = -1,
    closed = false,
    busy = false,
    interval = 1000,
    beat = 0,
    timer = 0;
  let pending: { action: Action; version: number } | undefined,
    previous: Snapshot | undefined;
  const controller = new AbortController();
  function close() {
    closed = true;
    controller.abort();
    clearTimeout(timer);
    window.removeEventListener("online", wake);
  }
  function wake() {
    clearTimeout(timer);
    void sync();
  }
  async function sync() {
    if (closed || busy) return;
    busy = true;
    const command = pending;
    const heartbeat = Date.now() - beat >= 8000;
    try {
      const res = await fetch("/api/room", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          code,
          token,
          version,
          beat: heartbeat,
          ...command,
        }),
        signal: AbortSignal.any([
          controller.signal,
          AbortSignal.timeout(10000),
        ]),
      });
      if (!res.ok) throw Error();
      const msg = await res.json();
      if (closed) return;
      if (msg.fatal) {
        status(msg.error);
        close();
        return;
      }
      if (!msg.code || msg.version < version) throw Error();
      if (command) pending = undefined;
      if (heartbeat) beat = Date.now();
      code = msg.code;
      token = msg.token;
      version = msg.version;
      if (!previous) localStorage.setItem("chess:" + code, token);
      if (
        msg.state ||
        !previous ||
        String(msg.online) !== String(previous.online) ||
        String(msg.names) !== String(previous.names)
      ) {
        previous = {
          state: msg.state || previous?.state,
          code,
          side: msg.side,
          names: msg.names,
          online: msg.online,
        };
        update(previous);
      }
      status(msg.error || "");
      interval = msg.error
        ? 2300
        : document.hidden
          ? 5000
          : previous?.state.phase === "over"
            ? 10000
            : 1250;
    } catch {
      if (!closed) {
        status("Восстанавливаем связь…");
        interval = Math.min(interval * 1.5, 6000);
      }
    } finally {
      busy = false;
      if (!closed)
        timer = window.setTimeout(sync, pending && !command ? 0 : interval);
    }
  }
  window.addEventListener("online", wake);
  status("Подключаемся…");
  wake();
  return {
    close,
    send(action: Action) {
      if (closed || pending) {
        status(
          closed ? "Войдите в комнату заново" : "Дождитесь ответа сервера",
        );
        return;
      }
      pending = { action, version };
      wake();
    },
  };
}
