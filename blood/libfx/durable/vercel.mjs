// `libfx/durable-vercel`: sessions kept in Vercel's World. Without the bundled
// `@workflow/world-vercel`, this returns the durability description with the
// upstream option checks and defaults.
import { world } from "./world.mjs";

export function vercel({ reserveMs, leaseMs } = {}) {
  return world(() => ({ kind: "vercel" }), {
    name: "vercel",
    livenessKnown: false,
    queueLeases: leaseMs === undefined,
    queueDurable: true,
    pollMs: 1000,
    reserveMs,
    leaseMs,
  });
}
