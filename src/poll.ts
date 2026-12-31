import { rank, metal } from "./rank";
import type { Action } from "./types.ts";
import type { Snapshot } from "./network.ts";
export function poll(
  name: string,
  code: string,
  update: (s: Snapshot) => void,
  status: (v: string) => void,
) {
  let token = code ? localStorage.getItem("chess:" + code) || "" : "";
  let revision: string | undefined;
  let version = -1,
    closed = false,
    busy = false,
    interval = 1000,
    beat = 0,
    timer = 0;
  let pending:
      { action: Action; version: number; revision?: string } | undefined,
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
      const sent = Date.now();
      const res = await fetch("/api/room", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          level: rank().level,
          name,
          code,
          token,
          version,
          revision,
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
      revision = msg.revision;
      version = msg.version;
      if (!previous) localStorage.setItem("chess:" + code, token);
      if (
        msg.state ||
        !previous ||
        String(msg.online) !== String(previous.online) ||
        String(msg.levels) !== String(previous.levels) ||
        String(msg.names) !== String(previous.names)
      ) {
        previous = {
          offset: Math.round(
            ((msg.received ?? msg.now) - sent + msg.now - Date.now()) / 2,
          ),
          state: msg.state || previous?.state,
          code,
          side: msg.side,
          levels: msg.levels,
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
      const state = previous?.state;
      if (state?.auction)
        interval = Math.max(
          100,
          Math.min(450, state.auction.until - msg.now + 20),
        );
      if (state?.duel)
        interval = Math.max(
          100,
          Math.min(350, (state.duel.deadline ?? 0) - msg.now + 20),
        );
      if (state?.phase === "play" && state.since && state.clock) {
        const remaining = state.since + state.clock[state.pos.turn] - msg.now;
        interval = Math.min(interval, Math.max(250, remaining + 25));
      }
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
      pending = { action, version, revision };
      wake();
    },
  };
}
