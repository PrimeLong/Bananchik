import { getCache } from "@vercel/functions";
import { exchange } from "../rooms.ts";
import type { IncomingMessage, ServerResponse } from "node:http";
export default async function room(
  req: IncomingMessage & { body: unknown },
  res: ServerResponse,
) {
  res.setHeader("Content-Type", "application/json");
  res.setHeader("X-Arcane-Protocol", "2");
  res.setHeader("Cache-Control", "private, no-store");
  if (
    req.method !== "POST" ||
    !req.headers["content-type"]?.startsWith("application/json") ||
    Number(req.headers["content-length"]) > 2048
  ) {
    res.writeHead(400).end("{}");
    return;
  }
  try {
    const received = Date.now();
    const msg = await exchange(
      getCache(),
      req.body as Parameters<typeof exchange>[1],
    );
    res.end(JSON.stringify({ ...msg, received }));
  } catch {
    res.writeHead(503).end("{}");
  }
}
