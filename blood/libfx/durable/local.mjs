// `libfx/durable-local`: sessions kept in files on this machine. Without the
// bundled Workflow local World, this returns the durability description the
// Blood engine understands, with upstream argument checks.
import { hostname } from "node:os";
import { resolve } from "node:path";
import { world } from "./world.mjs";

const host = hostname();

export function local({ dir, maxDurationMs, reserveMs } = {}) {
  if (dir !== undefined && (typeof dir !== "string" || dir.length === 0)) throw new TypeError("local() dir must be a path");
  return world(() => ({ kind: "local", ...(dir === undefined ? {} : { dir }), host, pid: process.pid }), {
    name: "local",
    store: `local:${dir === undefined ? "" : resolve(dir)}`,
    livenessKnown: true,
    queueDurable: false,
    pollMs: 250,
    maxDurationMs,
    reserveMs,
    holderInfo: () => ({ pid: process.pid, host }),
    alive(lease) {
      if (lease.host !== host || !Number.isSafeInteger(lease.pid)) return null;
      try {
        process.kill(lease.pid, 0);
        return true;
      } catch (error) {
        return error?.code === "EPERM";
      }
    },
  });
}
