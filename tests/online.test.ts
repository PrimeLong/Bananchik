import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { WebSocket } from "ws";
import { start } from "../server.ts";
import type { Snapshot } from "../src/network.ts";

test(
  "two seats, authoritative moves, reconnect and restart",
  { timeout: 10000 },
  async (t) => {
    const dir = mkdtempSync(join(tmpdir(), "chess-"));
    const db = join(dir, "test.sqlite");
    let server = start(0, db);
    t.after(async () => {
      await server.stop();
      rmSync(dir, { recursive: true, force: true });
    });
    let version = 0;
    async function joinRoom(code = "", token = "") {
      const ws = new WebSocket("ws://localhost:" + server.port + "/ws");
      await once(ws, "open");
      const read = async () =>
        JSON.parse((await once(ws, "message"))[0].toString()) as Snapshot & {
          token: string;
          version: number;
          error?: string;
        };
      const send = (data: object) => {
        ws.send(
          JSON.stringify("name" in data ? data : { version, action: data }),
        );
        return read();
      };
      return {
        ws,
        read,
        send,
        first: await send({ name: "Player", code, token }),
      };
    }
    const first = await joinRoom(),
      { code } = first.first;
    const joined = first.read();
    const second = await joinRoom(code);
    const [a, b] = first.first.side ? [second, first] : [first, second];
    const token = a.first.token;
    assert.equal(b.first.side, 1);
    assert.deepEqual((await joined).online, [true, true]);
    assert.notEqual(b.first.token, token);
    assert.ok((await joinRoom(code)).first.error);
    async function sync(player: typeof a, peer: typeof b, action: object) {
      const other = peer.read();
      const own = await player.send(action);
      assert.ifError(own.error);
      assert.equal(own.version, ++version);
      const view = (await other).state;
      const playerIndex = own.side;
      assert.deepEqual(
        view.players[playerIndex].hand,
        own.state.players[playerIndex].hand.map(() => -1),
      );
      view.players[playerIndex].hand = own.state.players[playerIndex].hand;
      const peerIndex = 1 - playerIndex;
      view.players[peerIndex].hand = view.players[peerIndex].hand.map(() => -1);
      assert.deepEqual(view, own.state);
      return own.state;
    }
    const bought = await sync(a, b, { type: "buy" });
    assert.equal(bought.players[0].hand.length, 1);
    version--;
    assert.ok((await a.send({ type: "buy" })).error);
    version++;
    await sync(a, b, { type: "ready" });
    const play = await sync(b, a, { type: "ready" });
    assert.equal(play.phase, "play");
    const id = play.pos.pieces.find((p) => p.x === 4 && p.y === 6)!.id;
    const move = { type: "move", id, x: 4, y: 4 };
    assert.ok((await b.send(move)).error);
    assert.ok((await a.send({ ...move, y: -1 })).error);
    assert.ok((await a.send({ type: "tick" })).error);
    const moved = await sync(a, b, move);
    assert.equal(moved.canUndo, true);
    assert.ok(!("undo" in moved));
    await sync(a, b, { type: "request" });
    const undone = await sync(b, a, { type: "accept" });
    assert.deepEqual(undone.pos, play.pos);
    const after = await sync(a, b, move);
    assert.equal(after.pos.turn, 1);
    a.ws.terminate();
    assert.deepEqual((await b.read()).online, [false, true]);
    const back = await joinRoom(code, token);
    assert.equal(back.first.side, 0);
    assert.deepEqual(back.first.state, after);
    await server.stop();
    server = start(0, db);
    const revived = await joinRoom(code, b.first.token);
    assert.equal(revived.first.side, 1);
    assert.equal(revived.first.version, version);
    after.players[0].hand.fill(-1);
    after.players[1].hand = play.players[1].hand;
    assert.deepEqual(revived.first.state, after);
    const time = Date.now() + 86400000;
    t.mock.method(Date, "now", () => time);
    const timeout = await revived.read();
    assert.equal(timeout.state.phase, "end");
    assert.equal(timeout.state.winner, 0);
  },
);

test(
  "client reconnects automatically to its seat after a server outage",
  { timeout: 10000 },
  async (t) => {
    const { connect } = await import("../src/network.ts");
    const dir = mkdtempSync(join(tmpdir(), "chess-client-"));
    const db = join(dir, "test.sqlite");
    let server = start(0, db);
    const port = server.port;
    const globals = globalThis as any;
    globals.window = globalThis;
    globals.location = { protocol: "http:", host: "localhost:" + port };
    const next = () =>
      new Promise<Snapshot>((resolve) => {
        update = resolve;
      });
    let update: (data: Snapshot) => void;
    const initial = next();
    const client = connect(
      "Белые",
      "",
      (data) => update(data),
      () => {},
    );
    t.after(async () => {
      client.close();
      delete globals.window;
      delete globals.location;
      await server.stop();
      rmSync(dir, { recursive: true, force: true });
    });
    const before = await initial;
    const restored = next();
    await server.stop();
    server = start(port, db);
    const resume = await restored;
    assert.ok(Math.abs(resume.offset!) < 1000);
    assert.deepEqual({ ...resume, offset: before.offset }, before);
    const bought = next();
    client.send({ type: "buy" });
    assert.equal((await bought).state.players[before.side].hand.length, 1);
  },
);
