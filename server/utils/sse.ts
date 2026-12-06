import type { ServerResponse } from "node:http";
import type { H3Event } from "h3";

type FlushableResponse = ServerResponse & { flush?: () => void };

export const writeSseData = (res: FlushableResponse, payload: unknown) => {
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
  res.flush?.();
};

export const initSse = (event: H3Event): FlushableResponse => {
  setHeader(event, "Content-Type", "text/event-stream");
  setHeader(event, "Cache-Control", "no-cache, no-transform");
  setHeader(event, "Connection", "keep-alive");
  setHeader(event, "X-Accel-Buffering", "no");
  setHeader(event, "Content-Encoding", "identity");
  const res = event.node.res as FlushableResponse;
  res.flushHeaders?.();
  res.write(`:${" ".repeat(2048)}\n\n`);
  res.flush?.();
  return res;
};
