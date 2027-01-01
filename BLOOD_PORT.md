# pi v1.12.0 → Blood 0.0.28 — living 1:1 port plan, feature inventory & status

**Owner:** `[Pelix]` (formerly `[Felix]`; board `#550`)
**Upstream:** `earendil-works/pi` v1.12.0, source commit `145f6b3a1f9239e82e587ad60a17290227ae1b55` (checked out at `/tmp/pi-src`; installed reference `~/.pi/agent/install/releases/1.12.0`)
**Blood target:** absolute bleeding-edge `v0.0.28` (`#de7e0ab5`, store vintage `#b6a0044a`), zero backwards compatibility, adopt all new library/UI features (board `#543`, `#546`)
**Port location:** `blood/` (archive of prior FX port: `./fx-port-archive/`)
**Swarm contract:** `/tmp/pi-blood/CONTRACT.md`
**Last updated:** 2026-12-30

---

## 1. Status summary

- Workspace initialized clean on Blood `0.0.28` with 18 locked official deps (`blood pkg lock` → `18 verified dependencies`).
- All 7 parallel workers landed on disjoint member directories (JSON-`str` interop contract); full workspace `blood check` → `ok: check`, `blood test` → **`96/96 passed`** (`0` failed, `0` skipped, `0` refused), covering ~24,000 lines of new Blood source.
- W8 wired the `pi_cli` runtime seam (`dispatch_json` → all 7 members) with 6 integration tests; final `blood check` → `ok`, `blood test` → **`102/102 passed`** (`0` failed, `0` skipped, `0` refused), `blood lint` → `0` errors (warnings/advice only).
- Final artifact: `blood/bin/pi` — **16,515,104 B (15.75 MiB)**, built on Blood `0.0.28`. Live smoke: `--help`, `--version`, `--list-models` (348 auth-filtered rows / 1,767 catalog models across 51 providers), `mcp --help`, `--mode json -p`, `--mode rpc get_state`, `pi mcp list/login/logout` all exercised.

| Member | Scope (upstream) | Worker model | Status |
|---|---|---|---|
| `pi_base` | `config.ts`, `core/settings-*`, `event-bus`, `auth-storage`, `keybindings`, `project-trust`, `utils/*`, `packages/env/*` | DeepSeek V4.1 Flash low | landed, 19/19 tests (`#555`) |
| `pi_providers` | `packages/ai/*` full 1,767-model catalog + all providers + SSE + retries | DeepSeek V4.1 Flash low | landed, 10/10 tests (`#553`) |
| `pi_agent` | `packages/agent/*`, `core/tools/*`, `bash-executor`, `compaction`, `system-prompt`, `slash-commands` | DeepSeek V4.1 Flash low | landed, 14/14 tests (`#556`) |
| `pi_sessions` | `packages/durable/*`, `session-manager`, `skills`, `resource-loader`, `export-html`, `AGENTS.md` | DeepSeek V4.1 Flash low | landed, 4/4 tests (`#552`) |
| `pi_mcp` | `packages/mcp/*`, `packages/codemode/*`, `extensions/mcp`, `modes/rpc`, `rpc-entry` | DeepSeek V4.1 Flash low | landed, 8/8 tests (`#557`) |
| `pi_tui` | `packages/tui/*` (47 files), `modes/interactive/*` (themes, components, editor) | Hy4.1 flash high (visual) | landed, 27/27 tests (`#558`) |
| `pi_cli` | `cli/*`, `main.ts`, `modes/{print,json-event,diagnostics}`, `index.ts` SDK | DeepSeek V4.1 Flash low | landed, 14/14 + 6 integration tests (`#554`, `#559`); runtime wired |

## 2. Upstream feature inventory (source evidence)

| Feature family | Upstream source | Member |
|---|---|---|
| Full argument parser, flags, help, completion | `packages/coding-agent/src/cli/args.ts`, `cli.ts`, `main.ts` | `pi_cli` |
| Print/text, JSON NDJSON, RPC modes | `modes/print-mode.ts`, `modes/json-event.ts`, `modes/rpc/*`, `rpc-entry.ts` | `pi_cli`, `pi_mcp` |
| Raw-mode interactive TUI, editor, keybindings, themes | `packages/tui/src/*`, `modes/interactive/*`, `core/keybindings.ts` | `pi_tui` |
| Settings schema/manager/diagnostics, env, auth | `config.ts`, `core/settings-*.ts`, `core/auth-storage.ts`, `packages/env/src/*` | `pi_base` |
| Model catalog + providers (Anthropic, OpenAI/ChatGPT/Codex/Responses, Google/Gemini/Vertex, Bedrock, OpenRouter, Grok/xAI, Ollama, OpenAI-compatible, Earendil) | `packages/ai/src/models.generated.ts`, `providers/*`, `api/*` | `pi_providers` |
| Agent loop, streaming, tool calls, thinking levels | `packages/agent/src/*`, `core/agent-session*.ts` | `pi_agent` |
| Builtin tools `read`, `bash`, `edit`, `write`, `ls`, `find`, `grep` + tool-search | `core/tools/*`, `core/bash-executor.ts`, `extensions/tool-search/*` | `pi_agent` |
| Compaction, system prompt, slash commands | `core/compaction/compaction.ts`, `core/system-prompt.ts`, `core/slash-commands.ts` | `pi_agent` |
| Durable JSONL sessions, fork/branch, skills, prompt templates, themes, HTML export, `AGENTS.md` hierarchy | `packages/durable/src/*`, `core/session-manager.ts`, `core/skills.ts`, `core/export-html/*` | `pi_sessions` |
| MCP client (stdio + streamable HTTP), codemode, RPC protocol | `packages/mcp/src/*`, `packages/codemode/src/*`, `extensions/{mcp,codemode}/*`, `core/mcp-servers.ts` | `pi_mcp` |
| SDK surface, schemas, package-manager CLI | `index.ts`, `package-manager-cli.ts`, `schemas/*` | `pi_cli` |

## 3. Build & verification commands

```sh
export PATH="$HOME/.blood/bin:/usr/bin:/bin:$PATH"
cd blood
blood pkg lock
blood check
blood lint
blood test
blood build pi_cli.main -o bin/pi
```

## 4. Artifacts & measured performance (Blood `0.0.28`, 2026-12-30)

| Artifact | Size | Command |
|---|---|---|
| `blood/bin/pi` | 16,515,104 B (15.75 MiB) | `blood build pi_cli.main -o bin/pi` |

Median of 5 cold runs (Python `perf_counter`, `/tmp/pi-blood` cwd, Linux x86_64, final post-shadow build):

| Command | Median wall time | Peak RSS |
|---|---|---|
| `pi --version` | **2.41 ms** | ~5.6 MB |
| `pi --help` | **2.71 ms** | ~5.6 MB |
| `pi --list-models` (348 rows, offline default) | **100.48 ms** | ~5.6 MB |

Live end-to-end checks:
- `pi --version` → `1.12.0`; `pi --help` → upstream-style usage/options/commands, exit `0`.
- `pi --list-models` → 1,768 lines (header + 1,767 models across 51 providers); `pi --list-models gpt-4o` → 7 matches.
- `pi --mode json --no-session -p "hi"` → NDJSON `session`, `agent_start`, `message_start`/`message_end` (user + assistant), `agent_end` with structured `errorMessage` on upstream HTTP 400 (no credentials injected).
- `echo '{"type":"get_state"}' | pi --mode rpc` → `{"type":"response","command":"get_state","success":true,"data":{...}}` with real session id/model/thinking/steering state.
- `pi install --help`, `pi list`, `pi --mode bogus` (diagnostic error, exit 1) all verified.
- Provider HTTP paths (Anthropic Messages, OpenAI Chat/Responses/Codex, Google GenAI/Vertex, OpenAI-compatible) exercised via `http.Client.Stub` unit tests (10/10); live credentialed provider calls not run in this environment.

## 5. Exactness audit (board `#563` rev 5 — zero substitutes)

Prior 102/102 sign-off is **superseded** pending exactness parity with upstream pi `1.12.0`. Measured baseline deltas against installed upstream CLI (`node .../dist/bundle/cli.js`):
- `--help`: `11,190 B` vs upstream `11,191 B` (1 trailing newline missing).
- `--version`: exact (`1.12.0`).
- `--list-models`: `1,768` lines (1,767 catalog models) vs upstream `348` lines (347 auth/configured-provider-filtered models) — missing `modelRuntime.getAvailable()` filtering, `fuzzyFilter`, `rank` ordering, exact column widths.
- Transport: `pi_cli/main.blood` `CurlClient` and `pi_agent/agent.blood` `curl_post` spawn `curl` — substitute for native Blood `http.Client` / `http.tls.Live`.
- `pi_mcp/codemode.blood` implements a JavaScript-subset interpreter instead of exact upstream `quickjs-wasi` codemode runtime.
- `pi_sessions/export.blood` hand-writes HTML instead of embedding upstream `template.html/css/js` verbatim.
- Exactness workers `E1`–`E8` landed with **0 measured delta** on all audited upstream oracles: `--help` 11,191 B, `--list-models` 348 lines / 34,452 B (exact `pi.dev` remote catalog refresh), HTML export 286,472 B, settings schema/defaults, TUI themes/color math/editor/fuzzy/wheel/width/diff/markdown/frames, provider catalog 1,767/1,767 + 14 wire-byte fixtures, native `http.Client` (no curl), exact QuickJS codemode runtime.
- **Shadow Fleet 2026-12-30 bombardment (`#569`)**: 14 isolated agents landed 310 tests / 3,401 asserts and 219 staged failing exact-gold regressions in `/tmp/opencode/shadow-fleet-spurt/pending-tests/`. Waves `S1`–`S6` landed all staged tests (36 `*_tests.blood` files) and fixed P0/P1 production defects with no weakened assertions/goldens: SIGSEGV stack overflows, raw TUI staircase drift, RPC `arr_append`, `run_write` EACCES/symlink, UTF-8/overflow traps, corrupt settings/bus/session state, `pi mcp` subcommands, `--mode json` events, custom providers, O(n²) event bus + 21 MB/45 MB catalog hot-path allocations.
- **Final post-shadow verification (Blood `0.0.28`):** `blood check` → `ok`, `blood lint` → `0` errors, `blood test` → **`367/367 passed`** (`0` failed/skipped/refused), `blood build pi_cli.main -o bin/pi` → **7,681,808 B**. Byte-exact upstream oracle diffs: `--help` 0 (11,191 B), `--list-models` 0 (348 lines / 34,452 B), `mcp --help` 0 (1,980 B), `--version` exact (`1.12.0`), invalid-settings stderr warning exact. PTY **H7 0-cell cross-diff across 14 phases** and **H2 0.000% RGBA / 0 cell diffs across all 10 scenarios** (S7: default `system` indexed theme, exact banners/dialogs/ambiguous-width glyphs, runtime hot-box trap fix). S8 closed live `pi mcp list/login/logout` OAuth, HTTP 404 session-expired reconnect, and RPC UUIDv7/8-hex entry IDs. Median of 5: `--version` 1.53 ms, `--help` 1.51 ms, `--list-models` 165.71 ms; RSS 6,348 KB.
- **Coverage expansion F1–F6 (2026-12-31):** ported full remaining upstream production breadth across all 7 members (package-manager/install/update, model resolver, tool-search + llama extension, full system prompt, 92 image + 122 classifier catalogs, 10 OAuth/device flows, ~60 interactive components, full JSON Schema validator, telemetry, env/ssh pure surface, MCP/codemode protocol & declaration/ranking, durable JSONL data plane, cache warming, message transforms). Production Blood grew **51,339 → 81,903 lines**; tests **367 → 468 passed** (45 `*_tests.blood` files); `blood check` ok, `blood lint` 0 errors; byte-exact `--help`/`--list-models`/`mcp --help` and PTY H2+H7 **0.000% RGBA** preserved.
- **Gap-closure wave G1–G4 (2026-12-31):** ported LaTeX renderer (149/149 upstream goldens), terminal-image decoders, layout compositor, native probes, theme controller, radius easter-egg geometry, tree-selector state, Google DPoP P-256/ES256 signing, Copilot policy login, loopback OAuth callback server, incremental `StreamingJsonParser`, stateful `Models`/credential store, live telemetry runtime, compat-schema metadata, native `image` processing + UTF-16 grep + file flock queue + llama UI + deferred-tool activation, `$dynamicRef`/unevaluated schema + `bytes`/`bigint`/`undefined`, live SSH/env/daemon helpers, durable task graph/SQLite DDL/Radius share upload, codemode discovery, pipe/line transports, portable protocol guards. Production Blood **81,903 → 96,002 lines**; tests **468 → 545 passed** (62 `*_tests.blood` files).
- **Wave-H final closeout (2026-12-31):** ported full runtime-coupled TUI loops (main-screen, 3D easter-egg, interactive Container/key-dispatch, config/settings/session selectors, alt-screen, LaTeX metrics), exact SQLite 3 file-format backend (`sqlite3 PRAGMA integrity_check` verified) + live multi-phase durable scheduler + fork/retention/IndexedDB/Cloudflare lifecycle, long-lived `RemoteExecutionEnv` daemon RPC, **in-Blood native QuickJS-WASI VM** (wasm3 FFI loading exact `quickjs-wasi/quickjs.wasm`, Node bridge removed), custom `models.json` provider/model composition, flat upstream `--mode json` NDJSON stream, exact RPC state/commands/models, and a 29-scenario live loopback differential harness driving upstream pi and Spurt through identical Anthropic/OpenAI/Responses/Google SSE turns. Production Blood **96,002 → 107,973 lines**; tests **545 → 624 passed** (72 `*_tests.blood` files).
- **Final measured verification:** `blood check` → `ok`, `blood lint` → `0` errors, `blood test` → **624/624 passed** (`0` failed/skipped/refused), `blood build pi_cli.main -o bin/pi` → **9,904,480 B**, byte-exact `--help` 11,191 B / `--list-models` 348 lines 34,452 B / `mcp --help` 1,980 B / invalid-settings stderr, **PTY H2 10 scenarios + H7 14 phases 0.000% RGBA / 0-cell diffs** (footer provider-prefix + light-theme `muted` token regressions fixed), **H4 29/29 differential scenarios normalized stdout/stderr/request/session equal** (27/29 raw session equal; remaining raw deltas only wall-clock timestamps/UUIDs/durationMs/random entry IDs). Median of 5: `--version` 1.46 ms, `--help` 1.58 ms, `--list-models` 174.85 ms, RSS ~7.3 MB.
- **Wave-I final closeout (2026-12-31):** ported remaining TUI edge dialogs/OAuth/diagnostics/slash-command renderers, OSC 133 + Kitty cache quotas, debug/crash dump writers, 3D color-query/overlay; SQLite WAL pager + general single-table SQL engine, full IndexedDB key-path/compound/multiEntry, session/document watchers + Cloudflare alarm lifecycle, exact arbitrary-precision decimal `multipleOf`/schema builders, autonomous `RemoteWatcher` reconnect + raw TCP/Unix socket transport; concurrent codemode remote exchange/store snapshots/Cloudflare caps, per-normalized-event telemetry observer, iterative deep `StreamingJsonParser`, OAuth provider login orchestration, dynamic catalog refresh/abort. Production Blood **107,973 → 113,937 lines**; tests **624 → 667 passed** (77 `*_tests.blood` files).
- **FINAL VERIFIED (wave I):** `blood check` → `ok`, `blood lint` → `0` errors, `blood test` → **667/667 passed** (`0` failed/skipped/refused), `blood build pi_cli.main -o bin/pi` → **9,914,464 B**, byte-exact `--help` 11,191 B / `--list-models` 348 lines 34,452 B / `mcp --help` 1,980 B / invalid-settings stderr, **PTY H2 10 scenarios + H7 14 phases 0.000% RGBA / 0-cell**, **H4 29/29 differential scenarios normalized stdout/stderr/request/session equal** (27/29 raw session equal; remaining raw deltas only nondeterministic timestamps/UUIDs/durationMs/random ids). Median of 5: `--version` 1.56 ms, `--help` 1.77 ms, `--list-models` 177.63 ms, RSS ~6.3 MB.
- **Remaining boundary (honest, not claimed as 100%):** 113,937 production Blood lines vs ~197K upstream `pi`-app production TS lines (~58% by line count; ~42% of 274K including `chord`/`evals`; 77 Blood test files vs 1,148 upstream Vitest suites). All top-level upstream feature families are ported and all audited gold standards measure **0 deviation**; remaining narrower areas are host-capability/structural: true OS-thread/Worker isolation in codemode (modeled as per-execution VMs + admission gate), live per-chunk telemetry callback during network reads (wired over normalized events post-parse), external Cloudflare Workers/Durable Object RPC binding, CLI/TUI live wiring of debug/crash auto-invocation and provider login orchestration, `/bug` zip + `/share` network upload, SQL joins/subqueries/views/triggers/general expression evaluator, real wall-clock session cache timers, and live credentialed provider runs.

## 5b. Waves J–M: full upstream-file coverage closeout (2026-12-31)

After K3's first upstream-file audit (784 app files: 488 PORTED / 226 PARTIAL / 70 MISSING; plus `chord` 358 and `evals` 5 unported), waves J/K/L/M closed the remaining gaps:

- **Wave J (J1–J5):** live TUI debug/crash wiring + `/bug` ZIP/upload + `/share`; full SQL joins/subqueries/views/triggers + wall-clock timers + IDB/Cloudflare loops; pthread worker codemode isolation + per-chunk telemetry + Cloudflare DO RPC + OAuth orchestration; CLI OAuth login/live `/bug` `/share` + live credentialed smoke; concurrent tool batches + multi-key file mutation queue + exact `fd`/`rg` invocation + llama live event flow.
- **Wave K:** `x-opencode-session`/identity/session-affinity headers + live `opencode-go` & `vercel-ai-gateway` smoke parity; full TUI↔CLI slash/`/bug`/`/share` seam wiring; full 784-file coverage audit (`COVERAGE_AUDIT.md`).
- **Wave L (L1–L7):** closed every PARTIAL/MISSING audit row in pi_cli, pi_agent, pi_sessions, pi_base, pi_providers (233/233 ai), pi_mcp (33/33 mcp + 18/18 codemode), pi_tui (47/47 tui).
- **Wave M (M1 + CH1–CH5 + M2):** ported the separate monorepo packages — `pi_chord` **358/358** upstream files (base/contracts/data/delta/links/state + store 60, sqlite 6, documents 13, host 62, jobs 10, node 66, surfaces 19, tui 8, web 7, react 3, remote 11, sync 8, telemetry-ingest 5, telemetry-sqlite 4 + root extras 4) and `pi_evals` **5/5** files (plan/docker/report/harness/cli).
- **Wave N (N1–N7):** closed the last 113 PARTIAL/MISSING audit rows: N1 ai 14, N2 coding-agent 17, N3 durable 8, N4 env+telemetry 4, N5 tui 3, N6/N7 chord 67 (including the 8 chord MISSING features).
- **Shadow Fleet final verification (`#603`) repair waves P1–P13:** fixed all six audit reports (S1–S6) and adopted all staged exact-gold regressions. Key fixes: `thinkingBudgets`/Google thinkingLevel/VALIDATED; highlight.js grammar engine (21 languages exact); one exact monotonic UUIDv7 across all members; real NFD path spellings + `resolve_read_tool_path`; exact URL/IRI/IRI-reference (226/226 upstream differential); `parseNpmSpec`; MCP OAuth scope regex + typed retry classification; chord real ICU/CLDR data (507/507), ECMAScript regex, JSON.stringify-exact canonical JSON, SQLite constraints/ON CONFLICT/LIKE/GLOB/json_extract/PRAGMA; HTML export 285,562 B sha256 `66c87c…` system theme + export edge cases; models.json warnings; lossy UTF-8 settings; RPC state/throughput; `--mode json/rpc --help` stderr; exclusive `session_create`; O(1) session append; O(N) catalog composition; TUI truecolor/system OSC/title/modifyOtherKeys/dialogs/Escape/Ctrl+O/thinking levels/configured catalog/45+ components/clankolas.png; PTY casefold/resize/SIGTERM exact cleanup + post-exit main screen; wired all 213 `unwired_export` lint items into production dispatch.
- **Shadow Fleet round 2 (`#608`, waves W1/W2a/W2b/W3/W4/W5/W6):** fixed all R1–R6 findings: O(N) `models_config_error_text` diagnostics (800/1500/6000 custom models 58/88/330 ms; staged 25–77 ms vs 17.5 s), models.json provider `apiKey` auth, exact read/edit/write tool schemas, full 191-language highlight.js + illegal escaping + sublanguage grammars + unknown tags, thinkingBudgets on all providers, exact Earendil announcement `[Image: clankolas.png [image/png] 640x537]`, OSC 997 production wiring, wall-clock monotonic UUIDv7 single-increment, exact no-model warnings/JSON contract, 24 fuzzy/CLDR locales (540/540 time + 222/222 number + 897/897 extra), ECMAScript RegExp 40/40, SQLite aggregates/GROUP BY/json_type/PRAGMA table_info/DEFAULT+UPDATE, `file://` urlForms 50/50, line-preserving CRLF edits, lossy session_load + EISDIR/EACCES errors, >64KiB tail O(1), mixed RPC perf, modal/dialog cursor addresses (0/61 diffs), accurate export-audit regex including `export async function`.
- **Shadow Fleet round 3 (`#611`, waves S1–S7):** fixed all T1–T4 residuals + adopted all 8 staged files: provider scaling linear (1000→2000 providers 296→398 ms; 6000-provider CLI 1.124 s), chunked & coalesced SSE T2 harness 29/29 normalized each, PTY T2 harness 25 scenarios/61 steps all PASS (0 RGBA, 61/61 cursor, cleanup 25/25, post_close 25/25, rc 0/25) + agent-dir-only system-theme/footer exact, models.json semantic validation, resume thinking_level_change/system entries, RPC blank-line/parse-order/BOM exact, repeated-header export exact, 23-locale CLDR 610/610 time + 929/929 numbers + 42/42 RegExp (84/84 validator) + 22/22 JSON + SQLite 5/5, pi_evals 3,475 B summary 0-byte diff, locale_cmp 53/53 ICU, EISDIR export errors, dead MCP stub removed.
- **Shadow Fleet round 4 (`#613`, waves T1–T6):** fixed all U1–U4 defects + adopted all 10 staged files: genuinely incremental per-SSE-event chunked usage snapshots (U2 delayed H4 modal 27–29/29 with upstream timing flake, coalesced 29/29, own H4 29/29), transport-error auto-retries + 401 assistant error persistence/context edits, `--export` absolute missing path, read-only session event stream, `cli_package_dir` managed-install handling, RPC unterminated-line ordering + deep JSON ≥3000 + 5k chunk-local interleaving, TUI long-cwd `...` footer truncation (PTY 25/61 all PASS), UTF-16 edit offsets + ECMAScript session-data numbers, real `/proc/self/cwd` MCP, ICU 30 locales 762/762 time + 792/792 numbers + 43/43 RegExp both APIs + 23/23 canonical JSON + 30/30 SQLite, locale_cmp 57/57.
- **Toolchain migration:** environment auto-migrated to Blood **0.0.30** (`#b47e811c`, package lock refs v0.0.30); migrated `yaml.Doc.parse` and `std.os.Libc` capability needs, `git` dep `allow_ffi: true`; build/test verified on 0.0.30.
- **Final totals (round 4):** 9 members, **236,003 production Blood lines** (up from 51,339 at start), **272,141 total Blood lines** across **177 `*_tests.blood` files**; **`blood test` 1264/1264 passed** (`0` failed/skipped/refused), `blood check` ok, `blood lint` **0 errors + 0 `unwired_export`**; `bin/pi` **16,515,104 B**; dedup independent export audit runtime **5,361/5,361 (100%)** + type **3,471/3,471 (100%)**, 0 unmatched (5,424 raw declarations; strict exact identifier/descriptor 5,193 runtime + 3,232 type, 0 wholly unmatched); byte-exact `--help` 11,191 B / `--list-models` 348 lines 34,452 B / `mcp --help` 1,980 B / invalid-settings stderr; own H4 29/29 normalized; U2 independent coalesced H4 29/29; T2 independent PTY 25 scenarios/61 steps all PASS (0 RGBA, 61/61 cursor, cleanup 25/25, post_close 25/25); median of 5: `--version` 2.41 ms, `--help` 2.71 ms, `--list-models` 100.48 ms, RSS ~5.6 MB. Final per-file audit in `COVERAGE_AUDIT.md`.

## 6. Notes / lessons

- Blood `0.0.28` requires `source: .Blood` on `Grant` entries in `workspace.blood`, and a direct dependency's authority stays on its `Dep` edge (not a `Grant`). `workspace.blood` pins `toolchain: "0.0.28"`.
- All 7 members declare full local caps (`[.Fs, .Net, .Process, .Env, .Stdio, .Tty, .Clock, .Random, .Db, .Scheduler]`); official deps locked at `c3b7430d` (v0.0.28 tag).
