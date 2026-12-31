import { poll } from "./poll.ts";
import type { Match, Side, Action } from "./types.ts";

export type Snapshot = {
  thinking?: boolean;
  offset?: number;
  state: Match;
  side: Side;
  levels?: number[];
  names: string[];
  online: boolean[];
  code: string;
};

export function connect(
  name: string,
  code: string,
  update: (data: Snapshot) => void,
  status: (message: string) => void,
) {
  code = code.trim().toUpperCase();
  if (location.hostname?.endsWith(".vercel.app"))
    return poll(name, code, update, status);
  let version = 0;
  let token = "";
  try {
    if (code) token = localStorage.getItem("chess:" + code) || "";
  } catch {}
  let socket: WebSocket | undefined,
    closed = false,
    ready = false,
    delay = 500;
  let retry: number, timeout: number, notice: number;
  function open() {
    if (closed) return;
    const s = new WebSocket(
      (location.protocol === "https:" ? "wss://" : "ws://") +
        location.host +
        "/ws",
    );
    socket = s;
    function reset() {
      window.clearTimeout(timeout);
      timeout = window.setTimeout(() => {
        if (s !== socket || closed) return;
        s.close();
        disconnected();
      }, 25000);
    }
    function disconnected() {
      if (socket !== s || closed) return;
      socket = undefined;
      ready = false;
      window.clearTimeout(timeout);
      window.clearTimeout(notice);
      status("Восстанавливаем связь…");
      retry = window.setTimeout(open, delay);
      delay = Math.min(6000, delay * 2);
    }
    reset();
    let sent = 0,
      offset: number | undefined;
    s.onopen = () => {
      sent = Date.now();
      if (s === socket && !closed)
        s.send(
          JSON.stringify({
            name,
            code,
            token,
            level:
              1 +
              Math.floor(Number(globalThis.localStorage?.chessXP || 0) / 100),
          }),
        );
    };
    s.onmessage = (event) => {
      if (s !== socket || closed) return;
      reset();
      if (event.data === "pulse") return;
      const msg = JSON.parse(event.data);
      window.clearTimeout(notice);
      if (msg.error) {
        status(msg.error);
        if (msg.fatal) close();
        else notice = window.setTimeout(() => status(""), 2200);
        return;
      }
      code = msg.code;
      token = msg.token;
      version = msg.version;
      try {
        localStorage.setItem("chess:" + code, token);
      } catch {}
      ready = true;
      delay = 500;
      status("");
      const { state, side, names, online } = msg;
      offset ??= msg.now - Math.round((sent + Date.now()) / 2);
      update({ state, side, levels: msg.levels, names, online, code, offset });
    };
    s.onclose = (event) => {
      if (socket !== s || closed) return;
      if (event.code === 4001) {
        status("Матч открыт в другой вкладке");
        close();
      } else disconnected();
    };
  }
  function close() {
    closed = true;
    ready = false;
    window.clearTimeout(retry);
    window.clearTimeout(timeout);
    window.clearTimeout(notice);
    socket?.close();
  }
  status("Подключаемся…");
  open();
  return {
    close,
    send(action: Action) {
      if (ready && socket?.readyState === WebSocket.OPEN)
        socket.send(
          JSON.stringify({
            version,
            action,
            level:
              1 +
              Math.floor(Number(globalThis.localStorage?.chessXP || 0) / 100),
          }),
        );
    },
  };
}
