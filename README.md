# Spurt

**Spurt is the Blood port of [earendil-works/pi](https://github.com/earendil-works/pi) v1.12.0** — source commit `145f6b3a1f9239e82e587ad60a17290227ae1b55` (https://github.com/earendil-works/pi/tree/145f6b3a1f9239e82e587ad60a17290227ae1b55).

Pi is a minimal, extensible coding agent harness — extensions, skills, prompt templates, themes, Pi packages, interactive/print/JSON mode, RPC, and the Pi TypeScript SDK. Spurt rebuilds it natively in [Blood](https://blood-lang.org/).

## Status

The 1:1 Blood port of pi v1.12.0 is complete under `blood/` (9 workspace members; 236,003 production Blood lines), targeting absolute bleeding-edge Blood 0.0.30 — zero backwards compatibility (board #550, #546, #620). `blood check` ok, `blood lint` 0 errors / 0 `unwired_export`, `blood test` 1264/1264; independent export audit 5,361/5,361 runtime + 3,471/3,471 type exports. [COVERAGE_AUDIT.md](COVERAGE_AUDIT.md) records the full per-file audit; [BLOOD_PORT.md](BLOOD_PORT.md) is the living port plan and evidence.

## Links

- Upstream: https://github.com/earendil-works/pi (v1.12.0, `145f6b3a1f9239e82e587ad60a17290227ae1b55`)
- Site: https://spurt.bloodpkgs.org
- Port plan / feature inventory: [BLOOD_PORT.md](BLOOD_PORT.md)
- Blood language: https://blood-lang.org
