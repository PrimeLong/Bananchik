import { color, seats, toss } from "./src/lottery.ts";
import { createServer } from "node:http";
import { readFile } from "node:fs";
import { resolve, extname, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes, randomInt } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { WebSocketServer, WebSocket } from "ws";
import { create, act, expire } from "./src/match.ts";
import type { Match, Side, Action } from "./src/types.ts";

type Seat = { level?: number; name: string; token: string };
type Room = { version: number; code: string; seats: Seat[]; state: Match };
type Live = { room: Room; sockets: (WebSocket | null)[] };
const root = fileURLToPath(new URL("./dist/", import.meta.url));
const mime: Record<string, string> = {
  ".html": "text/html",
  ".css": "text/css",
  ".js": "text/javascript",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".jpg": "image/jpeg",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
  ".ico": "image/x-icon",
};

import { parseAction, publicState } from "./src/validate.ts";
export function start(
  port = Number(process.env.PORT || 3000),
  file = process.env.DB_PATH || "chess.sqlite",
) {
  const db = new DatabaseSync(file);
  db.exec(
    "CREATE TABLE IF NOT EXISTS rooms(code TEXT PRIMARY KEY, data TEXT NOT NULL)",
  );
  const query = db.prepare("SELECT data FROM rooms WHERE code=?");
  const save = db.prepare("INSERT OR REPLACE INTO rooms VALUES(?,?)");
  const active = new Map<string, Live>();
  const http = createServer((req, res) => {
    const path = req.url?.split("?")[0] || "/";
    const target = resolve(root, "." + (path === "/" ? "/index.html" : path));
    const type = mime[extname(target)];
    if (!target.startsWith(resolve(root) + sep) || !type) {
      res.writeHead(404).end();
      return;
    }
    readFile(target, (err, buf) => {
      if (err) res.writeHead(404).end();
      else {
        if (type === "audio/mpeg") {
          res.setHeader("Accept-Ranges", "bytes");
          const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? "");
          if (range) {
            const start = Number(range[1]);
            const end = Math.min(
              buf.length - 1,
              range[2] ? Number(range[2]) : buf.length - 1,
            );
            if (start > end) {
              res
                .writeHead(416, { "Content-Range": "bytes */" + buf.length })
                .end();
              return;
            }
            res
              .writeHead(206, {
                "Content-Type": type,
                "Content-Range":
                  "bytes " + start + "-" + end + "/" + buf.length,
                "Content-Length": end - start + 1,
                "X-Content-Type-Options": "nosniff",
              })
              .end(buf.subarray(start, end + 1));
            return;
          }
        }
        res
          .writeHead(200, {
            "Content-Type": type,
            "X-Content-Type-Options": "nosniff",
          })
          .end(buf);
      }
    });
  });
  const wss = new WebSocketServer({
    server: http,
    path: "/ws",
    maxPayload: 2048,
  });
  function broadcast({ room, sockets }: Live) {
    const names = [room.seats[0].name, room.seats[1]?.name || ""];
    const online = sockets.map((s) => s?.readyState === WebSocket.OPEN);
    sockets.forEach((s, side) => {
      if (!s || !online[side]) return;
      if (s.bufferedAmount > 2000000) {
        s.terminate();
        return;
      }
      s.send(
        JSON.stringify({
          side: color(room.state, side),
          levels: seats(room.state, [
            room.seats[0].level || 1,
            room.seats[1]?.level || 1,
          ]),
          names: seats(room.state, names),
          online: seats(room.state, online),
          code: room.code,
          version: room.version,
          now: Date.now(),
          state: publicState(room.state, color(room.state, side)),
          token: room.seats[side].token,
        }),
      );
    });
  }
  function enter(code: string, token: string, name: string) {
    if (code && !/^[A-Z0-9]{6}$/.test(code)) return;
    let live = active.get(code);
    if (!live) {
      let room: Room;
      if (!code) {
        const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        do {
          code = Array.from(
            { length: 6 },
            () => alphabet[randomInt(alphabet.length)],
          ).join("");
        } while (query.get(code));
        room = { version: 0, code, seats: [], state: toss(create()) };
      } else {
        const row = query.get(code);
        if (!row) return;
        room = JSON.parse(String(row.data));
        room.version ??= 0;
      }
      live = { room, sockets: [null, null] };
    }
    const room = live.room;
    let side = room.seats.findIndex((seat) => seat.token === token);
    if (side === -1) {
      if (token || room.seats.length === 2) return;
      side = room.seats.length;
      const seat = {
        name: name.trim().slice(0, 24) || "Игрок " + (side + 1),
        token: randomBytes(24).toString("hex"),
      };
      const updated = { ...room, seats: [...room.seats, seat] };
      save.run(code, JSON.stringify(updated));
      live.room = updated;
    }
    active.set(code, live);
    return { live, side: side as Side };
  }
  const pending = new Set<WebSocket>();
  function expireRoom(live: Live) {
    const state = expire(live.room.state);
    if (state === live.room.state) return false;
    const room = { ...live.room, state, version: live.room.version + 1 };
    save.run(room.code, JSON.stringify(room));
    live.room = room;
    return true;
  }
  const clocks = setInterval(() => {
    for (const live of active.values()) {
      try {
        if (expireRoom(live)) broadcast(live);
      } catch (err) {
        console.error("Clock persistence failed", err);
      }
    }
  }, 200).unref();
  const heartbeat = setInterval(() => {
    for (const s of wss.clients) {
      if (pending.has(s)) {
        s.terminate();
        continue;
      }
      pending.add(s);
      s.ping();
      s.send("pulse");
    }
  }, 10000);
  heartbeat.unref();
  let stopping = false;
  wss.on("connection", (ws) => {
    let session: ReturnType<typeof enter>;
    let count = 0,
      windowStart = Date.now();
    const handshake = setTimeout(() => ws.terminate(), 10000);
    ws.on("error", () => ws.terminate());
    ws.on("pong", () => pending.delete(ws));
    ws.on("close", () => {
      clearTimeout(handshake);
      pending.delete(ws);
      if (!session || stopping) return;
      const { live, side } = session;
      if (live.sockets[side] !== ws) return;
      live.sockets[side] = null;
      if (live.sockets.every((s) => !s)) active.delete(live.room.code);
      else broadcast(live);
    });
    ws.on("message", (raw) => {
      if (stopping) return;
      if (Date.now() - windowStart >= 1000) {
        count = 0;
        windowStart = Date.now();
      }
      if (++count > 30) {
        ws.close(1008);
        return;
      }
      try {
        const msg = JSON.parse(raw.toString());
        if (!session) {
          if (
            typeof msg.name === "string" &&
            typeof msg.code === "string" &&
            typeof msg.token === "string"
          )
            session = enter(msg.code, msg.token, msg.name);
          if (!session) {
            ws.send(
              JSON.stringify({
                error: "Комната не найдена или уже занята",
                fatal: true,
              }),
            );
            ws.close(4000);
            return;
          }
          clearTimeout(handshake);
          const { live, side } = session;
          if (
            Number.isSafeInteger(msg.level) &&
            msg.level > 0 &&
            msg.level <= 99999
          )
            live.room.seats[side].level = msg.level;
          live.sockets[side]?.close(4001);
          live.sockets[side] = ws;
          expireRoom(live);
          broadcast(live);
          return;
        }
        const { live, side } = session;
        if (live.sockets[side] !== ws) return;
        if (
          Number.isSafeInteger(msg.level) &&
          msg.level > 0 &&
          msg.level <= 99999
        )
          live.room.seats[side].level = msg.level;
        if (expireRoom(live)) {
          broadcast(live);
          return;
        }
        if (msg.version !== live.room.version) {
          ws.send(
            JSON.stringify({ error: "Позиция изменилась. Повторите действие" }),
          );
          return;
        }
        const room = {
          ...live.room,
          version: live.room.version + 1,
          state: act(
            live.room.state,
            color(live.room.state, side),
            parseAction(msg.action),
          ),
        };
        save.run(room.code, JSON.stringify(room));
        live.room = room;
        broadcast(live);
      } catch {
        ws.send(JSON.stringify({ error: "Действие недоступно" }));
      }
    });
  });
  http.listen(port);
  const address = http.address();
  if (!address || typeof address === "string")
    throw Error("Не удалось начать прослушивание порта");
  return {
    port: address.port,
    stop: async () => {
      stopping = true;
      clearInterval(heartbeat);
      clearInterval(clocks);
      for (const s of wss.clients) s.terminate();
      wss.close();
      db.close();
      await new Promise<void>((done) => http.close(() => done()));
    },
  };
}
if (resolve(process.argv[1] || "") === fileURLToPath(import.meta.url)) {
  const server = start();
  console.log("CHESS II http://localhost:" + server.port);
}
