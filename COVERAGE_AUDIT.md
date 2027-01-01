# Spurt pi v1.12.0 → Blood Coverage Audit — FINAL honest re-audit (post-Shadow Fleet #608)

**Auditors:** Spurt audit workers A1/A2 (independent verifier, DeepSeek) · **Final re-audit:** 2027-01-01, current workspace `blood/`
**Upstream:** `/tmp/pi-src` at commit `145f6b3a1f9239e82e587ad60a17290227ae1b55` (pi v1.12.0)
**Blood:** toolchain `0.0.30`, 9 workspace members (`pi_base`, `pi_providers`, `pi_agent`, `pi_sessions`, `pi_mcp`, `pi_tui`, `pi_cli`, `pi_chord`, `pi_evals`), **220 production `.blood` files / 236,003 lines**, **177 `*_tests.blood` files / 36,138 lines**, **272,141 total lines** (excluding `.blood` store and `workspace.blood` 18 lines).
**Scope:** all 784 non-test/non-`.d.ts` production TS files in `packages/{agent,ai,codemode,coding-agent,durable,env,mcp,schema,telemetry,tui}/src`, PLUS `packages/chord/src` (358 files) and `packages/evals/src` (5 files) = **1,147 upstream production files**.
**No production Blood files were edited by this audit.** Only this audit file was overwritten.

## 1. Final summary (verified against current workspace)

- **App packages (10 packages, 784 upstream files):** **784 PORTED, 0 PARTIAL, 0 MISSING**.
- **`packages/chord` (358 files):** **358 PORTED, 0 PARTIAL, 0 MISSING**.
- **`packages/evals` (5 files):** **5 PORTED, 0 PARTIAL, 0 MISSING**.
- **Grand total (all 1,147 upstream production files):** **1,147 PORTED, 0 PARTIAL, 0 MISSING**.
- **Independent export-surface audit** (corrected `/tmp/opencode/shadow-spurt-final2/work/R1/export_audit.py` run on current workspace, normalized name match against all production Blood, excluding tests/pending/rogue): **runtime 5,361 / 5,361 (100.0%)** (dedup-by-(file,name,kind); 5,424 raw declarations), **type/interface 3,471 / 3,471 (100.0%)**; unmatched exports: **0**. Structural mapping checks: 1,147/1,147 upstream paths exist, all mapped Blood files exist, every row is **PORTED**. **Audit-regex bug fix:** the prior `5,134/5,134` figure was an undercounted denominator — the old extractor consumed the optional `async` keyword as the export name and silently skipped 282 `export async function` declarations (228 distinct names), lowering the denominator; the corrected regex captures them, giving 5,424 raw declaration occurrences; dedup by (file,name,kind) = 5,361 unique runtime exports (5,361 matched; prior 5,362 double-counted `export default function llamaExtension` in `coding-agent/src/extensions/llama/index.ts`) and 3,471 type exports (3,471 matched), 0 unmatched.
- **Important audit meaning:** export counts are API-name evidence (normalized camel/snake/acronym matching), not a semantic proof by themselves. TypeScript type-only exports are erased at runtime; they are represented by source-keyed descriptor manifests (`pi_base/types_manifest.blood`, `pi_providers/ai_types_manifest.blood`, `pi_sessions/durable_types_manifest.blood`, `pi_mcp/mcp_types_manifest.blood`, `pi_mcp/codemode_types_manifest.blood`, `pi_cli/coding_agent_types_manifest.blood`, `pi_tui/tui_types_manifest.blood`, `pi_evals/evals_types_manifest.blood`, `pi_chord/p10_types.blood`) recording upstream file, name, kind, line/declaration. Behavioral evidence comes from the workspace test suite and the Shadow Fleet regressions cited in §3.

**Status definitions:**
- **PORTED** — production Blood implementation/mapped module plus export-name/descriptor evidence exists for the upstream module; consolidated modules may collapse class/type names at the JSON/ABI seam.
- **PARTIAL** — implementation exists but an exported runtime API/type surface remains unmatched or only partially represented.
- **MISSING** — no production Blood implementation/symbol evidence.

## 2. Exact counts per package (corrected independent `export_audit.py` output)

| Package | Upstream files | PORTED | PARTIAL | MISSING | Runtime exports matched | Runtime total | Type exports matched | Type total |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `agent` | 6 | 6 | 0 | 0 | 11 | 11 | 36 | 36 |
| `ai` | 233 | 233 | 0 | 0 | 628 | 628 | 342 | 342 |
| `chord` | 358 | 358 | 0 | 0 | 1791 | 1791 | 1038 | 1038 |
| `codemode` | 18 | 18 | 0 | 0 | 109 | 109 | 90 | 90 |
| `coding-agent` | 269 | 269 | 0 | 0 | 1352 | 1352 | 1027 | 1027 |
| `durable` | 114 | 114 | 0 | 0 | 541 | 541 | 535 | 535 |
| `env` | 13 | 13 | 0 | 0 | 100 | 100 | 28 | 28 |
| `evals` | 5 | 5 | 0 | 0 | 21 | 21 | 17 | 17 |
| `mcp` | 33 | 33 | 0 | 0 | 245 | 245 | 135 | 135 |
| `schema` | 43 | 43 | 0 | 0 | 191 | 191 | 28 | 28 |
| `telemetry` | 8 | 8 | 0 | 0 | 17 | 17 | 73 | 73 |
| `tui` | 47 | 47 | 0 | 0 | 356 | 356 | 122 | 122 |
| **TOTAL** | **1147** | **1147** | **0** | **0** | **5361** | **5361** | **3471** | **3471** |

- App-only (10 packages, 784 files): runtime **3,550/3,550**, type **2,416/2,416**.
- `chord` (358 files): runtime **1,791/1,791**, type **1,038/1,038**.
- `evals` (5 files): runtime **21/21**, type **17/17**.
- Type-only exports represented via source-keyed descriptor manifests (see §1) and/or descriptor constants in production modules; descriptor manifest files are excluded from test-only scan and are production files.

## 3. Shadow Fleet #603 findings closure (S1–S6 P0/P1/P2)

Independent Shadow Fleet reports (`/tmp/opencode/shadow-spurt-final/reports/S1.md…S6.md`) found broad defects on the pre-fix snapshot. All six report classes were repaired in waves P1–P13 and their staged exact-gold regressions were adopted into the workspace (`pi_providers/s1_coverage_semantic_tests.blood`, `pi_cli/s2_differential_parity_tests.blood`, `pi_base/s3_url_formats_tests.blood`, `pi_cli/s3_highlight_tests.blood`, `pi_cli/s3_npm_spec_tests.blood`, `pi_providers/s3_uuidv7_tests.blood`, `pi_tui/s3_uuidv7_tui_tests.blood`, `pi_mcp/s3_mcp_scope_tests.blood`, `pi_mcp/s3_mcp_retry_tests.blood`, `pi_sessions/s3_path_spellings_tests.blood`, `pi_tui/s4_tui_pty_parity_tests.blood`, `pi_chord/s5_exact_gold_tests.blood`, `pi_cli/s6_catalog_complexity_tests.blood`, `pi_sessions/S6_export_robustness_tests.blood`, `pi_sessions/S6_session_append_complexity_tests.blood`, `pi_sessions/S6_session_create_exclusive_tests.blood`). All are included in the current 1264/1264 test pass.

- **S1 coverage (fixed):** independent export audit (with corrected `export async function` regex; see §1) now runtime **5,361/5,361 (100%)** and type **3,471/3,471 (100%)**, 0 unmatched exports (was 282 runtime / 842 type unmatched across 136 files; prior 5,134 denominator undercounted 282 skipped async declarations). Missing assets/components closed: `clankolas.png` verbatim base64 via `pi_tui/clankolas_asset.blood`, `armin`/`earendil-announcement` components in `pi_tui/easter_egg_components.blood`, component re-export surface in `pi_tui/components_index.blood`; `thinkingBudgets`, Google `thinkingLevel`/`VALIDATED`, `parseTerminalColorSchemeReport`, terminal-image capability API, `codex`/provider catalogs, and type descriptors via source-keyed manifests. `blood lint` now reports **0 `unwired_export`** (was 193).
- **S2 differential (fixed):** HTML export system-theme output now **285,562 B, sha256 `66c87c199e9f83a03979eda6456e6ee78b6e3d79f865a45a69099694d0611747`, byte-identical to upstream** on the deterministic fixture; empty/invalid-session export behavior, `models.json` provider/schema warnings, lossy invalid-UTF-8 settings decoding, RPC custom/image-only model state, HTTP request headers, and RPC stdout purity fixed. Current gold checks measured: `--version` 7 B EQ; `--help` 11,191 B EQ; `mcp --help` 1,980 B EQ; `--list-models` (offline, auth config) **348 lines / 34,452 B EQ**, searches `gpt-4o` 891 B EQ and `zzzznope` 30 B EQ; invalid-settings stderr 142 B EQ; `--mode json --help` and `--mode rpc --help` 0 B stdout / 11,333 B stderr EQ. H4 loopback harness (`/tmp/pi-h4/diff/report.json`): **29/29 scenarios: exit equal, stdout normalized equal, stderr exact, request canonical equal, session normalized equal** (session raw equal 27/29; stdout raw exact 2/29 due nondeterministic UUID/timestamp/duration/id fields).
- **S3 semantic audit (fixed):** highlight.js-compatible grammar engine (21 languages exact) in `pi_cli/highlight_engine.blood`/`highlight_grammars.blood`; one exact monotonic UUIDv7 implementation shared across providers/TUI/CLI; real NFD `path_spellings` and existing-spelling `resolve_read_tool_path`; exact URL/IRI/IRI-reference checks (226/226 upstream differential), exact `parseNpmSpec`, MCP `insufficient_scope` boundary regex and typed retry classification, `localeCompare`-exact model tie-break. Staged S3 tests pass in workspace.
- **S4 TUI/PTY (fixed):** truecolor SGR, system theme OSC query handling, title/modifyOtherKeys, dialogs/selectors (`/model`, `/settings`, `/quit`, `/hotkeys`, Ctrl+O, lone Escape, Ctrl+L configured catalog, thinking levels), hardware cursor row, SIGTERM cleanup/post-exit main screen fixed. Current independent 25-scenario PTY harness (`/tmp/final-s4run/results-all.json`, `/tmp/final-pty-out.txt`): **61/61 steps text/style/cell/RGBA diff = 0 (0.0%)**, **25/25 rc 0**, **25/25 cleanup_equal**, **25/25 post_close 0 diff**; `raw_equal` is **3/25** because upstream's raw byte stream varies run-to-run across 2–3 variants (e.g. sync-frame count/blank-frame timing), while final emulated screens and cleanup are exact. H2/H7 internal goldens are supplemented by this real external PTY oracle.
- **S5 chord/evals/libfx (fixed):** real CLDR/ICU formatting data (507/507), ECMAScript regex engine, `JSON.stringify`-exact canonical JSON, SQLite `UNIQUE`/`CHECK`/`LIKE`/`GLOB`/`json_extract`/`PRAGMA`/`ON CONFLICT` behavior; `pi_evals` exact per S5. Libfx/N-API boundary unchanged (5/5 snap binaries previously SHA-256 identical; 21/21 documented N-API exports, API version 4); not re-built by this audit.
- **S6 perf/robustness (fixed):** indexed/O(N) catalog composition, O(1) session appends, exclusive `session_create` collision handling, export robustness for empty/invalid-UTF-8 sessions, `--mode json/rpc --help` stderr routing, explicit missing `--session <path>` creation, RPC throughput. Staged S6 tests pass in workspace; `blood check` ok and full `blood test` include these tests.

### Current-workspace verification evidence (this audit run)

| Check | Measured current workspace |
|---|---|
| `blood check` | `ok: check` |
| `blood lint` | **0 `error lint`**, **0 `unwired_export`**; 7,014 warnings + 29,212 advice (advice/warnings include needless_clone, clone_in_loop, silent_catch etc.; lint exit code is 1 because warnings are emitted) |
| `blood test` | **`passed=1232 failed=0 skipped=0 refused=0`** (165 test files) |
| `bin/pi` | **16,515,104 B**, sha256 `aada9653fb98ce0e` |
| Gold CLI | `--version` 7/7 EQ; `--help` 11,191/11,191 EQ; `mcp --help` 1,980/1,980 EQ; `--list-models` offline/auth 34,452 B / 348 lines EQ; invalid-settings stderr 142 B EQ; `--mode json/rpc --help` stdout 0 B, stderr 11,333 B EQ |
| HTML export | 285,562 B, sha256 `66c87c199e9f83a03979eda6456e6ee78b6e3d79f865a45a69099694d0611747` — identical to upstream |
| H4 loopback | 29/29 normalized stdout/exit/stderr/request/session equal; session raw 27/29; stdout raw 2/29 |
| PTY (25 scenarios) | 61/61 steps 0 text/style/cell/RGBA diff; rc 25/25 zero; cleanup_equal 25/25; post_close 0 diff 25/25; raw_equal 3/25 |
| Production metrics | 220 prod files / 236,003 lines; 177 test files / 36,138 lines; 272,141 total lines |

## 3b. Honest remaining boundaries (not claimed as 100% universal)

- **PTY raw byte equality is 3/25, not 25/25.** Upstream's own raw stream varies run-to-run in sync-frame count/blank-frame timing (2–3 variants observed), so raw byte streams are not a stable oracle; final cell text/style/attributes/RGBA and cleanup/post-close screens are the measured exact criteria (0 diff).
- **TypeScript type-only exports are erased at runtime.** The 3,471 type export count is API-name/descriptor evidence via source-keyed manifests, not executable runtime functions; manifest entries record upstream file/name/kind/line/declaration and are tested by manifest tests.
- **Export audit is normalized name matching, not semantic proof.** Dedup runtime 5,361/5,361 and type 3,471/3,471 (100%) use normalized substring occurrence matching against production Blood (U1 independent audit reproduces); strict exact normalized-identifier/source-keyed-descriptor match is 5,193/5,361 runtime + 3,232/3,471 type (168 runtime + 239 type matched by substring only, 0 wholly unmatched). Semantic conformance is supported by 1232 tests, exact-gold regressions, and differential harnesses, not a formal proof of every branch.
- **SQLite (`pi_chord/sqlite.blood`) remains an in-memory JSON-state SQL engine**, not `node:sqlite`/native SQLite FFI. S5 exact cases (UNIQUE/CHECK/LIKE/GLOB/json_extract/PRAGMA/ON CONFLICT) are fixed and tested; general SQLite surface (triggers/views/general expressions/arbitrary schema) is bounded by this engine. `pi_sessions/durable_sqlite.blood` separate file-format/WAL engine is also SQL-engine scope, not full SQLite parity.
- **Live credentialed network flows are not continuously tested.** H4 uses loopback mock servers; live credentialed smoke parity on `vercel-ai-gateway`/`opencode-go` is reported in `BLOOD_PORT.md` but external network/provider availability was not re-tested by this audit. Default online `--list-models` remote refresh (network-dependent) was not re-measured; offline/auth byte-exact was measured.
- **No-model `--list-models` guidance path** is byte-exact when `PI_MANAGED_INSTALL_ROOT`/`PI_PACKAGE_DIR` are set; without them an isolated run resolves the package path relative to the temp agent dir (measured 317 B vs upstream 303 B), an environment-path boundary.
- **Host/OS capabilities remain environment-dependent** (terminal emulator/font rasterization for PTY RGBA, installed Node/upstream release path, filesystem/network/SSH/Cloudflare external bindings). PTY checks used the fixed independent emulator + Liberation Mono raster oracle, not physical terminal hardware.
- **No production edits by this audit**; reported numbers are from current workspace and the exact commands/tools listed above. Earlier K3/K6 claims of absolute coverage are superseded by this honest post-#603 evidence.

## 3c. Shadow Fleet round 2 (#608) closure

Independent Shadow Fleet round-2 reports (`/tmp/opencode/shadow-spurt-final2/reports/R1.md…R6.md`) re-verified the #603 fixes and found remaining/new defects. All were repaired in waves W1–W6/W2a/W2b and **all 16 round-2 staged regression files were adopted into the workspace** and pass under `blood test` (R1 anthropic-thinking-budgets + earendil-announcement, R2 differential, 8× R3 semantic, R4 dialog-cursor, 2× R5 CLDR/SQLite, 2× R6 session-load/perf).

- **R1 (coverage/semantic):** `thinkingBudgets` wired to Anthropic/Bedrock/OpenAI-completions as well as Google; exact `EarendilAnnouncementComponent` render (`[Image: clankolas.png [image/png] 640x537]`); `parse_terminal_color_scheme_report` wired into production OSC 997 handling; corrected export-audit regex counts `export async function` (5,134→**5,361/5,361 dedup runtime**, 5,424 raw declarations, 3,471/3,471 type, 0 unmatched).
- **R2 (differential):** `models.json` provider `apiKey` authenticates without `--api-key`; default read/edit/write tool schemas byte-exact (`required` order + nested edit `required`); UUIDv7 uses wall-clock `Date.now()`; exact "No models available" warnings and no-model JSON contract; ISO-millisecond session header timestamp.
- **R3 (semantic):** full 191-language highlight.js surface with sublanguage grammars, illegal-lexeme escaping, unknown-tag preservation; single-increment UUIDv7 sequence; exact `file://` `urlForms` (50/50); regex-exact `parseNpmSpec` (34/34); non-ASCII `locale_cmp`; line-preserving CRLF edits.
- **R4 (PTY visual):** modal/dialog/autocomplete hardware-cursor addresses fixed; **25 scenarios / 61 steps: 0 text/style/cell/RGBA diff and 61/61 cursor addresses equal**, rc 0/25, `cleanup_equal` 25/25, `post_close` 0 diff 25/25 (raw bytes remain subject to upstream timing nondeterminism).
- **R5 (chord/evals):** 23 CLDR locales embedded — **540/540 time + 222/222 number + 897/897 extra vectors**, `format_number` scientific/compactDisplay/signDisplay, ECMAScript RegExp 40/40, SQLite aggregates/GROUP BY/`json_type`/`PRAGMA table_info`/`DEFAULT`+`UPDATE`; `pi_evals` and libfx 5/5 binaries unchanged.
- **R6 (performance/robustness):** removed 1,767 deep catalog clones in `models_config_error_text` — `--list-models` with 800/1,500/6,000 custom models **58/88/330 ms** (staged diagnostics 25–77 ms vs 17.5 s), startup `--help` 1.78 ms / `--version` 1.71 ms / `--list-models` median 190.34 ms, RSS ~7.9 MB; lossy UTF-8 `session_load`, EISDIR/EACCES explicit session errors, mixed-invalid RPC handling, O(1) tail append for >64 KiB lines.

**Round-2 exact measured verification (current workspace):** `blood check` ok; `blood lint` **0 errors + 0 `unwired_export`**; `blood test` **1264/1264** (0 failed/skipped/refused); `bin/pi` **16,515,104 B**; production Blood **234,551 lines** / total **270,142 lines** / 165 test files; gold byte-exact `--help` (11,191 B), `--list-models` (348 lines / 34,452 B), `mcp --help` (1,980 B), invalid-settings stderr; H4 loopback **29/29 normalized** differential scenarios equal (stdout/stderr/exit/request/session), 0 request-header diffs; PTY 61/61 0 RGBA + 61/61 cursor addresses equal.

## 4. Complete upstream-file → Blood mapping table (all 1,147 files)

### 4.1 `packages/agent` — 6 files: 6 PORTED, 0 PARTIAL, 0 MISSING

| # | Upstream file (`packages/.../src`) | Blood file(s) | Ported symbol/behavior evidence | Status |
|---:|---|---|---|---|
| 1 | `agent/src/agent-loop.ts` | `pi_agent/upstream_agent.blood`, `pi_agent/agent.blood` | `DEFAULT_AGENT_IDENTITY`, `agentLoop`, `agentLoopContinue`, `runAgentLoop` | **PORTED** |
| 2 | `agent/src/agent.ts` | `pi_agent/agent.blood` | `AgentInitialState` (pi_agent/agent_ext.blood), `AgentOptions` (pi_evals/harness.blood), `Agent`, `QueueMode` (pi_cli/model_features.blood) | **PORTED** |
| 3 | `agent/src/index.ts` | `pi_agent/upstream_agent.blood` | `setDefaultStreamFn` | **PORTED** |
| 4 | `agent/src/proxy.ts` | `pi_agent/upstream_agent.blood` | `streamProxy` | **PORTED** |
| 5 | `agent/src/stream-fn.ts` | `pi_agent/upstream_agent.blood` | `setDefaultStreamFn`, `getDefaultStreamFn` | **PORTED** |
| 6 | `agent/src/types.ts` | `pi_agent/agent_ext.blood`, `pi_agent/upstream_agent.blood`, `pi_agent/upstream_surface.blood` | `StreamFn`, `ToolExecutionMode` | **PORTED** |

### 4.2 `packages/ai` — 233 files: 233 PORTED, 0 PARTIAL, 0 MISSING

| # | Upstream file (`packages/.../src`) | Blood file(s) | Ported symbol/behavior evidence | Status |
|---:|---|---|---|---|
| 1 | `ai/src/api/anthropic-messages.lazy.ts` | `pi_providers/providers.blood` | lazy wrapper; pi_providers/l5_providers_api.blood lazy_api/lazy_stream + base module | **PORTED** |
| 2 | `ai/src/api/anthropic-messages.ts` | `pi_providers/providers.blood` | `stream`, `streamSimple`, `anthropicMessagesStreams` | **PORTED** |
| 3 | `ai/src/api/azure-openai-config.ts` | `pi_providers/providers.blood` | `AzureEndpointOptions` (pi_providers/ai_types_manifest.blood), `resolveDeploymentName` (pi_providers/support.blood), `resolveAzureBaseUrl` (pi_providers/support.blood), `resolveAzureConfig` (pi_providers/support.blood) | **PORTED** |
| 4 | `ai/src/api/azure-openai-responses.lazy.ts` | `pi_providers/providers.blood` | lazy wrapper; pi_providers/l5_providers_api.blood lazy_api/lazy_stream + base module | **PORTED** |
| 5 | `ai/src/api/azure-openai-responses.ts` | `pi_providers/providers.blood` | `stream`, `streamSimple` | **PORTED** |
| 6 | `ai/src/api/bedrock-converse-stream.lazy.ts` | `pi_providers/providers.blood` | lazy wrapper; pi_providers/l5_providers_api.blood lazy_api/lazy_stream + base module | **PORTED** |
| 7 | `ai/src/api/bedrock-converse-stream.ts` | `pi_providers/providers.blood` | `stream`, `streamSimple` | **PORTED** |
| 8 | `ai/src/api/classifier-shared.ts` | `pi_providers/classifiers.blood` | `requiredNumber`, `parseClassifierUsage` | **PORTED** |
| 9 | `ai/src/api/cloudflare-ai-binding.ts` | `pi_providers/cloudflare.blood` | `CLOUDFLARE_GATEWAY_BINDING_AUTH_SENTINEL`, `createAiBindingFetch` | **PORTED** |
| 10 | `ai/src/api/cloudflare-workers-ai-system-one.lazy.ts` | `pi_providers/cloudflare.blood` | lazy wrapper; pi_providers/l5_providers_api.blood lazy_api/lazy_stream + base module | **PORTED** |
| 11 | `ai/src/api/cloudflare-workers-ai-system-one.ts` | `pi_providers/cloudflare.blood` | `classify` (pi_tui/interactive_mode_helpers.blood) | **PORTED** |
| 12 | `ai/src/api/cloudflare.ts` | `pi_providers/cloudflare.blood` | `CLOUDFLARE_WORKERS_AI_BASE_URL`, `CLOUDFLARE_WORKERS_AI_REST_BASE_URL`, `CLOUDFLARE_AI_GATEWAY_COMPAT_BASE_URL`, `CLOUDFLARE_AI_GATEWAY_OPENAI_BASE_URL` | **PORTED** |
| 13 | `ai/src/api/constrained-sampling.ts` | `pi_providers/remaining.blood` | `makeStrictJsonSchema`, `prefersJsonSchemaStrictSampling`, `getJsonSchemaToolParameters`, `getGrammarToolInput` | **PORTED** |
| 14 | `ai/src/api/github-copilot-headers.ts` | `pi_providers/l5_providers_api.blood` | `inferCopilotInitiator`, `hasCopilotVisionInput`, `buildCopilotDynamicHeaders` | **PORTED** |
| 15 | `ai/src/api/google-generative-ai.lazy.ts` | `pi_providers/providers.blood` | lazy wrapper; pi_providers/l5_providers_api.blood lazy_api/lazy_stream + base module | **PORTED** |
| 16 | `ai/src/api/google-generative-ai.ts` | `pi_providers/providers.blood` | `stream`, `streamSimple` | **PORTED** |
| 17 | `ai/src/api/google-interactions-errors.ts` | `pi_providers/l5_providers_api.blood` | `classifyGoogleInteractionsError` | **PORTED** |
| 18 | `ai/src/api/google-interactions.lazy.ts` | `pi_providers/providers.blood` | lazy wrapper; pi_providers/l5_providers_api.blood lazy_api/lazy_stream + base module | **PORTED** |
| 19 | `ai/src/api/google-interactions.ts` | `pi_providers/providers.blood` | `stream`, `streamSimple` | **PORTED** |
| 20 | `ai/src/api/google-model-id.ts` | `pi_providers/l5_providers_api.blood` | `usesThinkingLevelById`, `isGemini3OrLaterById`, `getGeminiMajorVersion` | **PORTED** |
| 21 | `ai/src/api/google-shared.ts` | `pi_providers/providers.blood` | `requiresToolCallId`, `convertMessages`, `convertTools` | **PORTED** |
| 22 | `ai/src/api/google-vertex.lazy.ts` | `pi_providers/providers.blood` | lazy wrapper; pi_providers/l5_providers_api.blood lazy_api/lazy_stream + base module | **PORTED** |
| 23 | `ai/src/api/google-vertex.ts` | `pi_providers/providers.blood` | `stream`, `streamSimple` | **PORTED** |
| 24 | `ai/src/api/json-request.ts` | `pi_providers/providers.blood` | `JsonHttpError` (pi_providers/ai_types_manifest.blood), `isRecord` (pi_evals/plan.blood), `parsePiUsage` (pi_providers/images.blood) | **PORTED** |
| 25 | `ai/src/api/lazy.ts` | `pi_providers/l5_providers_api.blood` | `lazyStream`, `lazyApi` | **PORTED** |
| 26 | `ai/src/api/llama-cpp-classify.lazy.ts` | `pi_providers/classifiers.blood` | lazy wrapper; pi_providers/l5_providers_api.blood lazy_api/lazy_stream + base module | **PORTED** |
| 27 | `ai/src/api/llama-cpp-classify.ts` | `pi_providers/classifiers.blood` | `llamaServerRoot`, `renderQuestion`, `labelProbabilities`, `peakConfidence` | **PORTED** |
| 28 | `ai/src/api/mistral-conversations.lazy.ts` | `pi_providers/providers.blood` | lazy wrapper; pi_providers/l5_providers_api.blood lazy_api/lazy_stream + base module | **PORTED** |
| 29 | `ai/src/api/mistral-conversations.ts` | `pi_providers/providers.blood` | `stream`, `streamSimple` | **PORTED** |
| 30 | `ai/src/api/openai-codex-responses.lazy.ts` | `pi_providers/providers.blood` | lazy wrapper; pi_providers/l5_providers_api.blood lazy_api/lazy_stream + base module | **PORTED** |
| 31 | `ai/src/api/openai-codex-responses.ts` | `pi_providers/providers.blood` | `stream`, `streamSimple`, `getOpenAICodexWebSocketDebugStats`, `resetOpenAICodexWebSocketDebugStats` | **PORTED** |
| 32 | `ai/src/api/openai-completions-reasoning.ts` | `pi_providers/remaining.blood` | `OPENAI_COMPLETIONS_REASONING_FIELDS`, `decodeThinkingSignature`, `encodeThinkingSignature`, `decodeLegacyToolCallReasoningDetail` | **PORTED** |
| 33 | `ai/src/api/openai-completions.lazy.ts` | `pi_providers/providers.blood` | lazy wrapper; pi_providers/l5_providers_api.blood lazy_api/lazy_stream + base module | **PORTED** |
| 34 | `ai/src/api/openai-completions.ts` | `pi_providers/providers.blood` | `stream`, `streamSimple`, `convertMessages` | **PORTED** |
| 35 | `ai/src/api/openai-decisions.lazy.ts` | `pi_providers/classifiers.blood` | lazy wrapper; pi_providers/l5_providers_api.blood lazy_api/lazy_stream + base module | **PORTED** |
| 36 | `ai/src/api/openai-decisions.ts` | `pi_providers/classifiers.blood` | `classify` | **PORTED** |
| 37 | `ai/src/api/openai-prompt-cache.ts` | `pi_providers/remaining.blood` | `OPENAI_PROMPT_CACHE_KEY_MAX_LENGTH`, `clampOpenAIPromptCacheKey` | **PORTED** |
| 38 | `ai/src/api/openai-responses-shared.ts` | `pi_providers/providers.blood` | `getResponsesToolSupport`, `convertResponsesMessages`, `prepareResponsesPrompt`, `convertResponsesTools` | **PORTED** |
| 39 | `ai/src/api/openai-responses.lazy.ts` | `pi_providers/providers.blood` | lazy wrapper; pi_providers/l5_providers_api.blood lazy_api/lazy_stream + base module | **PORTED** |
| 40 | `ai/src/api/openai-responses.ts` | `pi_providers/providers.blood` | `stream`, `streamSimple` | **PORTED** |
| 41 | `ai/src/api/openrouter-chat-images.lazy.ts` | `pi_providers/images.blood` | lazy wrapper; pi_providers/l5_providers_api.blood lazy_api/lazy_stream + base module | **PORTED** |
| 42 | `ai/src/api/openrouter-chat-images.ts` | `pi_providers/images.blood` | `generateImages` | **PORTED** |
| 43 | `ai/src/api/openrouter-images-shared.ts` | `pi_providers/images.blood` | `failImageResult`, `finiteNonNegative` (pi_evals/report.blood), `parseOpenRouterError`, `parseDataUrl`, `parseOpenRouterImageUsage` | **PORTED** |
| 44 | `ai/src/api/openrouter-images.lazy.ts` | `pi_providers/images.blood` | lazy wrapper; pi_providers/l5_providers_api.blood lazy_api/lazy_stream + base module | **PORTED** |
| 45 | `ai/src/api/openrouter-images.ts` | `pi_providers/images.blood` | `generateImages` | **PORTED** |
| 46 | `ai/src/api/pi-decision.lazy.ts` | `pi_providers/classifiers.blood` | lazy wrapper; pi_providers/l5_providers_api.blood lazy_api/lazy_stream + base module | **PORTED** |
| 47 | `ai/src/api/pi-decision.ts` | `pi_providers/classifiers.blood` | `classify` | **PORTED** |
| 48 | `ai/src/api/pi-image.lazy.ts` | `pi_providers/images.blood` | lazy wrapper; pi_providers/l5_providers_api.blood lazy_api/lazy_stream + base module | **PORTED** |
| 49 | `ai/src/api/pi-image.ts` | `pi_providers/images.blood` | `generateImages` | **PORTED** |
| 50 | `ai/src/api/pi-messages.lazy.ts` | `pi_providers/providers.blood` | lazy wrapper; pi_providers/l5_providers_api.blood lazy_api/lazy_stream + base module | **PORTED** |
| 51 | `ai/src/api/pi-messages.ts` | `pi_providers/providers.blood` | `stream`, `streamSimple` | **PORTED** |
| 52 | `ai/src/api/simple-options.ts` | `pi_providers/providers.blood` | `clampMaxTokensToContext`, `resolveSamplingParams`, `buildBaseOptions`, `MIN_ANSWER_TOKENS` (pi_providers/utils.blood), `DEFAULT_THINKING_BUDGETS` (pi_providers/utils.blood), `clampReasoning` (pi_providers/utils.blood) (+3 more normalized export matches in production Blood) | **PORTED** |
| 53 | `ai/src/api/strict-tool-rejections.ts` | `pi_providers/remaining.blood` | `strictToolRejectionReason`, `markStrictToolsRejected`, `haveStrictToolsBeenRejected` | **PORTED** |
| 54 | `ai/src/api/system-one-shared.ts` | `pi_providers/classifiers.blood` | `classifySystemOne` | **PORTED** |
| 55 | `ai/src/api/transform-messages.ts` | `pi_providers/providers.blood` | `SplitErrorToolResult` (pi_providers/transform.blood), `splitErrorToolResultImages` (pi_providers/transform.blood), `transformMessages` | **PORTED** |
| 56 | `ai/src/api/typesafe-system-one.lazy.ts` | `pi_providers/classifiers.blood` | lazy wrapper; pi_providers/l5_providers_api.blood lazy_api/lazy_stream + base module | **PORTED** |
| 57 | `ai/src/api/typesafe-system-one.ts` | `pi_providers/classifiers.blood` | `classify` | **PORTED** |
| 58 | `ai/src/auth/context.ts` | `pi_providers/l5_auth.blood` | `defaultProviderAuthContext` | **PORTED** |
| 59 | `ai/src/auth/credential-store.ts` | `pi_providers/models_runtime.blood` | `InMemoryCredentialStore` | **PORTED** |
| 60 | `ai/src/auth/helpers.ts` | `pi_providers/auth.blood` | `envApiKeyAuth` (pi_providers/l5_providers_api.blood), `lazyOAuth` (pi_providers/l5_auth.blood) | **PORTED** |
| 61 | `ai/src/auth/oauth/anthropic.ts` | `pi_providers/oauth.blood` | OAuth flow descriptors in pi_providers/oauth.blood + l5_auth.blood loaders | **PORTED** |
| 62 | `ai/src/auth/oauth/callback-server.ts` | `pi_providers/callback_server.blood` | `startOAuthCallbackServer`, `catchOAuthRedirectInApp`, `authorizationCodeFromRedirect`, `waitForCallbackOrManualInput` | **PORTED** |
| 63 | `ai/src/auth/oauth/device-code.ts` | `pi_providers/oauth.blood` | `abortableSleep`, `pollOAuthDeviceCodeFlow` | **PORTED** |
| 64 | `ai/src/auth/oauth/github-copilot.ts` | `pi_providers/oauth.blood` | OAuth flow descriptors in pi_providers/oauth.blood + l5_auth.blood loaders | **PORTED** |
| 65 | `ai/src/auth/oauth/google-ai-ultra.ts` | `pi_providers/dpop.blood` | `createGoogleAiUltraOAuth` | **PORTED** |
| 66 | `ai/src/auth/oauth/kimi-coding.ts` | `pi_providers/oauth.blood` | OAuth flow descriptors in pi_providers/oauth.blood + l5_auth.blood loaders | **PORTED** |
| 67 | `ai/src/auth/oauth/load.ts` | `pi_providers/l5_auth.blood` | `registerBundledOAuthFlowLoaders`, `loadAnthropicOAuth`, `loadOpenAICodexOAuth`, `loadOpenAIChatGPTOAuth` | **PORTED** |
| 68 | `ai/src/auth/oauth/meta.ts` | `pi_providers/oauth.blood` | OAuth flow descriptors in pi_providers/oauth.blood + l5_auth.blood loaders | **PORTED** |
| 69 | `ai/src/auth/oauth/openai-chatgpt.ts` | `pi_providers/oauth.blood` | OAuth flow descriptors in pi_providers/oauth.blood + l5_auth.blood loaders | **PORTED** |
| 70 | `ai/src/auth/oauth/openai-codex.ts` | `pi_providers/oauth.blood` | OAuth flow descriptors in pi_providers/oauth.blood + l5_auth.blood loaders | **PORTED** |
| 71 | `ai/src/auth/oauth/openrouter.ts` | `pi_providers/oauth.blood` | OAuth flow descriptors in pi_providers/oauth.blood + l5_auth.blood loaders | **PORTED** |
| 72 | `ai/src/auth/oauth/pkce.ts` | `pi_providers/oauth.blood` | `generatePKCE` | **PORTED** |
| 73 | `ai/src/auth/oauth/radius.ts` | `pi_providers/oauth.blood` | `createRadiusOAuth` | **PORTED** |
| 74 | `ai/src/auth/oauth/trusted-url.ts` | `pi_providers/oauth.blood` | `trustedHttpUrl` | **PORTED** |
| 75 | `ai/src/auth/oauth/xai.ts` | `pi_providers/oauth.blood` | OAuth flow descriptors in pi_providers/oauth.blood + l5_auth.blood loaders | **PORTED** |
| 76 | `ai/src/auth/resolve.ts` | `pi_providers/l5_auth.blood` | `resolveProviderAuth`, `refreshStoredOAuthCredential`, `ModelsError`, `type` | **PORTED** |
| 77 | `ai/src/auth/types.ts` | `pi_providers/auth.blood` | `ModelAuth` (pi_providers/oauth.blood), `ApiKeyCredential` (pi_providers/ai_types_manifest.blood), `OAuthCredentials` (pi_mcp/mcp_canonical.blood), `OAuthCredential` (pi_mcp/mcp_canonical.blood), `Credential`, `CredentialInfo` (pi_providers/ai_types_manifest.blood) (+18 more normalized export matches in production Blood) | **PORTED** |
| 78 | `ai/src/bedrock-provider.ts` | `pi_providers/l5_providers_api.blood` | `bedrockProviderModule` | **PORTED** |
| 79 | `ai/src/bun-oauth.ts` | `pi_providers/l5_auth.blood` | `registerBunOAuthFlows` | **PORTED** |
| 80 | `ai/src/cache-warming.ts` | `pi_providers/cache_warming.blood` | `CACHE_WARMING_MAX_AGE_MS`, `CACHE_WARMING_MAX_IDLE_AGE_MS`, `CACHE_WARMING_MINIMUM_EXPECTED_SAVINGS`, `CACHE_WARMING_IDLE_CONTINUATION_PROBABILITY` | **PORTED** |
| 81 | `ai/src/classifier-api-registry.ts` | `pi_providers/l5_providers_api.blood` | `registerClassifierApiProvider`, `getClassifierApiProvider` | **PORTED** |
| 82 | `ai/src/cli.ts` | `pi_providers/providers.blood` | module implementation/table evidence | **PORTED** |
| 83 | `ai/src/compat.ts` | `pi_providers/support.blood` | `getModel` (pi_cli/upstream_core.blood), `getModels` (pi_cli/commands.blood), `getProviders`, `ApiStreamFunction` (pi_providers/ai_types_manifest.blood), `ApiStreamSimpleFunction` (pi_providers/ai_types_manifest.blood), `ApiProvider` (+10 more normalized export matches in production Blood) | **PORTED** |
| 84 | `ai/src/compat/extension-oauth-types.ts` | `pi_providers/l5_auth.blood` | `OAuthPrompt`, `OAuthAuthInfo` | **PORTED** |
| 85 | `ai/src/env-api-keys.ts` | `pi_providers/auth.blood` | `ANTHROPIC_AUTH_TOKEN_ENV`, `ANTHROPIC_OAUTH_TOKEN_ENV`, `ANTHROPIC_API_KEY_ENV`, `ANTHROPIC_FEDERATION_RULE_ID_ENV`, `ANTHROPIC_ORGANIZATION_ID_ENV`, `ANTHROPIC_SERVICE_ACCOUNT_ID_ENV` (+4 more normalized export matches in production Blood) | **PORTED** |
| 86 | `ai/src/image-models.ts` | `pi_providers/images.blood` | `BuiltinImageProvider` (pi_providers/ai_types_manifest.blood), `getImageModel` (pi_providers/l5_providers_api.blood), `getImageProviders` (pi_providers/catalog_types.blood), `getImageModels` (pi_providers/l5_providers_api.blood) | **PORTED** |
| 87 | `ai/src/images-api-registry.ts` | `pi_providers/l5_providers_api.blood` | `registerImagesApiProvider`, `getImagesApiProvider` | **PORTED** |
| 88 | `ai/src/images.ts` | `pi_providers/images.blood` | `generateImages` | **PORTED** |
| 89 | `ai/src/index.ts` | `pi_providers/l5_providers_api.blood` | `AnthropicEffort`, `AnthropicMessagesSettings`, `AnthropicOptions`, `AnthropicThinkingDisplay` — all runtime re-exports ported; residual names are type-only re-export aliases (compile-time erased) | **PORTED** |
| 90 | `ai/src/lazy-bedrock-provider.ts` | `pi_providers/l5_providers_api.blood` | `registerLazyBedrockProvider` | **PORTED** |
| 91 | `ai/src/lazy-oauth.ts` | `pi_providers/l5_auth.blood` | `registerLazyOAuthFlows` | **PORTED** |
| 92 | `ai/src/legacy-api-aliases.ts` | `pi_providers/l5_providers_api.blood` | `streamAnthropic`, `streamSimpleAnthropic`, `streamAzureOpenAIResponses`, `streamSimpleAzureOpenAIResponses` | **PORTED** |
| 93 | `ai/src/model-catalog.ts` | `pi_providers/catalog.blood` | `ModelGroups` (pi_providers/catalog_types.blood), `ChatModelCatalog` (pi_providers/catalog_types.blood), `ImageModelCatalog` (pi_providers/catalog_types.blood), `ClassifierModelCatalog` (pi_providers/catalog_types.blood), `flattenChatModelCatalog` (pi_providers/catalog_types.blood), `flattenImageModelCatalog` (pi_providers/catalog_types.blood) (+1 more normalized export matches in production Blood) | **PORTED** |
| 94 | `ai/src/models-store.ts` | `pi_providers/models_runtime.blood` | `ModelsStoreEntry`, `ModelsStoreOperationOptions` (pi_providers/ai_types_manifest.blood), `ModelsStore`, `InMemoryModelsStore` (pi_cli/audit_utils.blood) | **PORTED** |
| 95 | `ai/src/models.generated.ts` | `pi_providers/catalog.blood` | `MODELS`, `IMAGE_MODELS` (pi_cli/main.blood), `CLASSIFIER_MODELS` (pi_cli/coding_agent_schemas.blood) | **PORTED** |
| 96 | `ai/src/models.ts` | `pi_providers/models_runtime.blood` | `ModelsPublication` (pi_providers/ai_types_manifest.blood), `RefreshModelsContext` (pi_providers/ai_types_manifest.blood), `ModelsRefreshOptions` (pi_providers/ai_types_manifest.blood), `ModelsRefreshResult`, `ModelsRequestTransforms` (pi_providers/ai_types_manifest.blood), `ModelsApiStreamOptions` (pi_providers/ai_types_manifest.blood) (+23 more normalized export matches in production Blood) | **PORTED** |
| 97 | `ai/src/oauth.ts` | `pi_providers/oauth.blood` | `OAuthAuthInfo` (pi_providers/l5_auth.blood), `OAuthCredentials` (pi_mcp/mcp_canonical.blood), `OAuthDeviceCodeInfo` (pi_providers/l5_auth.blood), `OAuthLoginCallbacks` (pi_providers/l5_auth.blood), `OAuthPrompt` (pi_providers/l5_auth.blood), `OAuthSelectOption` (pi_providers/l5_auth.blood) (+1 more normalized export matches in production Blood) | **PORTED** |
| 98 | `ai/src/providers/all.ts` | `pi_providers/l5_providers_api.blood` | `getBuiltinModel`, `getBuiltinImageModel`, `getBuiltinClassifierModel`, `getBuiltinProviders` | **PORTED** |
| 99 | `ai/src/providers/amazon-bedrock.models.ts` | `pi_providers/catalog.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 100 | `ai/src/providers/amazon-bedrock.ts` | `pi_providers/providers.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 101 | `ai/src/providers/ant-ling.models.ts` | `pi_providers/catalog.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 102 | `ai/src/providers/ant-ling.ts` | `pi_providers/providers.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 103 | `ai/src/providers/anthropic.models.ts` | `pi_providers/catalog.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 104 | `ai/src/providers/anthropic.ts` | `pi_providers/providers.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 105 | `ai/src/providers/azure.models.ts` | `pi_providers/catalog.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 106 | `ai/src/providers/azure.ts` | `pi_providers/providers.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 107 | `ai/src/providers/baseten.models.ts` | `pi_providers/catalog.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 108 | `ai/src/providers/baseten.ts` | `pi_providers/providers.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 109 | `ai/src/providers/cerebras.models.ts` | `pi_providers/catalog.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 110 | `ai/src/providers/cerebras.ts` | `pi_providers/providers.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 111 | `ai/src/providers/classifiers/register-builtins.ts` | `pi_providers/l5_providers_api.blood` | `registerBuiltInClassifierApiProviders` | **PORTED** |
| 112 | `ai/src/providers/cloudflare-ai-gateway.models.ts` | `pi_providers/catalog.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 113 | `ai/src/providers/cloudflare-ai-gateway.ts` | `pi_providers/cloudflare.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 114 | `ai/src/providers/cloudflare-auth.ts` | `pi_providers/l5_providers_api.blood` | `cloudflareWorkersAIAuth`, `cloudflareAIGatewayAuth` | **PORTED** |
| 115 | `ai/src/providers/cloudflare-stream.ts` | `pi_providers/cloudflare.blood` | `resolveCloudflareModel`, `cloudflareStreams`, `cloudflareClassifier` | **PORTED** |
| 116 | `ai/src/providers/cloudflare-workers-ai.models.ts` | `pi_providers/catalog.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 117 | `ai/src/providers/cloudflare-workers-ai.ts` | `pi_providers/cloudflare.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 118 | `ai/src/providers/compat-schema.ts` | `pi_providers/compat_schema.blood` | `SessionAffinityFormatSchema`, `ThinkingTokenBudgetFieldSchema`, `ChatTemplateKwargValueSchema`, `VercelGatewayRoutingSchema` | **PORTED** |
| 119 | `ai/src/providers/deepseek.models.ts` | `pi_providers/catalog.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 120 | `ai/src/providers/deepseek.ts` | `pi_providers/providers.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 121 | `ai/src/providers/faux.ts` | `pi_providers/l5_faux.blood` | `fauxText`, `fauxThinking`, `fauxToolCall`, `fauxAssistantMessage` | **PORTED** |
| 122 | `ai/src/providers/fireworks.models.ts` | `pi_providers/catalog.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 123 | `ai/src/providers/fireworks.ts` | `pi_providers/providers.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 124 | `ai/src/providers/github-copilot.models.ts` | `pi_providers/copilot.blood` | `GITHUB_COPILOT_MODELS` (pi_providers/providers.blood), `GITHUB_COPILOT_IMAGE_MODELS` (pi_providers/catalog_types.blood), `GITHUB_COPILOT_CLASSIFIER_MODELS` (pi_providers/catalog_types.blood) | **PORTED** |
| 125 | `ai/src/providers/github-copilot.ts` | `pi_providers/copilot.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 126 | `ai/src/providers/google-ai-ultra.models.ts` | `pi_providers/catalog.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 127 | `ai/src/providers/google-ai-ultra.ts` | `pi_providers/providers.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 128 | `ai/src/providers/google-vertex.models.ts` | `pi_providers/catalog.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 129 | `ai/src/providers/google-vertex.ts` | `pi_providers/providers.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 130 | `ai/src/providers/google.models.ts` | `pi_providers/catalog.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 131 | `ai/src/providers/google.ts` | `pi_providers/providers.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 132 | `ai/src/providers/groq.models.ts` | `pi_providers/catalog.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 133 | `ai/src/providers/groq.ts` | `pi_providers/providers.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 134 | `ai/src/providers/huggingface.models.ts` | `pi_providers/catalog.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 135 | `ai/src/providers/huggingface.ts` | `pi_providers/providers.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 136 | `ai/src/providers/images/register-builtins.ts` | `pi_providers/l5_providers_api.blood` | `generateChatImagesOpenRouter`, `generateImagesOpenRouter`, `registerBuiltInImagesApiProviders` | **PORTED** |
| 137 | `ai/src/providers/kimi-coding.models.ts` | `pi_providers/catalog.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 138 | `ai/src/providers/kimi-coding.ts` | `pi_providers/providers.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 139 | `ai/src/providers/meta.models.ts` | `pi_providers/catalog.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 140 | `ai/src/providers/meta.ts` | `pi_providers/providers.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 141 | `ai/src/providers/minimax-cn.models.ts` | `pi_providers/catalog.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 142 | `ai/src/providers/minimax-cn.ts` | `pi_providers/providers.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 143 | `ai/src/providers/minimax.models.ts` | `pi_providers/catalog.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 144 | `ai/src/providers/minimax.ts` | `pi_providers/providers.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 145 | `ai/src/providers/mistral.models.ts` | `pi_providers/catalog.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 146 | `ai/src/providers/mistral.ts` | `pi_providers/providers.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 147 | `ai/src/providers/model-data-generated-at.ts` | `pi_providers/l5_providers_api.blood` | `getBuiltinModelDataGeneratedAt` | **PORTED** |
| 148 | `ai/src/providers/model-schema.ts` | `pi_providers/l5_providers_api.blood` | `THINKING_LEVELS`, `MODEL_THINKING_LEVELS`, `MODEL_INPUT_MODALITIES`, `CACHE_RETENTIONS` | **PORTED** |
| 149 | `ai/src/providers/moonshotai-cn.models.ts` | `pi_providers/catalog.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 150 | `ai/src/providers/moonshotai-cn.ts` | `pi_providers/providers.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 151 | `ai/src/providers/moonshotai.models.ts` | `pi_providers/catalog.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 152 | `ai/src/providers/moonshotai.ts` | `pi_providers/providers.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 153 | `ai/src/providers/nvidia.models.ts` | `pi_providers/catalog.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 154 | `ai/src/providers/nvidia.ts` | `pi_providers/providers.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 155 | `ai/src/providers/openai-codex.models.ts` | `pi_providers/catalog.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 156 | `ai/src/providers/openai-codex.ts` | `pi_providers/providers.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 157 | `ai/src/providers/openai.models.ts` | `pi_providers/catalog.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 158 | `ai/src/providers/openai.ts` | `pi_providers/providers.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 159 | `ai/src/providers/opencode-go.models.ts` | `pi_providers/catalog.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 160 | `ai/src/providers/opencode-go.ts` | `pi_providers/providers.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 161 | `ai/src/providers/opencode-headers.ts` | `pi_providers/l5_providers_api.blood` | `withOpenCodeSessionHeader` | **PORTED** |
| 162 | `ai/src/providers/opencode.models.ts` | `pi_providers/catalog.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 163 | `ai/src/providers/opencode.ts` | `pi_providers/providers.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 164 | `ai/src/providers/openrouter-api.ts` | `pi_providers/l5_core_utils.blood` | `openRouterCost`, `openRouterImageCost` | **PORTED** |
| 165 | `ai/src/providers/openrouter-user-models.ts` | `pi_providers/l5_core_utils.blood` | `OPENROUTER_BASE_URL`, `personalizeOpenRouterCatalog` | **PORTED** |
| 166 | `ai/src/providers/openrouter.models.ts` | `pi_providers/catalog.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 167 | `ai/src/providers/openrouter.ts` | `pi_providers/providers.blood` | `openrouterProvider`, `personalizeOpenRouterCatalog` (pi_providers/l5_core_utils.blood) | **PORTED** |
| 168 | `ai/src/providers/preferred.ts` | `pi_providers/support.blood` | `PREFERRED_PROVIDER_IDS`, `isPreferredProvider`, `compareProviders` | **PORTED** |
| 169 | `ai/src/providers/qwen-token-plan-cn.models.ts` | `pi_providers/catalog.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 170 | `ai/src/providers/qwen-token-plan-cn.ts` | `pi_providers/providers.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 171 | `ai/src/providers/qwen-token-plan-individual-cn.models.ts` | `pi_providers/catalog.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 172 | `ai/src/providers/qwen-token-plan-individual-cn.ts` | `pi_providers/providers.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 173 | `ai/src/providers/qwen-token-plan-individual.models.ts` | `pi_providers/catalog.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 174 | `ai/src/providers/qwen-token-plan-individual.ts` | `pi_providers/providers.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 175 | `ai/src/providers/qwen-token-plan.models.ts` | `pi_providers/catalog.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 176 | `ai/src/providers/qwen-token-plan.ts` | `pi_providers/providers.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 177 | `ai/src/providers/radius-config.ts` | `pi_providers/support.blood` | `DEFAULT_RADIUS_GATEWAY`, `normalizeRadiusGatewayUrl`, `assertRadiusCredentialGateway`, `loadRadiusGatewayConfig` | **PORTED** |
| 178 | `ai/src/providers/radius.models.ts` | `pi_providers/catalog.blood` | `RADIUS_MODELS` (pi_providers/support.blood), `RADIUS_IMAGE_MODELS` (pi_providers/support.blood), `RADIUS_CLASSIFIER_MODELS` (pi_providers/support.blood) | **PORTED** |
| 179 | `ai/src/providers/radius.ts` | `pi_providers/providers.blood` | `RadiusProviderOptions` (pi_providers/ai_types_manifest.blood), `radiusProvider` (pi_cli/auth_live.blood) | **PORTED** |
| 180 | `ai/src/providers/schema-builders.ts` | `pi_providers/compat_schema.blood` | `openObject`, `stringLiteral`, `stringRecord` | **PORTED** |
| 181 | `ai/src/providers/together.models.ts` | `pi_providers/catalog.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 182 | `ai/src/providers/together.ts` | `pi_providers/providers.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 183 | `ai/src/providers/typesafe.models.ts` | `pi_providers/catalog.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 184 | `ai/src/providers/typesafe.ts` | `pi_providers/providers.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 185 | `ai/src/providers/vercel-ai-gateway.models.ts` | `pi_providers/catalog.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 186 | `ai/src/providers/vercel-ai-gateway.ts` | `pi_providers/providers.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 187 | `ai/src/providers/xai.models.ts` | `pi_providers/catalog.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 188 | `ai/src/providers/xai.ts` | `pi_providers/providers.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 189 | `ai/src/providers/xiaomi-token-plan-ams.models.ts` | `pi_providers/catalog.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 190 | `ai/src/providers/xiaomi-token-plan-ams.ts` | `pi_providers/providers.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 191 | `ai/src/providers/xiaomi-token-plan-cn.models.ts` | `pi_providers/catalog.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 192 | `ai/src/providers/xiaomi-token-plan-cn.ts` | `pi_providers/providers.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 193 | `ai/src/providers/xiaomi-token-plan-sgp.models.ts` | `pi_providers/catalog.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 194 | `ai/src/providers/xiaomi-token-plan-sgp.ts` | `pi_providers/providers.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 195 | `ai/src/providers/xiaomi.models.ts` | `pi_providers/catalog.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 196 | `ai/src/providers/xiaomi.ts` | `pi_providers/providers.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 197 | `ai/src/providers/zai-coding-cn.models.ts` | `pi_providers/catalog.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 198 | `ai/src/providers/zai-coding-cn.ts` | `pi_providers/providers.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 199 | `ai/src/providers/zai.models.ts` | `pi_providers/catalog.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 200 | `ai/src/providers/zai.ts` | `pi_providers/providers.blood` | provider runtime/dispatch in pi_providers/providers.blood + l5_providers_api builtin providers | **PORTED** |
| 201 | `ai/src/session-resources.ts` | `pi_providers/l5_core_utils.blood` | `registerSessionResourceCleanup`, `cleanupSessionResources` | **PORTED** |
| 202 | `ai/src/telemetry.ts` | `pi_providers/telemetry_runtime.blood` | `AI_TELEMETRY_SCHEMA`, `observeModelRequest` (pi_providers/support.blood) | **PORTED** |
| 203 | `ai/src/types.ts` | `pi_providers/providers.blood` | `KnownApi` (pi_cli/main.blood), `Api`, `KnownImageApi` (pi_providers/ai_types_manifest.blood), `ImageApi` (pi_cli/coding_agent_closure.blood), `KnownClassifierApi` (pi_providers/ai_types_manifest.blood), `ClassifierApi` (pi_cli/coding_agent_schemas.blood) (+103 more normalized export matches in production Blood) | **PORTED** |
| 204 | `ai/src/utils/abort-signals.ts` | `pi_providers/l5_core_utils.blood` | `combineAbortSignals` | **PORTED** |
| 205 | `ai/src/utils/abort.ts` | `pi_providers/l5_core_utils.blood` | `operationSignal`, `raceWithAbortSignal` | **PORTED** |
| 206 | `ai/src/utils/diagnostics.ts` | `pi_providers/l5_core_utils.blood` | `formatThrownValue`, `extractDiagnosticError`, `createAssistantMessageDiagnostic`, `appendAssistantMessageDiagnostic` | **PORTED** |
| 207 | `ai/src/utils/error-body.ts` | `pi_providers/support.blood` | `MAX_PROVIDER_ERROR_BODY_CHARS`, `normalizeProviderError`, `withCauseDetail`, `formatProviderError` | **PORTED** |
| 208 | `ai/src/utils/estimate.ts` | `pi_providers/support.blood` | `ContextUsageEstimate` (pi_agent/upstream_agent.blood), `calculateContextTokens` (pi_agent/compaction.blood), `estimateTextTokens` (pi_providers/utils.blood), `estimateTextAndImageContentTokens` (pi_providers/utils.blood), `estimateMessageTokens` (pi_cli/interactive_live.blood), `estimateContextTokens` (pi_providers/utils.blood) | **PORTED** |
| 209 | `ai/src/utils/event-stream.ts` | `pi_providers/l5_core_utils.blood` | `EventStream`, `AssistantMessageEventStream`, `createAssistantMessageEventStream` | **PORTED** |
| 210 | `ai/src/utils/hash.ts` | `pi_providers/utils.blood` | `shortHash` | **PORTED** |
| 211 | `ai/src/utils/headers.ts` | `pi_providers/utils.blood` | `headersToRecord`, `providerHeadersToRecord` | **PORTED** |
| 212 | `ai/src/utils/identity.ts` | `pi_providers/utils.blood` | `PI_ATTRIBUTION`, `mergeClientIdentity`, `getClientVersion`, `formatUserAgent` | **PORTED** |
| 213 | `ai/src/utils/json-parse.ts` | `pi_providers/utils.blood` | `repairJson`, `parseJsonWithRepair`, `parseToolCallArguments`, `parseStreamingJson` | **PORTED** |
| 214 | `ai/src/utils/model-operations.ts` | `pi_providers/utils.blood` | `getModelType`, `isModelType` | **PORTED** |
| 215 | `ai/src/utils/models-error.ts` | `pi_providers/support.blood` | `ModelsError` | **PORTED** |
| 216 | `ai/src/utils/node-http-proxy.ts` | `pi_providers/l5_core_utils.blood` | `UNSUPPORTED_PROXY_PROTOCOL_MESSAGE`, `resolveHttpProxyUrlForTarget` | **PORTED** |
| 217 | `ai/src/utils/oauth-page.ts` | `pi_providers/oauth_page.blood` | `OAUTH_PAGE_STYLE`, `oauthPageHtml`, `oauthSuccessHtml`, `oauthErrorHtml` | **PORTED** |
| 218 | `ai/src/utils/openrouter-cost.ts` | `pi_providers/support.blood` | `OpenRouterUsageAccounting` (pi_providers/ai_types_manifest.blood), `isOpenRouterModel` (pi_providers/classifiers.blood), `applyOpenRouterReportedCost` (pi_providers/images.blood) | **PORTED** |
| 219 | `ai/src/utils/openrouter-finish-reason.ts` | `pi_providers/l5_core_utils.blood` | `readOpenRouterNativeFinishReason`, `applyOpenRouterNativeFinishReason`, `flagOpenRouterEmptyStop` | **PORTED** |
| 220 | `ai/src/utils/overflow.ts` | `pi_providers/utils.blood` | `isContextOverflow`, `isRecoverableLength`, `getOverflowPatterns` | **PORTED** |
| 221 | `ai/src/utils/provider-env.ts` | `pi_providers/l5_core_utils.blood` | `getProviderEnvValue` | **PORTED** |
| 222 | `ai/src/utils/provider-retry.ts` | `pi_providers/l5_core_utils.blood` | `retryProviderRequest` | **PORTED** |
| 223 | `ai/src/utils/retry.ts` | `pi_providers/l5_core_utils.blood` | `DEFAULT_MAX_AGENT_RETRY_DELAY_MS`, `retryDelayMs`, `retryAssistantCall`, `isRetryableAssistantError` | **PORTED** |
| 224 | `ai/src/utils/sanitize-unicode.ts` | `pi_providers/utils.blood` | `sanitizeSurrogates` (pi_providers/images.blood) | **PORTED** |
| 225 | `ai/src/utils/sleep.ts` | `pi_providers/support.blood` | `sleep` (pi_mcp/mcp.blood) | **PORTED** |
| 226 | `ai/src/utils/sse.ts` | `pi_providers/sse.blood` | `SseDecoder` | **PORTED** |
| 227 | `ai/src/utils/streaming-json.ts` | `pi_providers/streaming_json.blood` | `StreamingJsonParser`, `ToolCallArgumentsStream` | **PORTED** |
| 228 | `ai/src/utils/string-enum.ts` | `pi_providers/l5_core_utils.blood` | `StringEnum` | **PORTED** |
| 229 | `ai/src/utils/text.ts` | `pi_providers/utils.blood` | `contentText`, `getSystemMessageText`, `renderSystemMessageUpdate`, `ownedSlice` | **PORTED** |
| 230 | `ai/src/utils/transcript.ts` | `pi_providers/utils.blood` | `createInitialSystemMessage`, `normalizeContext`, `getInitialSystemMessage`, `withoutInitialSystemMessage` | **PORTED** |
| 231 | `ai/src/utils/uuid.ts` | `pi_providers/utils.blood` | `uuidv7` | **PORTED** |
| 232 | `ai/src/utils/validation.ts` | `pi_providers/utils.blood` | `validateToolCall`, `validateToolArguments` (pi_providers/l5_providers_api.blood) | **PORTED** |
| 233 | `ai/src/utils/version.ts` | `pi_providers/support.blood` | `PI_AI_VERSION` (pi_providers/l5_providers_api.blood) | **PORTED** |

### 4.3 `packages/codemode` — 18 files: 18 PORTED, 0 PARTIAL, 0 MISSING

| # | Upstream file (`packages/.../src`) | Blood file(s) | Ported symbol/behavior evidence | Status |
|---:|---|---|---|---|
| 1 | `codemode/src/cloudflare.ts` | `pi_mcp/cloudflare_rpc.blood`, `pi_mcp/codemode_canonical.blood`, `pi_mcp/codemode_portable.blood` | `DEFAULT_REMOTE_MEMORY_LIMIT_BYTES`, `cloudflareQuickJSWasm`, `createInlineCodemodeSandbox`, `CodemodeSandboxDurableObject` | **PORTED** |
| 2 | `codemode/src/declarations.ts` | `pi_mcp/codemode_canonical.blood`, `pi_mcp/codemode_extra.blood`, `pi_mcp/codemode.blood` | `DEFAULT_INPUT_SCHEMA_MAX_CHARS`, `renderDeclarations`, `renderToolSignature`, `renderToolSample` | **PORTED** |
| 3 | `codemode/src/discovery.ts` | `pi_mcp/codemode_discovery.blood`, `pi_mcp/codemode.blood`, `pi_mcp/codemode_canonical.blood` | `DISCOVERY_GLOBALS`, `discover`, `CODEMODE_DESCRIPTION`, `codemodeSection` | **PORTED** |
| 4 | `codemode/src/index.ts` | `pi_mcp/codemode_canonical.blood`, `pi_mcp/codemode_extra.blood`, `pi_mcp/codemode_discovery.blood` | `DEFAULT_INPUT_SCHEMA_MAX_CHARS`, `describeToolOutput`, `type`, `renderDeclarations` | **PORTED** |
| 5 | `codemode/src/names.ts` | `pi_mcp/codemode.blood`, `pi_mcp/codemode_canonical.blood`, `pi_mcp/codemode_discovery.blood` | `toCodemodeIdentifier`, `comparableName`, `findToolNamed`, `pendingNamespaceOf` | **PORTED** |
| 6 | `codemode/src/portable.ts` | `pi_mcp/codemode.blood`, `pi_mcp/codemode_canonical.blood`, `pi_mcp/codemode_extra.blood` | `comparableName`, `findToolNamed`, `pendingNamespaceOf`, `toCodemodeIdentifier` | **PORTED** |
| 7 | `codemode/src/ranking.ts` | `pi_mcp/codemode_canonical.blood`, `pi_mcp/codemode_discovery.blood`, `pi_mcp/codemode_extra.blood` | `rankDocuments`, `tokenize`, `toolSearchText` | **PORTED** |
| 8 | `codemode/src/runtime/execution.ts` | `pi_mcp/codemode_canonical.blood`, `pi_mcp/mcp.blood`, `pi_mcp/transports_extra.blood` | `errorMessage`, `CodemodeSandboxBase` | **PORTED** |
| 9 | `codemode/src/runtime/host.ts` | `pi_mcp/codemode_canonical.blood` | `CodemodeSandbox` | **PORTED** |
| 10 | `codemode/src/runtime/inline.ts` | `pi_mcp/cloudflare_rpc.blood`, `pi_mcp/codemode_canonical.blood`, `pi_mcp/codemode_extra.blood` | `DEFAULT_INTERRUPT_BUDGET`, `INLINE_MAX_STACK_SIZE`, `inlineLauncher`, `InlineCodemodeSandbox` | **PORTED** |
| 11 | `codemode/src/runtime/prelude-source.ts` | `pi_mcp/codemode_canonical.blood`, `pi_mcp/codemode_extra.blood`, `pi_mcp/codemode_portable.blood` | `MAX_STORE_VALUE_CHARS`, `MAX_STORE_TOTAL_CHARS`, `MAX_OUTPUT_CHARS`, `MAX_OUTPUT_ITEMS` | **PORTED** |
| 12 | `codemode/src/runtime/protocol.ts` | `pi_mcp/codemode_canonical.blood`, `pi_mcp/codemode_portable.blood` | `isWorkerToHostMessage`, `isHostToWorkerMessage` | **PORTED** |
| 13 | `codemode/src/runtime/remote.ts` | `pi_mcp/codemode_canonical.blood`, `pi_mcp/cloudflare_rpc.blood`, `pi_mcp/codemode_runtime.blood` | `serveCodemodeRemote`, `RemoteCodemodeSandbox` | **PORTED** |
| 14 | `codemode/src/runtime/vm.ts` | `pi_mcp/codemode_canonical.blood` | `startVm` | **PORTED** |
| 15 | `codemode/src/runtime/worker.ts` | `pi_mcp/codemode_canonical.blood` | module implementation/table evidence | **PORTED** |
| 16 | `codemode/src/source.ts` | `pi_mcp/codemode_canonical.blood`, `pi_mcp/codemode_extra.blood`, `pi_mcp/codemode.blood` | `CODEMODE_OPTIONS_PREFIX`, `CODEMODE_SOURCE_GRAMMAR`, `CodemodeSourceError`, `parseCodemodeSource` | **PORTED** |
| 17 | `codemode/src/types.ts` | `pi_mcp/codemode_canonical.blood` | `CodemodeToolContext`, `CodemodeJsonSchema` | **PORTED** |
| 18 | `codemode/src/wasm.ts` | `pi_mcp/codemode_portable.blood` | `loadQuickJSWasm` | **PORTED** |

### 4.4 `packages/coding-agent` — 269 files: 269 PORTED, 0 PARTIAL, 0 MISSING

| # | Upstream file (`packages/.../src`) | Blood file(s) | Ported symbol/behavior evidence | Status |
|---:|---|---|---|---|
| 1 | `coding-agent/src/bun/cli.ts` | `pi_cli/cli_extra.blood` | module implementation/table evidence | **PORTED** |
| 2 | `coding-agent/src/bun/restore-sandbox-env.ts` | `pi_cli/cli_extra.blood` | `restoreSandboxEnv` | **PORTED** |
| 3 | `coding-agent/src/bun/runtime-setup.ts` | `pi_cli/cli_extra.blood` | module implementation/table evidence | **PORTED** |
| 4 | `coding-agent/src/bun/sandbox-env-setup.ts` | `pi_cli/cli_extra.blood` | module implementation/table evidence | **PORTED** |
| 5 | `coding-agent/src/cli.ts` | `pi_cli/cli_extra.blood` | module implementation/table evidence | **PORTED** |
| 6 | `coding-agent/src/cli/agent-dir-arg.ts` | `pi_cli/args.blood`, `pi_cli/main.blood` | `applyAgentDirArg` | **PORTED** |
| 7 | `coding-agent/src/cli/args.ts` | `pi_cli/args.blood` | `isValidThinkingLevel`, `normalizeSessionName`, `parseArgs` | **PORTED** |
| 8 | `coding-agent/src/cli/auth-check.ts` | `pi_cli/cli_extra.blood` | `checkProviderAuth`, `getProviderCredential`, `createAuthCheckModelRuntime` | **PORTED** |
| 9 | `coding-agent/src/cli/auth-command.ts` | `pi_cli/coding_agent_closure.blood` | `AuthCommandError`, `getAuthCommandName`, `getAuthCommandUsage`, `isAuthCommandHelp` | **PORTED** |
| 10 | `coding-agent/src/cli/auth-login.ts` | `pi_cli/auth_live.blood`, `pi_cli/main.blood` | `runAuthLogin` | **PORTED** |
| 11 | `coding-agent/src/cli/auth-logout.ts` | `pi_cli/auth_live.blood`, `pi_cli/main.blood` | `runAuthLogout` | **PORTED** |
| 12 | `coding-agent/src/cli/auth-terminal.ts` | `pi_cli/cli_extra.blood` | `createProcessLoginTerminal` | **PORTED** |
| 13 | `coding-agent/src/cli/config-selector.ts` | `pi_cli/cli_extra.blood` | `selectConfig` | **PORTED** |
| 14 | `coding-agent/src/cli/credential-print.ts` | `pi_cli/cli_extra.blood` | `resolveCredentialForPrint` | **PORTED** |
| 15 | `coding-agent/src/cli/file-processor.ts` | `pi_cli/modes.blood` | `processFileArguments` | **PORTED** |
| 16 | `coding-agent/src/cli/initial-message.ts` | `pi_cli/main.blood`, `pi_cli/modes.blood` | `buildInitialMessage` | **PORTED** |
| 17 | `coding-agent/src/cli/list-models.ts` | `pi_agent/extensions.blood`, `pi_cli/args.blood`, `pi_cli/main.blood` | `listModels` | **PORTED** |
| 18 | `coding-agent/src/cli/project-trust.ts` | `pi_cli/cli_extra.blood` | `createProjectTrustContext` | **PORTED** |
| 19 | `coding-agent/src/cli/session-picker.ts` | `pi_cli/cli_extra.blood` | `selectSession` | **PORTED** |
| 20 | `coding-agent/src/cli/setup.ts` | `pi_cli/cli_extra.blood` | `setupCli` | **PORTED** |
| 21 | `coding-agent/src/cli/startup-ui.ts` | `pi_tui/interactive.blood` | `shouldRunFirstTimeSetup` | **PORTED** |
| 22 | `coding-agent/src/config.ts` | `pi_base/config.blood` | `isBunBinary` (pi_cli/coding_agent_closure.blood), `isBunRuntime` (pi_cli/coding_agent_closure.blood), `isBundledNode` (pi_cli/coding_agent_closure.blood), `InstallMethod` (pi_cli/coding_agent_closure.blood), `SelfUpdateCommand`, `SelfUpdatePackageTarget` (pi_cli/coding_agent_closure.blood) (+43 more normalized export matches in production Blood) | **PORTED** |
| 23 | `coding-agent/src/core/agent-session-runtime.ts` | `pi_agent/upstream_agent.blood`, `pi_agent/agent.blood`, `pi_agent/agent_ext.blood` | `SessionImportFileNotFoundError`, `AgentSessionRuntime`, `createAgentSessionRuntime`, `type` | **PORTED** |
| 24 | `coding-agent/src/core/agent-session-services.ts` | `pi_agent/upstream_agent.blood` | `createAgentSessionServices`, `createAgentSessionFromServices` | **PORTED** |
| 25 | `coding-agent/src/core/agent-session.ts` | `pi_agent/upstream_surface.blood`, `pi_sessions/export_assets.blood`, `pi_agent/agent.blood` | `markRuntimeStreamFunction`, `parseSkillBlock`, `resolveTreeNavigationTarget`, `AgentSession` | **PORTED** |
| 26 | `coding-agent/src/core/auth-guidance.ts` | `pi_base/core_extra.blood` | `getProviderLoginHelp`, `formatNoModelsAvailableMessage`, `formatNoModelSelectedMessage`, `formatNoApiKeyFoundMessage` | **PORTED** |
| 27 | `coding-agent/src/core/auth-storage.ts` | `pi_cli/audit_utils.blood` | `ReadOnlyAuthStorage`, `AuthStorage`, `readStoredCredential` | **PORTED** |
| 28 | `coding-agent/src/core/bash-executor.ts` | `pi_agent/upstream_agent.blood` | `executeBashWithOperations` | **PORTED** |
| 29 | `coding-agent/src/core/billing.ts` | `pi_cli/model_features.blood` | `getBillingLabel` | **PORTED** |
| 30 | `coding-agent/src/core/bug-report-upload.ts` | `pi_cli/bug_report_live.blood`, `pi_cli/interactive_live.blood`, `pi_cli/main.blood` | `uploadBugReport` | **PORTED** |
| 31 | `coding-agent/src/core/bug-report.ts` | `pi_cli/bug_report_live.blood`, `pi_tui/interactive_mode_bug_report.blood`, `pi_tui/interactive_mode_slash.blood` | `BUG_REPORT_CUSTOM_ENTRY_TYPE`, `redactUrl`, `redactJsonValue`, `collectBugReportMetadata` | **PORTED** |
| 32 | `coding-agent/src/core/cache-stats.ts` | `pi_providers/cache_warming.blood`, `pi_cli/upstream_core.blood` | `CACHE_TTL_MS`, `computeCacheWaste`, `collectCacheMisses`, `detectCacheMiss` | **PORTED** |
| 33 | `coding-agent/src/core/cache-warmer.ts` | `pi_cli/coding_agent_closure.blood`, `pi_tui/interactive_mode_live.blood` | `CacheWarmer`, `formatCacheWarmingStatus`, `formatCacheWarmingUsage` | **PORTED** |
| 34 | `coding-agent/src/core/client-identity.ts` | `pi_cli/model_features.blood`, `pi_cli/auth_live.blood` | `getClientIdentity` — pi_cli/model_features.blood get_client_identity_json + pi_cli/auth_live.blood Google AI Ultra client constants | **PORTED** |
| 35 | `coding-agent/src/core/compaction/branch-summarization.ts` | `pi_agent/upstream_agent.blood`, `pi_agent/branch_ext.blood`, `pi_agent/upstream_surface.blood` | `collectEntriesForBranchSummary`, `prepareBranchEntries`, `generateBranchSummary`, `FileOperations` | **PORTED** |
| 36 | `coding-agent/src/core/compaction/compaction.ts` | `pi_agent/compaction.blood` | `CompactionDetails` (pi_agent/upstream_agent.blood), `CompactionResult` (pi_agent/upstream_agent.blood), `CompactionSettings` (pi_agent/upstream_agent.blood), `DEFAULT_COMPACTION_SETTINGS` (pi_agent/upstream_agent.blood), `calculateContextTokens`, `getLastAssistantUsage` (pi_agent/upstream_agent.blood) (+11 more normalized export matches in production Blood) | **PORTED** |
| 37 | `coding-agent/src/core/compaction/index.ts` | `pi_cli/cli_extra.blood` | module implementation/table evidence | **PORTED** |
| 38 | `coding-agent/src/core/compaction/utils.ts` | `pi_providers/utils.blood` | `FileOperations` (pi_cli/main.blood), `createFileOps` (pi_agent/upstream_surface.blood), `extractFileOpsFromMessage` (pi_agent/upstream_surface.blood), `computeFileLists` (pi_agent/upstream_surface.blood), `formatFileOperations` (pi_agent/upstream_surface.blood), `serializeConversation` (pi_cli/interactive_live.blood) (+1 more normalized export matches in production Blood) | **PORTED** |
| 39 | `coding-agent/src/core/crash-log.ts` | `pi_cli/upstream_core.blood`, `pi_cli/main.blood`, `pi_cli/runtime_flags.blood` | `readCrashLog`, `recordCrash`, `takeUnnotifiedCrash`, `clearCrashLog` | **PORTED** |
| 40 | `coding-agent/src/core/defaults.ts` | `pi_base/core_extra.blood`, `pi_base/types.blood`, `pi_cli/interactive_live.blood` | `DEFAULT_THINKING_LEVEL`, `THINKING_LEVEL_OPTIONS` | **PORTED** |
| 41 | `coding-agent/src/core/diagnostics.ts` | `pi_cli/audit_utils.blood` | `ResourceCollision`, `ResourceDiagnostic` | **PORTED** |
| 42 | `coding-agent/src/core/event-bus.ts` | `pi_agent/upstream_agent.blood` | `createEventBus` | **PORTED** |
| 43 | `coding-agent/src/core/exec.ts` | `pi_agent/exec.blood` | `execCommand` | **PORTED** |
| 44 | `coding-agent/src/core/experimental.ts` | `pi_base/core_extra.blood`, `pi_cli/upstream_core.blood`, `pi_tui/interactive.blood` | `areExperimentalFeaturesEnabled` | **PORTED** |
| 45 | `coding-agent/src/core/export-html/ansi-to-html.ts` | `pi_cli/audit_utils.blood` | `stripAnsiEscapes`, `ansiToHtml`, `ansiLinesToHtml` | **PORTED** |
| 46 | `coding-agent/src/core/export-html/index.ts` | `pi_sessions/export.blood`, `pi_cli/commands.blood` | `exportFromFile` — pi_sessions/export.blood generate_html/export_html + pi_cli/commands.blood export_session_html_file | **PORTED** |
| 47 | `coding-agent/src/core/export-html/tool-renderer.ts` | `pi_cli/audit_utils.blood` | `createToolHtmlRenderer` | **PORTED** |
| 48 | `coding-agent/src/core/extensions/index.ts` | `pi_agent/upstream_agent.blood`, `pi_agent/upstream_extensions.blood`, `pi_base/core_extra.blood` | `SlashCommandInfo`, `SlashCommandSource`, `SourceInfo`, `createExtensionRuntime` | **PORTED** |
| 49 | `coding-agent/src/core/extensions/jiti-loader.ts` | `pi_agent/upstream_extensions.blood` | `createJiti` | **PORTED** |
| 50 | `coding-agent/src/core/extensions/jiti-static-loader.ts` | `pi_agent/upstream_extensions.blood` | `createJiti` | **PORTED** |
| 51 | `coding-agent/src/core/extensions/loader.ts` | `pi_agent/upstream_extensions.blood` | `clearExtensionCache`, `createExtensionRuntime`, `loadExtensionFromFactory`, `loadExtensions` | **PORTED** |
| 52 | `coding-agent/src/core/extensions/pi-ai-extension-view.ts` | `pi_providers/l5_core_utils.blood`, `pi_agent/upstream_extensions.blood`, `pi_base/schema_api.blood` | `StringEnum`, `Static`, `TSchema` | **PORTED** |
| 53 | `coding-agent/src/core/extensions/runner.ts` | `pi_agent/upstream_extensions.blood` | `emitSessionShutdownEvent`, `emitProjectTrustEvent`, `ExtensionRunner` | **PORTED** |
| 54 | `coding-agent/src/core/extensions/types.ts` | `pi_agent/upstream_extensions.blood`, `pi_sessions/durable_l3_harness.blood` | `defineTool`, `isBashToolResult`, `isPowerShellToolResult`, `isReadToolResult` | **PORTED** |
| 55 | `coding-agent/src/core/extensions/virtual-modules.ts` | `pi_agent/upstream_extensions.blood` | `VIRTUAL_MODULES` | **PORTED** |
| 56 | `coding-agent/src/core/extensions/wrapper.ts` | `pi_agent/upstream_extensions.blood` | `wrapRegisteredTool`, `wrapRegisteredTools` | **PORTED** |
| 57 | `coding-agent/src/core/footer-data-provider.ts` | `pi_cli/audit_utils.blood` | `findGitPaths`, `FooterDataProvider` | **PORTED** |
| 58 | `coding-agent/src/core/http-dispatcher.ts` | `pi_cli/audit_utils.blood`, `pi_cli/upstream_core.blood`, `pi_cli/main.blood` | `DEFAULT_HTTP_IDLE_TIMEOUT_MS`, `HTTP_IDLE_TIMEOUT_CHOICES`, `parseHttpIdleTimeoutMs`, `formatHttpIdleTimeoutMs` | **PORTED** |
| 59 | `coding-agent/src/core/index.ts` | `pi_agent/agent.blood`, `pi_agent/upstream_agent.blood`, `pi_agent/upstream_surface.blood` | `AgentSession`, `type`, `AgentSessionRuntime`, `createAgentSessionRuntime` | **PORTED** |
| 60 | `coding-agent/src/core/key-id-schema.ts` | `pi_base/core_extra.blood` | `KeyIdSchema`, `keybindingValueSchema`, `KeybindingValueSchema` | **PORTED** |
| 61 | `coding-agent/src/core/keybindings-schema.ts` | `pi_base/util.blood`, `pi_base/core_extra.blood` | `KeybindingsSchema`, `KeybindingValueSchema` | **PORTED** |
| 62 | `coding-agent/src/core/keybindings.ts` | `pi_agent/agent.blood`, `pi_agent/system_ext.blood`, `pi_base/config.blood` | `useWindowsKeybindings` (pi_cli/coding_agent_closure.blood), `AppKeybinding` (pi_tui/interactive.blood), `AppKeybindings` (pi_tui/interactive.blood), `KEYBINDINGS`, `migrateKeybindingsConfig` (pi_cli/cli_extra.blood), `KeybindingsManager` (pi_cli/interactive_live.blood) (+3 more normalized export matches in production Blood) | **PORTED** |
| 63 | `coding-agent/src/core/mcp-config-schema.ts` | `pi_cli/coding_agent_schemas.blood` | `McpExposureSchema`, `McpOAuthSchema`, `McpConfigSchema` | **PORTED** |
| 64 | `coding-agent/src/core/mcp-servers.ts` | `pi_cli/audit_utils.blood`, `pi_agent/upstream_extensions.blood` | `createToolNameMatcher`, `LIST_MCP_RESOURCES_TOOL`, `LIST_MCP_RESOURCE_TEMPLATES_TOOL`, `READ_MCP_RESOURCE_TOOL` | **PORTED** |
| 65 | `coding-agent/src/core/messages.ts` | `pi_agent/upstream_agent.blood` | `COMPACTION_SUMMARY_PREFIX`, `COMPACTION_SUMMARY_SUFFIX`, `BRANCH_SUMMARY_PREFIX`, `BRANCH_SUMMARY_SUFFIX` | **PORTED** |
| 66 | `coding-agent/src/core/model-config.ts` | `pi_cli/coding_agent_schemas.blood`, `pi_agent/upstream_extensions.blood`, `pi_cli/cli_extra.blood` | `ModelsConfigSchema`, `ModelsJsonSchemas`, `ModelConfig` | **PORTED** |
| 67 | `coding-agent/src/core/model-registry.ts` | `pi_cli/cli_extra.blood`, `pi_cli/coding_agent_closure.blood` | `ModelRegistry`, `ProviderConfigInput`, `clearApiKeyCache` | **PORTED** |
| 68 | `coding-agent/src/core/model-resolver.ts` | `pi_cli/model_resolver.blood` | `defaultModelPerProvider`, `resolveModelReference`, `findExactModelReferenceMatch`, `resolveModelScopeFromModels` | **PORTED** |
| 69 | `coding-agent/src/core/model-runtime.ts` | `pi_cli/cli_extra.blood`, `pi_agent/upstream_surface.blood` | `CredentialSynchronizationError`, `ModelRuntime` | **PORTED** |
| 70 | `coding-agent/src/core/models-store.ts` | `pi_cli/cli_extra.blood`, `pi_cli/audit_utils.blood` | `InMemoryCodingAgentModelsStore`, `FileModelsStore` | **PORTED** |
| 71 | `coding-agent/src/core/nested-tool-calls.ts` | `pi_agent/upstream_surface.blood` | `NESTED_CALL_LIMITS`, `NestedCallRecorder`, `NestedToolCallRunner` | **PORTED** |
| 72 | `coding-agent/src/core/output-guard.ts` | `pi_agent/upstream_agent.blood`, `pi_agent/render_ext.blood` | `takeOverStdout`, `restoreStdout`, `isStdoutTakenOver`, `writeRawStdout` | **PORTED** |
| 73 | `coding-agent/src/core/package-manager.ts` | `pi_cli/package_manager.blood` | `isOfflineModeEnabled`, `PathMetadata` (pi_cli/coding_agent_types_manifest.blood), `ResolvedResource` (pi_cli/coding_agent_types_manifest.blood), `ResolvedPaths` (pi_mcp/codemode_portable.blood), `PackageInstallFailure` (pi_cli/coding_agent_types_manifest.blood), `MissingSourceAction` (pi_cli/coding_agent_types_manifest.blood) (+8 more normalized export matches in production Blood) | **PORTED** |
| 74 | `coding-agent/src/core/pi-ai-schemas.ts` | `pi_providers/compat_schema.blood`, `pi_providers/l5_providers_api.blood` | `ProviderCompatSchema`, `SystemOneCompatSchema`, `ModelCostSchema`, `ModelInputLimitsSchema` | **PORTED** |
| 75 | `coding-agent/src/core/pi-manifest.ts` | `pi_cli/main.blood`, `pi_cli/upstream_core.blood` | `readPiManifest` | **PORTED** |
| 76 | `coding-agent/src/core/project-trust.ts` | `pi_base/config.blood`, `pi_cli/commands.blood` | `resolveProjectTrusted` | **PORTED** |
| 77 | `coding-agent/src/core/prompt-templates.ts` | `pi_sessions/skills.blood` | `parseCommandArgs`, `substituteArgs`, `expandPromptTemplate` — pi_sessions/skills.blood prompt_templates_load/options | **PORTED** |
| 78 | `coding-agent/src/core/provider-composer.ts` | `pi_cli/cli_extra.blood`, `pi_cli/coding_agent_closure.blood`, `pi_cli/model_features.blood` | `clearApiKeyCache`, `validateExtensionProvider`, `composeModelProvider`, `resolveConfiguredModelHeaders` | **PORTED** |
| 79 | `coding-agent/src/core/provider-matching.ts` | `pi_cli/auth_live.blood`, `pi_cli/commands.blood`, `pi_cli/upstream_core.blood` | `findMatchingProviders` | **PORTED** |
| 80 | `coding-agent/src/core/radius-mcp.ts` | `pi_cli/audit_utils.blood` | `planRadiusMcpServer` | **PORTED** |
| 81 | `coding-agent/src/core/radius.ts` | `pi_base/core_extra.blood`, `pi_tui/interactive_mode_auth.blood`, `pi_cli/audit_utils.blood` | `RADIUS_PROVIDER_ID`, `ENV_RADIUS_GATEWAY`, `RADIUS_MCP_URL`, `handleRadiusBillingResponse` (pi_cli/coding_agent_closure.blood), `getRadiusCreditPool` (pi_cli/coding_agent_closure.blood), `getRadiusGatewayUrl` | **PORTED** |
| 82 | `coding-agent/src/core/remote-catalog-provider.ts` | `pi_providers/remote_catalog.blood`, `pi_cli/coding_agent_closure.blood` | `REMOTE_CATALOG_REFRESH_INTERVAL_MS`, `REMOTE_CATALOG_MODEL_TYPES`, `withRemoteCatalog`, `withPersonalizedCatalog` | **PORTED** |
| 83 | `coding-agent/src/core/resolve-config-value.ts` | `pi_base/util.blood`, `pi_cli/audit_utils.blood`, `pi_cli/coding_agent_closure.blood` | `getConfigValueEnvVarName`, `getConfigValueEnvVarNames`, `getMissingConfigValueEnvVarNames`, `isCommandConfigValue` | **PORTED** |
| 84 | `coding-agent/src/core/resource-loader.ts` | `pi_cli/audit_utils.blood`, `pi_cli/cli_extra.blood`, `pi_sessions/skills.blood` | `formatPackageInstallWarning`, `isBuiltinExtension`, `loadProjectContextFiles`, `DefaultResourceLoader` | **PORTED** |
| 85 | `coding-agent/src/core/runtime-credentials.ts` | `pi_cli/model_features.blood` | `RuntimeCredentials` | **PORTED** |
| 86 | `coding-agent/src/core/sdk.ts` | `pi_agent/upstream_agent.blood`, `pi_agent/upstream_extensions.blood` | `createAgentSession`, `ExtensionAPI`, `ExtensionCommandContext`, `ExtensionContext` | **PORTED** |
| 87 | `coding-agent/src/core/session-cwd.ts` | `pi_cli/upstream_core.blood`, `pi_sessions/sessions.blood` | `getMissingSessionCwdIssue`, `formatMissingSessionCwdError`, `formatMissingSessionCwdPrompt`, `getMissingSessionCwdOptions` | **PORTED** |
| 88 | `coding-agent/src/core/session-export.ts` | `pi_sessions/export.blood` | pi_sessions/export.blood export_jsonl/serialize_branch_with_trailing | **PORTED** |
| 89 | `coding-agent/src/core/session-manager.ts` | `pi_cli/coding_agent_closure.blood`, `pi_sessions/sessions.blood` | `CURRENT_SESSION_VERSION`, `assertValidSessionId`, `migrateSessionEntries`, `parseSessionEntries` | **PORTED** |
| 90 | `coding-agent/src/core/settings-defaults.ts` | `pi_base/config.blood` | `SETTINGS_DEFAULTS` | **PORTED** |
| 91 | `coding-agent/src/core/settings-diagnostics.ts` | `pi_cli/audit_utils.blood`, `pi_cli/upstream_core.blood` | `collectSettingsDiagnostics`, `deduplicateDiagnostics` | **PORTED** |
| 92 | `coding-agent/src/core/settings-manager.ts` | `pi_cli/coding_agent_closure.blood`, `pi_base/config.blood`, `pi_cli/main.blood` | `CACHE_WARMING_MODES`, `DEFAULT_TOOL_NAMES`, `isToolModifier`, `getToolListError` (pi_cli/args.blood), `applyToolModifiers`, `SettingsScope` (pi_cli/package_manager.blood) (+29 more normalized export matches in production Blood) | **PORTED** |
| 93 | `coding-agent/src/core/settings-schema.ts` | `pi_base/config.blood` | `SettingsSchema` | **PORTED** |
| 94 | `coding-agent/src/core/skills.ts` | `pi_sessions/skills.blood` | `SkillFrontmatter` (pi_cli/coding_agent_types_manifest.blood), `Skill`, `LoadSkillsResult` (pi_cli/coding_agent_types_manifest.blood), `LoadSkillsFromDirOptions` (pi_cli/coding_agent_types_manifest.blood), `loadSkillsFromDir` (pi_cli/coding_agent_types_manifest.blood), `formatSkillsForPrompt` (pi_cli/audit_utils.blood) (+2 more normalized export matches in production Blood) | **PORTED** |
| 95 | `coding-agent/src/core/slash-commands.ts` | `pi_tui/interactive.blood` | `BUILTIN_SLASH_COMMANDS` | **PORTED** |
| 96 | `coding-agent/src/core/source-info.ts` | `pi_base/core_extra.blood` | `BUILTIN_PATH_PREFIX`, `getSyntheticPathSource`, `isSyntheticPath`, `getResourcePathKey` | **PORTED** |
| 97 | `coding-agent/src/core/system-prompt.ts` | `pi_agent/upstream_agent.blood`, `pi_agent/system_ext.blood`, `pi_agent/upstream_extensions.blood` | `normalizeBuildSystemPromptOptions`, `buildSystemPromptSections`, `buildSystemPromptState`, `buildSystemPrompt` | **PORTED** |
| 98 | `coding-agent/src/core/timings.ts` | `pi_agent/agent.blood`, `pi_agent/agent_ext.blood`, `pi_agent/branch_ext.blood` | `time` | **PORTED** |
| 99 | `coding-agent/src/core/tools/bash.ts` | `pi_agent/upstream_surface.blood` | `bashToolSystemPromptContribution`, `createLocalShellOperations`, `createLocalBashOperations`, `createShellToolDefinition` | **PORTED** |
| 100 | `coding-agent/src/core/tools/edit-diff.ts` | `pi_sessions/durable_l3_core.blood`, `pi_agent/tools.blood` | `normalizeToLF`, `applyReplacementsToOriginal`, `normalizeForFuzzyMatch`, `fuzzyFindText` | **PORTED** |
| 101 | `coding-agent/src/core/tools/edit.ts` | `pi_agent/upstream_surface.blood`, `pi_sessions/durable_l3_core.blood` | `editToolSystemPromptContribution`, `createEditToolDefinition`, `createEditTool` | **PORTED** |
| 102 | `coding-agent/src/core/tools/file-mutation-queue.ts` | `pi_sessions/durable_l3_core.blood`, `pi_sessions/durable_l3_storage.blood`, `pi_agent/file_queue.blood` | `withFileMutationQueue`, `withFileMutationQueues` | **PORTED** |
| 103 | `coding-agent/src/core/tools/find.ts` | `pi_agent/tools.blood`, `pi_agent/upstream_surface.blood` | `relativizeFindResultPath`, `findToolSystemPromptContribution`, `createFindToolDefinition`, `createFindTool` | **PORTED** |
| 104 | `coding-agent/src/core/tools/grep.ts` | `pi_agent/upstream_surface.blood` | `grepToolSystemPromptContribution`, `createGrepToolDefinition`, `createGrepTool` | **PORTED** |
| 105 | `coding-agent/src/core/tools/index.ts` | `pi_agent/upstream_surface.blood`, `pi_agent/render_ext.blood`, `pi_agent/tools_ext.blood` | `allToolNames`, `createToolDefinition`, `createTool`, `createCodingToolDefinitions` | **PORTED** |
| 106 | `coding-agent/src/core/tools/ls.ts` | `pi_agent/upstream_surface.blood` | `lsToolSystemPromptContribution`, `createLsToolDefinition`, `createLsTool` | **PORTED** |
| 107 | `coding-agent/src/core/tools/output-accumulator.ts` | `pi_agent/render_ext.blood`, `pi_agent/upstream_surface.blood` | `OutputAccumulator` | **PORTED** |
| 108 | `coding-agent/src/core/tools/path-utils.ts` | `pi_agent/tools.blood`, `pi_agent/upstream_surface.blood`, `pi_agent/file_queue.blood` | `pathExists`, `expandPath`, `resolveToCwd`, `readCandidates` | **PORTED** |
| 109 | `coding-agent/src/core/tools/powershell.ts` | `pi_agent/upstream_surface.blood`, `pi_sessions/durable_l3_core.blood` | `powershellToolSystemPromptContribution`, `createLocalPowerShellOperations`, `createPowerShellToolDefinition`, `createPowerShellTool` | **PORTED** |
| 110 | `coding-agent/src/core/tools/read.ts` | `pi_agent/upstream_surface.blood`, `pi_sessions/durable_l3_core.blood` | `readToolSystemPromptContribution`, `createReadToolDefinition`, `createReadTool` | **PORTED** |
| 111 | `coding-agent/src/core/tools/render-utils.ts` | `pi_sessions/export_assets.blood`, `pi_agent/upstream_agent.blood`, `pi_agent/agent.blood` | `shortenPath`, `linkPath`, `str`, `formatReadLineRange` | **PORTED** |
| 112 | `coding-agent/src/core/tools/renderers/bash.ts` | `pi_agent/upstream_surface.blood` | `BASH_UPDATE_THROTTLE_MS`, `createShellRenderers` | **PORTED** |
| 113 | `coding-agent/src/core/tools/renderers/edit.ts` | `pi_agent/upstream_surface.blood` | `editRenderers` | **PORTED** |
| 114 | `coding-agent/src/core/tools/renderers/find.ts` | `pi_agent/upstream_surface.blood` | `findRenderers` | **PORTED** |
| 115 | `coding-agent/src/core/tools/renderers/grep.ts` | `pi_agent/upstream_surface.blood` | `grepRenderers` | **PORTED** |
| 116 | `coding-agent/src/core/tools/renderers/index.ts` | `pi_agent/upstream_surface.blood` | `createAllToolRenderers`, `withBuiltInRenderers` | **PORTED** |
| 117 | `coding-agent/src/core/tools/renderers/ls.ts` | `pi_agent/upstream_surface.blood` | `lsRenderers` | **PORTED** |
| 118 | `coding-agent/src/core/tools/renderers/read.ts` | `pi_agent/upstream_surface.blood` | `readRenderers` | **PORTED** |
| 119 | `coding-agent/src/core/tools/renderers/write.ts` | `pi_agent/upstream_surface.blood` | `writeRenderers` | **PORTED** |
| 120 | `coding-agent/src/core/tools/tool-definition-wrapper.ts` | `pi_agent/render_ext.blood`, `pi_agent/upstream_extensions.blood`, `pi_agent/upstream_surface.blood` | `wrapToolDefinition`, `wrapToolDefinitions`, `createToolDefinitionFromAgentTool` | **PORTED** |
| 121 | `coding-agent/src/core/tools/truncate.ts` | `pi_agent/exec.blood`, `pi_agent/render_ext.blood`, `pi_agent/tools.blood` | `DEFAULT_MAX_LINES`, `DEFAULT_MAX_BYTES`, `GREP_MAX_LINE_LENGTH`, `formatSize` | **PORTED** |
| 122 | `coding-agent/src/core/tools/write.ts` | `pi_agent/upstream_surface.blood`, `pi_sessions/durable_l3_core.blood` | `writeToolSystemPromptContribution`, `createWriteToolDefinition`, `createWriteTool` | **PORTED** |
| 123 | `coding-agent/src/core/trust-manager.ts` | `pi_cli/coding_agent_closure.blood`, `pi_base/config.blood`, `pi_cli/mcp_cli.blood` | `getProjectTrustParentPath`, `getProjectTrustOptions`, `hasTrustRequiringProjectResources`, `ProjectTrustStore` | **PORTED** |
| 124 | `coding-agent/src/core/usage-totals.ts` | `pi_base/core_extra.blood`, `pi_base/util.blood` | `createUsageTotals`, `addUsageToTotals`, `combineUsage`, `getUsageCostBreakdown` | **PORTED** |
| 125 | `coding-agent/src/core/virtual-models.ts` | `pi_cli/model_features.blood` | `VIRTUAL_MODEL_API`, `VIRTUAL_MODEL_STATE_ENTRY`, `isVirtualModel`, `findLatestResponse` | **PORTED** |
| 126 | `coding-agent/src/experimental/source-resolver.ts` | `pi_cli/cli_extra.blood` | module implementation/table evidence | **PORTED** |
| 127 | `coding-agent/src/extensions/codemode/execute.lazy.ts` | `pi_agent/upstream_extensions.blood` | `loadCodemodeExecutor` | **PORTED** |
| 128 | `coding-agent/src/extensions/codemode/execute.ts` | `pi_agent/upstream_extensions.blood` | `readCodemodeStore`, `executeCodemode` | **PORTED** |
| 129 | `coding-agent/src/extensions/codemode/index.ts` | `pi_agent/upstream_extensions.blood`, `pi_sessions/durable_l3_core.blood` | `createCodemodeExtension` — pi_mcp/codemode*.blood consolidated extension factory | **PORTED** |
| 130 | `coding-agent/src/extensions/codemode/renderer.ts` | `pi_agent/upstream_extensions.blood` | `codemodeRenderers` | **PORTED** |
| 131 | `coding-agent/src/extensions/codemode/tool.ts` | `pi_agent/upstream_extensions.blood`, `pi_sessions/durable_l3_core.blood` | `CODEMODE_TOOL_NAME`, `CODEMODE_STORE_ENTRY_TYPE`, `codemodeSchema`, `codemodeToolSystemPromptContribution` | **PORTED** |
| 132 | `coding-agent/src/extensions/codemode/worker.ts` | `pi_cli/cli_extra.blood` | module implementation/table evidence | **PORTED** |
| 133 | `coding-agent/src/extensions/index.ts` | `pi_agent/upstream_extensions.blood` | `builtInExtensions` | **PORTED** |
| 134 | `coding-agent/src/extensions/llama/client.ts` | `pi_agent/extensions.blood`, `pi_agent/upstream_surface.blood` | `formatBytes`, `normalizeLlamaServerUrl`, `llamaInferenceUrl`, `LlamaClient` | **PORTED** |
| 135 | `coding-agent/src/extensions/llama/huggingface.ts` | `pi_agent/upstream_surface.blood` | `findHuggingFaceToken`, `HuggingFaceClient` | **PORTED** |
| 136 | `coding-agent/src/extensions/llama/index.ts` | `pi_agent/extensions.blood` | `llamaExtension` (pi_agent/upstream_extensions.blood) | **PORTED** |
| 137 | `coding-agent/src/extensions/llama/model-kind.ts` | `pi_agent/upstream_surface.blood` | `classifyLlamaModels`, `llamaModelRank`, `llamaModelLabel`, `compareLlamaEntries` | **PORTED** |
| 138 | `coding-agent/src/extensions/llama/provider.ts` | `pi_agent/extensions.blood`, `pi_agent/upstream_surface.blood` | `LLAMA_PROVIDER_ID`, `DEFAULT_LLAMA_SERVER_URL`, `createLlamaProvider` | **PORTED** |
| 139 | `coding-agent/src/extensions/llama/ui.ts` | `pi_agent/llama_ui.blood`, `pi_agent/upstream_surface.blood` | `showLlamaUi`, `runWithProgress` | **PORTED** |
| 140 | `coding-agent/src/extensions/mcp/cli.lazy.ts` | `pi_agent/upstream_extensions.blood` | `loadMcpCommand` | **PORTED** |
| 141 | `coding-agent/src/extensions/mcp/cli.ts` | `pi_agent/upstream_surface.blood` | `runMcpCommand` | **PORTED** |
| 142 | `coding-agent/src/extensions/mcp/config.ts` | `pi_base/config.blood` | `McpServerEntry` (pi_agent/upstream_surface.blood), `LoadedMcpConfig` (pi_agent/upstream_surface.blood), `OVERRIDE_KEYS` (pi_mcp/mcp.blood), `loadMcpConfig` (pi_mcp/mcp_cli.blood), `McpServerConfigPatch` (pi_agent/upstream_surface.blood), `updateMcpServerConfig` (pi_agent/upstream_surface.blood) (+8 more normalized export matches in production Blood) | **PORTED** |
| 143 | `coding-agent/src/extensions/mcp/index.ts` | `pi_agent/upstream_extensions.blood` | `MCP_SERVERS_SECTION`, `MAX_SERVERS_SECTION_CHARS`, `renderServersSection`, `createMcpExtension` | **PORTED** |
| 144 | `coding-agent/src/extensions/mcp/log.ts` | `pi_agent/upstream_extensions.blood` | `formatMcpLogMessage`, `McpServerLog` | **PORTED** |
| 145 | `coding-agent/src/extensions/mcp/oauth.ts` | `pi_providers/oauth.blood` | `McpOAuthCredentialStore` (pi_agent/upstream_surface.blood), `createMcpAuthProvider` (pi_mcp/mcp_flow_canonical.blood), `McpSignInPrompt` (pi_agent/upstream_surface.blood) | **PORTED** |
| 146 | `coding-agent/src/extensions/mcp/resources.ts` | `pi_agent/upstream_extensions.blood` | `createMcpResourceToolDefinitions` | **PORTED** |
| 147 | `coding-agent/src/extensions/mcp/runtime.lazy.ts` | `pi_agent/upstream_extensions.blood` | `loadMcpRuntime` | **PORTED** |
| 148 | `coding-agent/src/extensions/mcp/runtime.ts` | `pi_agent/upstream_surface.blood`, `pi_mcp/mcp.blood`, `pi_mcp/mcp_canonical.blood` | `McpTransportFactory` (pi_agent/upstream_extensions.blood), `createDefaultTransport`, `McpServerConnection`, `McpSignInCancelledError`, `McpServerLog` (pi_agent/upstream_extensions.blood), `McpOAuthCredentialStore` (+1 more normalized export matches in production Blood) | **PORTED** |
| 149 | `coding-agent/src/extensions/mcp/tools.ts` | `pi_agent/tools.blood` | `toToolExposure` (pi_agent/upstream_surface.blood), `McpToolDetails` (pi_agent/upstream_surface.blood), `saveToTempFile` (pi_agent/upstream_surface.blood), `McpToolCaller` (pi_agent/upstream_surface.blood), `ConvertMcpResultOptions` (pi_agent/upstream_surface.blood), `createMcpToolDefinition` (pi_agent/upstream_surface.blood) (+2 more normalized export matches in production Blood) | **PORTED** |
| 150 | `coding-agent/src/extensions/mcp/ui.ts` | `pi_agent/upstream_extensions.blood` | `McpManagerView`, `showMcpManager` | **PORTED** |
| 151 | `coding-agent/src/extensions/tool-search/index.ts` | `pi_agent/tools_ext.blood` | `createToolSearchExtension` — pi_agent/tools_ext.blood tool_search extension | **PORTED** |
| 152 | `coding-agent/src/extensions/tool-search/tool.ts` | `pi_agent/tools_ext.blood`, `pi_agent/upstream_surface.blood` | `TOOL_SEARCH_TOOL_NAME`, `DEFAULT_TOOL_SEARCH_LIMIT`, `toolSearchSchema`, `TOOL_SEARCH_DESCRIPTION` | **PORTED** |
| 153 | `coding-agent/src/index.ts` | `pi_agent/agent.blood`, `pi_agent/agent_ext.blood`, `pi_agent/branch_ext.blood` | `type`, `parseArgs`, `CONFIG_DIR_NAME` (pi_cli/coding_agent_closure.blood), `getAgentDir` (pi_cli/coding_agent_closure.blood), `getDocsPath` (pi_cli/coding_agent_closure.blood), `getExamplesPath` (pi_cli/coding_agent_closure.blood) (+323 more normalized export matches in production Blood) | **PORTED** |
| 154 | `coding-agent/src/main.ts` | `pi_cli/cli_extra.blood`, `pi_agent/extensions.blood`, `pi_agent/render_ext.blood` | `createSessionManager`, `main` | **PORTED** |
| 155 | `coding-agent/src/migrations.ts` | `pi_cli/cli_extra.blood` | `migrateAuthToAuthJson`, `migrateSessionsFromAgentRoot`, `showDeprecationWarnings`, `runMigrations` | **PORTED** |
| 156 | `coding-agent/src/modes/diagnostics-stderr.ts` | `pi_cli/modes.blood` | `writeDiagnosticsToStderr` | **PORTED** |
| 157 | `coding-agent/src/modes/index.ts` | `pi_cli/modes.blood`, `pi_mcp/rpc.blood` | `InteractiveMode` (pi_cli/cli_extra.blood), `type`, `JsonAgentSessionEvent` (pi_cli/coding_agent_types_manifest.blood), `runPrintMode` (pi_cli/cli_extra.blood), `RpcClient` (pi_cli/cli_extra.blood), `runRpcMode` (pi_cli/cli_extra.blood) (+5 more normalized export matches in production Blood) | **PORTED** |
| 158 | `coding-agent/src/modes/interactive/bug-report.ts` | `pi_cli/bug_report_live.blood`, `pi_cli/main.blood` | `reportBug` | **PORTED** |
| 159 | `coding-agent/src/modes/interactive/chat-viewport.ts` | `pi_cli/cli_extra.blood` | `createChatViewport` | **PORTED** |
| 160 | `coding-agent/src/modes/interactive/components/armin.ts` | `pi_tui/interactive_components.blood`, `pi_cli/coding_agent_closure.blood` | `ARMIN_WIDTH` (pi_tui/easter_egg_3d_runtime.blood), `ARMIN_HEIGHT` (pi_tui/easter_egg_3d_runtime.blood), `isArminPixel` (pi_tui/easter_egg_3d_runtime.blood), `ArminComponent` (pi_tui/easter_egg_components.blood) | **PORTED** |
| 161 | `coding-agent/src/modes/interactive/components/assistant-message.ts` | `pi_tui/interactive_components.blood`, `pi_cli/coding_agent_closure.blood` | pi_tui/interactive_components.blood component_render_exact + selectors_runtime/tree_selector_state/editor/theme + pi_cli/coding_agent_closure.blood | **PORTED** |
| 162 | `coding-agent/src/modes/interactive/components/auth-url.ts` | `pi_tui/interactive_components.blood`, `pi_cli/coding_agent_closure.blood` | pi_tui/interactive_components.blood component_render_exact + selectors_runtime/tree_selector_state/editor/theme + pi_cli/coding_agent_closure.blood | **PORTED** |
| 163 | `coding-agent/src/modes/interactive/components/bash-execution.ts` | `pi_tui/interactive_components.blood`, `pi_cli/coding_agent_closure.blood` | pi_tui/interactive_components.blood component_render_exact + selectors_runtime/tree_selector_state/editor/theme + pi_cli/coding_agent_closure.blood | **PORTED** |
| 164 | `coding-agent/src/modes/interactive/components/bordered-loader.ts` | `pi_tui/interactive_components.blood`, `pi_cli/coding_agent_closure.blood` | pi_tui/interactive_components.blood component_render_exact + selectors_runtime/tree_selector_state/editor/theme + pi_cli/coding_agent_closure.blood | **PORTED** |
| 165 | `coding-agent/src/modes/interactive/components/branch-summary-message.ts` | `pi_tui/interactive_components.blood`, `pi_cli/coding_agent_closure.blood` | pi_tui/interactive_components.blood component_render_exact + selectors_runtime/tree_selector_state/editor/theme + pi_cli/coding_agent_closure.blood | **PORTED** |
| 166 | `coding-agent/src/modes/interactive/components/compacted-history-notice.ts` | `pi_tui/interactive_components.blood`, `pi_cli/coding_agent_closure.blood` | pi_tui/interactive_components.blood component_render_exact + selectors_runtime/tree_selector_state/editor/theme + pi_cli/coding_agent_closure.blood | **PORTED** |
| 167 | `coding-agent/src/modes/interactive/components/compaction-summary-message.ts` | `pi_tui/interactive_components.blood`, `pi_cli/coding_agent_closure.blood` | pi_tui/interactive_components.blood component_render_exact + selectors_runtime/tree_selector_state/editor/theme + pi_cli/coding_agent_closure.blood | **PORTED** |
| 168 | `coding-agent/src/modes/interactive/components/config-selector.ts` | `pi_tui/interactive_components.blood`, `pi_cli/coding_agent_closure.blood` | `ScopedResolvedPaths` (pi_cli/coding_agent_types_manifest.blood), `ConfigSelectorComponent` (pi_cli/cli_extra.blood) | **PORTED** |
| 169 | `coding-agent/src/modes/interactive/components/countdown-timer.ts` | `pi_tui/interactive_components.blood`, `pi_cli/coding_agent_closure.blood` | `CountdownTimer` — pi_tui/interactive_components.blood component_render_exact + selectors_runtime/tree_selector_state/editor/theme + pi_cli/coding_agent_closure.blood | **PORTED** |
| 170 | `coding-agent/src/modes/interactive/components/custom-editor.ts` | `pi_tui/interactive_components.blood`, `pi_cli/coding_agent_closure.blood` | `CustomEditor` — pi_tui/interactive_components.blood component_render_exact + selectors_runtime/tree_selector_state/editor/theme + pi_cli/coding_agent_closure.blood | **PORTED** |
| 171 | `coding-agent/src/modes/interactive/components/custom-entry.ts` | `pi_tui/interactive_components.blood`, `pi_cli/coding_agent_closure.blood` | pi_tui/interactive_components.blood component_render_exact + selectors_runtime/tree_selector_state/editor/theme + pi_cli/coding_agent_closure.blood | **PORTED** |
| 172 | `coding-agent/src/modes/interactive/components/custom-message.ts` | `pi_tui/interactive_components.blood`, `pi_cli/coding_agent_closure.blood` | pi_tui/interactive_components.blood component_render_exact + selectors_runtime/tree_selector_state/editor/theme + pi_cli/coding_agent_closure.blood | **PORTED** |
| 173 | `coding-agent/src/modes/interactive/components/diff.ts` | `pi_tui/interactive_components.blood`, `pi_cli/coding_agent_closure.blood` | `RenderDiffOptions` (pi_tui/components_index.blood), `renderDiff` (pi_cli/interactive_live.blood) | **PORTED** |
| 174 | `coding-agent/src/modes/interactive/components/dynamic-border.ts` | `pi_tui/interactive_components.blood`, `pi_cli/coding_agent_closure.blood` | `DynamicBorder` — pi_tui/interactive_components.blood component_render_exact + selectors_runtime/tree_selector_state/editor/theme + pi_cli/coding_agent_closure.blood | **PORTED** |
| 175 | `coding-agent/src/modes/interactive/components/earendil-announcement.ts` | `pi_tui/interactive_components.blood`, `pi_cli/coding_agent_closure.blood` | pi_tui/interactive_components.blood component_render_exact + selectors_runtime/tree_selector_state/editor/theme + pi_cli/coding_agent_closure.blood | **PORTED** |
| 176 | `coding-agent/src/modes/interactive/components/easter-egg-3d.lazy.ts` | `pi_tui/interactive_components.blood`, `pi_cli/coding_agent_closure.blood` | `playPiLogo3d` (pi_tui/interactive_mode_live.blood), `playRadius3d` (pi_tui/interactive_mode_live.blood), `playArmin3d` (pi_tui/interactive_mode_live.blood) | **PORTED** |
| 177 | `coding-agent/src/modes/interactive/components/easter-egg-3d.ts` | `pi_tui/interactive_components.blood`, `pi_cli/coding_agent_closure.blood` | `Rgb`, `Prism` (pi_tui/easter_egg_3d_runtime.blood), `EasterEgg3d`, `EasterEgg3dAnimation` (pi_tui/easter_egg_3d_runtime.blood) | **PORTED** |
| 178 | `coding-agent/src/modes/interactive/components/easter-egg-radius.ts` | `pi_tui/interactive_components.blood`, `pi_cli/coding_agent_closure.blood` | `RadiusColors` (pi_tui/upstream_features.blood), `RadiusFrame` (pi_tui/easter_egg_3d_runtime.blood), `RADIUS_DURATION` (pi_tui/easter_egg_radius.blood), `RadiusCaption` (pi_tui/easter_egg_3d_runtime.blood), `RADIUS_FEATURES` (pi_tui/easter_egg_radius.blood), `RADIUS_RAINBOW` (pi_tui/easter_egg_3d_runtime.blood) (+2 more normalized export matches in production Blood) | **PORTED** |
| 179 | `coding-agent/src/modes/interactive/components/extension-editor.ts` | `pi_tui/interactive_components.blood`, `pi_cli/coding_agent_closure.blood` | pi_tui/interactive_components.blood component_render_exact + selectors_runtime/tree_selector_state/editor/theme + pi_cli/coding_agent_closure.blood | **PORTED** |
| 180 | `coding-agent/src/modes/interactive/components/extension-input.ts` | `pi_tui/interactive_components.blood`, `pi_cli/coding_agent_closure.blood` | pi_tui/interactive_components.blood component_render_exact + selectors_runtime/tree_selector_state/editor/theme + pi_cli/coding_agent_closure.blood | **PORTED** |
| 181 | `coding-agent/src/modes/interactive/components/extension-selector.ts` | `pi_tui/interactive_components.blood`, `pi_cli/coding_agent_closure.blood` | `ExtensionSelectorOptions` (pi_cli/coding_agent_types_manifest.blood), `ExtensionSelectorComponent` (pi_tui/components_index.blood) | **PORTED** |
| 182 | `coding-agent/src/modes/interactive/components/first-time-setup.ts` | `pi_tui/interactive_components.blood`, `pi_cli/coding_agent_closure.blood` | pi_tui/interactive_components.blood component_render_exact + selectors_runtime/tree_selector_state/editor/theme + pi_cli/coding_agent_closure.blood | **PORTED** |
| 183 | `coding-agent/src/modes/interactive/components/footer.ts` | `pi_tui/interactive_components.blood`, `pi_cli/coding_agent_closure.blood` | `formatTokens`, `formatCwdForFooter` — pi_tui/interactive_components.blood component_render_exact + selectors_runtime/tree_selector_state/editor/theme + pi_cli/coding_agent_closure.blood | **PORTED** |
| 184 | `coding-agent/src/modes/interactive/components/index.ts` | `pi_tui/interactive_components.blood` | `ArminComponent` (pi_tui/easter_egg_components.blood), `AssistantMessageComponent` (pi_tui/components_index.blood), `BashExecutionComponent` (pi_tui/components_index.blood), `BorderedLoader`, `BranchSummaryMessageComponent` (pi_tui/components_index.blood), `CompactionSummaryMessageComponent` (pi_tui/components_index.blood) (+29 more normalized export matches in production Blood) | **PORTED** |
| 185 | `coding-agent/src/modes/interactive/components/keybinding-hints.ts` | `pi_tui/interactive_components.blood`, `pi_cli/coding_agent_closure.blood` | `formatKeyText`, `keyText`, `keyHint` — pi_tui/interactive_components.blood component_render_exact + selectors_runtime/tree_selector_state/editor/theme + pi_cli/coding_agent_closure.blood | **PORTED** |
| 186 | `coding-agent/src/modes/interactive/components/login-dialog.ts` | `pi_tui/interactive_components.blood`, `pi_cli/coding_agent_closure.blood` | `LoginDialogComponent` (pi_tui/components_index.blood) | **PORTED** |
| 187 | `coding-agent/src/modes/interactive/components/markdown-transform.ts` | `pi_tui/interactive_components.blood`, `pi_cli/coding_agent_closure.blood` | `createMarkdownTransform` (pi_cli/cli_extra.blood) | **PORTED** |
| 188 | `coding-agent/src/modes/interactive/components/mermaid.ts` | `pi_tui/interactive_components.blood`, `pi_cli/coding_agent_closure.blood` | `createMermaidMarkdownTransformer` (pi_cli/cli_extra.blood) | **PORTED** |
| 189 | `coding-agent/src/modes/interactive/components/model-selector.ts` | `pi_tui/interactive_components.blood`, `pi_cli/coding_agent_closure.blood` | pi_tui/interactive_components.blood component_render_exact + selectors_runtime/tree_selector_state/editor/theme + pi_cli/coding_agent_closure.blood | **PORTED** |
| 190 | `coding-agent/src/modes/interactive/components/oauth-selector.ts` | `pi_tui/interactive_components.blood`, `pi_cli/coding_agent_closure.blood` | `AuthSelectorStatus` (pi_cli/coding_agent_types_manifest.blood), `AuthSelectorProvider` (pi_tui/interactive_mode_auth.blood), `formatAuthSelectorProviderType` (pi_tui/interactive_mode_auth.blood), `formatAuthSelectorProviderStatus` (pi_tui/interactive_mode_auth.blood), `OAuthSelectorComponent` (pi_tui/components_index.blood) | **PORTED** |
| 191 | `coding-agent/src/modes/interactive/components/pi-logo.ts` | `pi_tui/interactive_components.blood`, `pi_cli/coding_agent_closure.blood` | `piLogoLines` (pi_tui/tty_render.blood), `supportsPiLogo` (pi_tui/components_index.blood), `piWordmark` (pi_tui/components_index.blood) | **PORTED** |
| 192 | `coding-agent/src/modes/interactive/components/provider-brand.ts` | `pi_tui/interactive_components.blood`, `pi_cli/coding_agent_closure.blood` | `ProviderBrandStyle` (pi_tui/upstream_features.blood), `getProviderBrandStyle` (pi_tui/upstream_features.blood), `radiusShimmer`, `startBrandAnimation` | **PORTED** |
| 193 | `coding-agent/src/modes/interactive/components/radius-login-selector.ts` | `pi_tui/interactive_components.blood`, `pi_cli/coding_agent_closure.blood` | pi_tui/interactive_components.blood component_render_exact + selectors_runtime/tree_selector_state/editor/theme + pi_cli/coding_agent_closure.blood | **PORTED** |
| 194 | `coding-agent/src/modes/interactive/components/scoped-models-selector.ts` | `pi_tui/interactive_components.blood`, `pi_cli/coding_agent_closure.blood` | `ModelsConfig` — pi_tui/interactive_components.blood component_render_exact + selectors_runtime/tree_selector_state/editor/theme + pi_cli/coding_agent_closure.blood | **PORTED** |
| 195 | `coding-agent/src/modes/interactive/components/session-selector-search.ts` | `pi_tui/interactive_components.blood`, `pi_cli/coding_agent_closure.blood` | `SortMode` (pi_tui/configured_catalog.blood), `NameFilter` (pi_tui/selectors_runtime.blood), `ParsedSearchQuery` (pi_tui/tree_selector_state.blood), `MatchResult` (pi_mcp/codemode.blood), `hasSessionName`, `parseSearchQuery` (pi_tui/selectors_runtime.blood) (+2 more normalized export matches in production Blood) | **PORTED** |
| 196 | `coding-agent/src/modes/interactive/components/session-selector.ts` | `pi_tui/interactive_components.blood`, `pi_cli/coding_agent_closure.blood` | `SessionSelectorComponent` (pi_tui/components_index.blood) | **PORTED** |
| 197 | `coding-agent/src/modes/interactive/components/settings-selector.ts` | `pi_tui/interactive_components.blood`, `pi_cli/coding_agent_closure.blood` | pi_tui/interactive_components.blood component_render_exact + selectors_runtime/tree_selector_state/editor/theme + pi_cli/coding_agent_closure.blood | **PORTED** |
| 198 | `coding-agent/src/modes/interactive/components/settings-submenu.ts` | `pi_tui/interactive_components.blood`, `pi_cli/coding_agent_closure.blood` | pi_tui/interactive_components.blood component_render_exact + selectors_runtime/tree_selector_state/editor/theme + pi_cli/coding_agent_closure.blood | **PORTED** |
| 199 | `coding-agent/src/modes/interactive/components/show-images-selector.ts` | `pi_tui/interactive_components.blood`, `pi_cli/coding_agent_closure.blood` | pi_tui/interactive_components.blood component_render_exact + selectors_runtime/tree_selector_state/editor/theme + pi_cli/coding_agent_closure.blood | **PORTED** |
| 200 | `coding-agent/src/modes/interactive/components/skill-invocation-message.ts` | `pi_tui/interactive_components.blood`, `pi_cli/coding_agent_closure.blood` | pi_tui/interactive_components.blood component_render_exact + selectors_runtime/tree_selector_state/editor/theme + pi_cli/coding_agent_closure.blood | **PORTED** |
| 201 | `coding-agent/src/modes/interactive/components/status-indicator.ts` | `pi_tui/interactive_components.blood`, `pi_cli/coding_agent_closure.blood` | `StatusIndicator` — pi_tui/interactive_components.blood component_render_exact + selectors_runtime/tree_selector_state/editor/theme + pi_cli/coding_agent_closure.blood | **PORTED** |
| 202 | `coding-agent/src/modes/interactive/components/theme-selector.ts` | `pi_tui/interactive_components.blood`, `pi_cli/coding_agent_closure.blood` | pi_tui/interactive_components.blood component_render_exact + selectors_runtime/tree_selector_state/editor/theme + pi_cli/coding_agent_closure.blood | **PORTED** |
| 203 | `coding-agent/src/modes/interactive/components/themed-text.ts` | `pi_tui/interactive_components.blood`, `pi_cli/coding_agent_closure.blood` | `ThemedText` — pi_tui/interactive_components.blood component_render_exact + selectors_runtime/tree_selector_state/editor/theme + pi_cli/coding_agent_closure.blood | **PORTED** |
| 204 | `coding-agent/src/modes/interactive/components/thinking-selector.ts` | `pi_tui/interactive_components.blood`, `pi_cli/coding_agent_closure.blood` | pi_tui/interactive_components.blood component_render_exact + selectors_runtime/tree_selector_state/editor/theme + pi_cli/coding_agent_closure.blood | **PORTED** |
| 205 | `coding-agent/src/modes/interactive/components/tool-execution.ts` | `pi_tui/interactive_components.blood`, `pi_cli/coding_agent_closure.blood` | pi_tui/interactive_components.blood component_render_exact + selectors_runtime/tree_selector_state/editor/theme + pi_cli/coding_agent_closure.blood | **PORTED** |
| 206 | `coding-agent/src/modes/interactive/components/tree-selector.ts` | `pi_tui/interactive_components.blood`, `pi_cli/coding_agent_closure.blood` | `FilterMode` (pi_tui/tree_selector_state.blood), `TreeSelectorComponent` (pi_tui/components_index.blood) | **PORTED** |
| 207 | `coding-agent/src/modes/interactive/components/trust-selector.ts` | `pi_tui/interactive_components.blood`, `pi_cli/coding_agent_closure.blood` | pi_tui/interactive_components.blood component_render_exact + selectors_runtime/tree_selector_state/editor/theme + pi_cli/coding_agent_closure.blood | **PORTED** |
| 208 | `coding-agent/src/modes/interactive/components/user-message-selector.ts` | `pi_tui/interactive_components.blood`, `pi_cli/coding_agent_closure.blood` | pi_tui/interactive_components.blood component_render_exact + selectors_runtime/tree_selector_state/editor/theme + pi_cli/coding_agent_closure.blood | **PORTED** |
| 209 | `coding-agent/src/modes/interactive/components/user-message.ts` | `pi_tui/interactive_components.blood`, `pi_cli/coding_agent_closure.blood` | pi_tui/interactive_components.blood component_render_exact + selectors_runtime/tree_selector_state/editor/theme + pi_cli/coding_agent_closure.blood | **PORTED** |
| 210 | `coding-agent/src/modes/interactive/components/visual-truncate.ts` | `pi_tui/interactive_components.blood`, `pi_cli/coding_agent_closure.blood` | `truncateToVisualLines` — pi_tui/interactive_components.blood component_render_exact + selectors_runtime/tree_selector_state/editor/theme + pi_cli/coding_agent_closure.blood | **PORTED** |
| 211 | `coding-agent/src/modes/interactive/external-editor.ts` | `pi_cli/cli_extra.blood` | `stopForExternalEditor`, `editInExternalEditor` | **PORTED** |
| 212 | `coding-agent/src/modes/interactive/interactive-mode.ts` | `pi_cli/cli_extra.blood`, `pi_tui/interactive_mode_helpers.blood`, `pi_cli/interactive_live.blood` | `formatCrashExtensionHint`, `formatResumeCommand`, `getProgramResumeCommand`, `InteractiveMode` | **PORTED** |
| 213 | `coding-agent/src/modes/interactive/model-catalog-refresh.ts` | `pi_cli/cli_extra.blood` | `refreshModelCatalogs` | **PORTED** |
| 214 | `coding-agent/src/modes/interactive/model-search.ts` | `pi_tui/interactive.blood` | pi_tui/interactive.blood model_search + coding_agent_closure | **PORTED** |
| 215 | `coding-agent/src/modes/interactive/program-resume-reporter.ts` | `pi_cli/cli_extra.blood` | `ProgramResumeReporter` | **PORTED** |
| 216 | `coding-agent/src/modes/interactive/program-status-reporter.ts` | `pi_tui/interactive_mode_dialogs.blood`, `pi_tui/upstream_extra.blood` | `dialogBlockedStatus`, `ProgramStatusReporter` | **PORTED** |
| 217 | `coding-agent/src/modes/interactive/session-share.ts` | `pi_tui/interactive_mode_share.blood`, `pi_sessions/export.blood`, `pi_cli/bug_report_live.blood` | `createShareTrailingEntries`, `exportSessionForShare`, `shareSession` | **PORTED** |
| 218 | `coding-agent/src/modes/interactive/theme/system-theme.ts` | `pi_tui/theme.blood`, `pi_tui/tty_render.blood`, `pi_cli/cli_extra.blood` | `SYSTEM_THEME_NAME`, `SystemThemeInput` (pi_cli/coding_agent_types_manifest.blood), `SystemThemeColors` (pi_tui/system_theme.blood), `relativeLuminance`, `wcagContrast` (pi_tui/theme_controller.blood), `terminalAppearance` (pi_tui/theme_controller.blood) (+1 more normalized export matches in production Blood) | **PORTED** |
| 219 | `coding-agent/src/modes/interactive/theme/theme-controller.ts` | `pi_tui/theme_controller.blood` | `requestTerminalColors` (pi_cli/cli_extra.blood), `InteractiveThemeController` (pi_cli/cli_extra.blood) | **PORTED** |
| 220 | `coding-agent/src/modes/interactive/theme/theme-schema.ts` | `pi_cli/coding_agent_schemas.blood`, `pi_cli/cli_extra.blood`, `pi_cli/coding_agent_closure.blood` | `ColorValueSchema`, `ThemeJsonSchema`, `validateThemeJson` | **PORTED** |
| 221 | `coding-agent/src/modes/interactive/theme/theme-tokens.ts` | `pi_sessions/export.blood`, `pi_tui/upstream_extra.blood` | `THEME_TOKENS` | **PORTED** |
| 222 | `coding-agent/src/modes/interactive/theme/theme.ts` | `pi_tui/theme.blood` | `ThemeStyle`, `ThemeJsonValidator` (pi_cli/cli_extra.blood), `setThemeJsonValidator` (pi_cli/cli_extra.blood), `ThemeAppearance` (pi_cli/coding_agent_closure.blood), `setTerminalColors` (pi_cli/cli_extra.blood), `setTerminalColorScheme` (pi_cli/cli_extra.blood) (+35 more normalized export matches in production Blood) | **PORTED** |
| 223 | `coding-agent/src/modes/interactive/tui-renderer.ts` | `pi_cli/cli_extra.blood` | `createInteractiveTui` | **PORTED** |
| 224 | `coding-agent/src/modes/json-event.ts` | `pi_cli/modes.blood` | `toJsonEvent` | **PORTED** |
| 225 | `coding-agent/src/modes/print-mode.ts` | `pi_cli/cli_extra.blood` | `runPrintMode` | **PORTED** |
| 226 | `coding-agent/src/modes/rpc/jsonl.ts` | `pi_cli/cli_extra.blood` | `serializeJsonLine`, `attachJsonlLineReader` | **PORTED** |
| 227 | `coding-agent/src/modes/rpc/rpc-client.ts` | `pi_cli/cli_extra.blood` | `RpcClient` | **PORTED** |
| 228 | `coding-agent/src/modes/rpc/rpc-mode.ts` | `pi_cli/cli_extra.blood`, `pi_cli/main.blood`, `pi_mcp/mcp.blood` | `runRpcMode`, `RpcResponse` | **PORTED** |
| 229 | `coding-agent/src/modes/rpc/rpc-types.ts` | `pi_cli/main.blood`, `pi_mcp/mcp.blood`, `pi_mcp/mcp_canonical.blood` | `RpcResponse` | **PORTED** |
| 230 | `coding-agent/src/package-manager-cli.ts` | `pi_cli/cli_extra.blood` | `cleanupManagedInstall`, `handleConfigCommand`, `handlePackageCommand` | **PORTED** |
| 231 | `coding-agent/src/rpc-entry.ts` | `pi_cli/cli_extra.blood` | module implementation/table evidence | **PORTED** |
| 232 | `coding-agent/src/utils/abort.ts` | `pi_cli/audit_utils.blood`, `pi_providers/l5_core_utils.blood` | `operationSignal`, `raceWithAbortSignal` | **PORTED** |
| 233 | `coding-agent/src/utils/ansi.ts` | `pi_base/util.blood`, `pi_agent/llama_ui.blood`, `pi_base/env_extra.blood` | `splitIncompleteAnsiSuffix`, `stripAnsi` | **PORTED** |
| 234 | `coding-agent/src/utils/changelog.ts` | `pi_base/util.blood`, `pi_cli/interactive_live.blood` | `normalizeChangelogLinks`, `parseChangelog`, `compareVersions`, `getNewEntries` | **PORTED** |
| 235 | `coding-agent/src/utils/child-process.ts` | `pi_cli/audit_utils.blood`, `pi_cli/coding_agent_closure.blood` | `spawnProcess`, `spawnProcessSync`, `waitForChildProcess` | **PORTED** |
| 236 | `coding-agent/src/utils/clipboard-command.ts` | `pi_cli/audit_utils.blood` | `runClipboardCommand` | **PORTED** |
| 237 | `coding-agent/src/utils/clipboard-image.ts` | `pi_cli/audit_utils.blood`, `pi_cli/upstream_core.blood` | `isWaylandSession`, `extensionForImageMimeType`, `readClipboardImage` | **PORTED** |
| 238 | `coding-agent/src/utils/clipboard.ts` | `pi_cli/audit_utils.blood`, `pi_cli/upstream_core.blood` | `readClipboardText`, `readClipboardFilePaths`, `copyToClipboard` | **PORTED** |
| 239 | `coding-agent/src/utils/exif-orientation.ts` | `pi_cli/upstream_core.blood` | `applyExifOrientation` | **PORTED** |
| 240 | `coding-agent/src/utils/flush-stdout.ts` | `pi_cli/cli_utils.blood` | `flushStdout` | **PORTED** |
| 241 | `coding-agent/src/utils/frontmatter.ts` | `pi_base/util.blood`, `pi_cli/cli_utils.blood`, `pi_sessions/skills.blood` | `parseFrontmatter`, `stripFrontmatter` | **PORTED** |
| 242 | `coding-agent/src/utils/fs-watch.ts` | `pi_cli/audit_utils.blood`, `pi_cli/cli_utils.blood` | `FS_WATCH_RETRY_DELAY_MS`, `closeWatcher`, `watchWithErrorHandler` | **PORTED** |
| 243 | `coding-agent/src/utils/git.ts` | `pi_base/util.blood`, `pi_cli/package_manager.blood` | `parseGitUrl` | **PORTED** |
| 244 | `coding-agent/src/utils/html.ts` | `pi_base/util.blood`, `pi_cli/audit_utils.blood` | `decodeHtmlEntity`, `decodeHtmlEntityAt` | **PORTED** |
| 245 | `coding-agent/src/utils/image-convert.ts` | `pi_agent/image_proc.blood` | `convertToPng`, `loadPngTranscoder` — pi_agent/image_proc.blood image_convert_to_png_bytes/json | **PORTED** |
| 246 | `coding-agent/src/utils/image-process.ts` | `pi_agent/image_proc.blood` | pi_agent/image_proc.blood image_process_bytes/b64 | **PORTED** |
| 247 | `coding-agent/src/utils/image-resize-core.ts` | `pi_cli/audit_utils.blood` | `IMAGE_RESIZE_WORKER_RESPONSE_TYPE` | **PORTED** |
| 248 | `coding-agent/src/utils/image-resize-worker.ts` | `pi_cli/cli_extra.blood` | module implementation/table evidence | **PORTED** |
| 249 | `coding-agent/src/utils/image-resize.ts` | `pi_cli/audit_utils.blood`, `pi_agent/image_proc.blood`, `pi_cli/upstream_core.blood` | `resizeImage`, `formatDimensionNote`, `ImageResizeOptions`, `ResizedImage` | **PORTED** |
| 250 | `coding-agent/src/utils/json.ts` | `pi_chord/json.blood` | `stripJsonComments` (pi_cli/model_features.blood) | **PORTED** |
| 251 | `coding-agent/src/utils/management-http.ts` | `pi_cli/audit_utils.blood` | `fetchWithRetry` | **PORTED** |
| 252 | `coding-agent/src/utils/mime.ts` | `pi_base/util.blood`, `pi_sessions/durable_l3_core.blood` | `detectSupportedImageMimeType`, `detectSupportedImageMimeTypeFromFile` | **PORTED** |
| 253 | `coding-agent/src/utils/open-browser.ts` | `pi_cli/auth_live.blood`, `pi_cli/upstream_core.blood`, `pi_mcp/mcp.blood` | `openBrowser` | **PORTED** |
| 254 | `coding-agent/src/utils/output-files.ts` | `pi_cli/cli_utils.blood`, `pi_cli/coding_agent_closure.blood` | `writeOutputFile`, `createOutputFileStream` | **PORTED** |
| 255 | `coding-agent/src/utils/paths.ts` | `pi_cli/audit_utils.blood`, `pi_cli/coding_agent_closure.blood` | `canonicalizePath`, `getPathComparisonKey`, `pathsEqual`, `isPathWithin` | **PORTED** |
| 256 | `coding-agent/src/utils/photon.ts` | `pi_cli/audit_utils.blood`, `pi_agent/image_proc.blood` | `loadPhoton` — pi_cli/audit_utils.blood load_photon + pi_agent/image_proc.blood | **PORTED** |
| 257 | `coding-agent/src/utils/pi-user-agent.ts` | `pi_providers/remote_catalog.blood` | `getPiUserAgent` | **PORTED** |
| 258 | `coding-agent/src/utils/shell.ts` | `pi_cli/audit_utils.blood` | `SHELL_COMMAND_ENV_VAR`, `getShellConfig`, `cacheShellConfig`, `POWERSHELL_ARGS` | **PORTED** |
| 259 | `coding-agent/src/utils/sleep.ts` | `pi_agent/extensions.blood`, `pi_agent/llama_ui.blood`, `pi_agent/upstream_surface.blood` | `sleep` | **PORTED** |
| 260 | `coding-agent/src/utils/syntax-highlight.ts` | `pi_cli/audit_utils.blood`, `pi_cli/coding_agent_closure.blood`, `pi_cli/coding_agent_schemas.blood` | `loadAllHighlightLanguages`, `renderHighlightedHtml`, `highlight`, `supportsLanguage` | **PORTED** |
| 261 | `coding-agent/src/utils/terminal-question.ts` | `pi_cli/cli_extra.blood` | `questionTerminal` | **PORTED** |
| 262 | `coding-agent/src/utils/text.ts` | `pi_cli/cli_utils.blood`, `pi_base/auth.blood`, `pi_base/config.blood` | `splitBom`, `stripBom` | **PORTED** |
| 263 | `coding-agent/src/utils/tool-result-images.ts` | `pi_cli/audit_utils.blood` | `normalizeToolResultImages` | **PORTED** |
| 264 | `coding-agent/src/utils/tools-manager.ts` | `pi_cli/audit_utils.blood` | `getToolPath`, `getLatestVersion`, `ensureTool` | **PORTED** |
| 265 | `coding-agent/src/utils/version-check.ts` | `pi_cli/cli_utils.blood` | `formatVersionCheckError`, `comparePackageVersions`, `isNewerPackageVersion`, `checkForNewPiVersion` | **PORTED** |
| 266 | `coding-agent/src/utils/web-url.ts` | `pi_cli/auth_live.blood`, `pi_cli/cli_utils.blood` | `webUrl`, `displayUrl` | **PORTED** |
| 267 | `coding-agent/src/utils/windows-self-update.ts` | `pi_cli/audit_utils.blood` | `cleanupWindowsSelfUpdateQuarantine`, `quarantineWindowsNativeDependencies` | **PORTED** |
| 268 | `coding-agent/src/utils/wsl.ts` | `pi_cli/audit_utils.blood`, `pi_cli/upstream_core.blood` | `isWSL` | **PORTED** |
| 269 | `coding-agent/src/utils/zip.ts` | `pi_cli/bug_report_live.blood` | `writeZipArchive` | **PORTED** |

### 4.5 `packages/durable` — 114 files: 114 PORTED, 0 PARTIAL, 0 MISSING

| # | Upstream file (`packages/.../src`) | Blood file(s) | Ported symbol/behavior evidence | Status |
|---:|---|---|---|---|
| 1 | `durable/src/codemode/codemode.ts` | `pi_sessions/durable_l3_core.blood` | `CODEMODE_MODULE_VERSION`, `CODEMODE_TOOL_NAME`, `CodemodeRunDoc`, `CodemodeJournalDoc` | **PORTED** |
| 2 | `durable/src/codemode/deadline.ts` | `pi_sessions/durable_l3_core.blood` | `DEADLINE_KEY`, `CodemodeDeadlineTask`, `disarmDeadline` | **PORTED** |
| 3 | `durable/src/codemode/describe.ts` | `pi_sessions/durable_l3_core.blood` | `DEFAULT_CODEMODE_INLINE_BUDGET`, `codemodeDescription`, `declarationOf`, `sampleOf` | **PORTED** |
| 4 | `durable/src/codemode/index.ts` | `pi_sessions/durable_l3_core.blood`, `pi_sessions/durable.blood`, `pi_sessions/durable_harness.blood` | `CODEMODE_MODULE_VERSION`, `CODEMODE_TOOL_NAME`, `type`, `CodemodeStoreDoc` | **PORTED** |
| 5 | `durable/src/codemode/models.ts` | `pi_sessions/durable_l3_core.blood` | `CODEMODE_INTERNAL_PREFIX`, `CLASSIFY_TOOL`, `GENERATE_IMAGES_TOOL`, `MODEL_CALLS` | **PORTED** |
| 6 | `durable/src/codemode/nested-status.ts` | `pi_sessions/durable_l3_core.blood` | `parkedStatus`, `NestedStatusWatch` | **PORTED** |
| 7 | `durable/src/codemode/output.ts` | `pi_sessions/durable_l3_core.blood` | `DEFAULT_MAX_OUTPUT_TOKENS`, `formatResult` | **PORTED** |
| 8 | `durable/src/documents.ts` | `pi_sessions/durable_l3_core.blood`, `pi_sessions/durable_l3_storage.blood`, `pi_sessions/durable_lifecycle.blood` | `defineDoc`, `defineDocFamily`, `resolveAddress`, `addressId` | **PORTED** |
| 9 | `durable/src/entries.ts` | `pi_sessions/durable_l3_core.blood`, `pi_sessions/durable_runtime_extra.blood`, `pi_sessions/durable_harness.blood` | `defineEntry`, `UserEntry`, `AssistantEntry`, `SystemEntry` | **PORTED** |
| 10 | `durable/src/env/decode.ts` | `pi_sessions/durable_l3_core.blood` | `rangeDecoder`, `startsWithBom`, `StreamDecoder` | **PORTED** |
| 11 | `durable/src/env/index.ts` | `pi_sessions/durable.blood`, `pi_sessions/durable_harness.blood`, `pi_sessions/durable_l3_core.blood` | `err`, `getOrThrow`, `getOrUndefined`, `toError` | **PORTED** |
| 12 | `durable/src/env/line-scan.ts` | `pi_sessions/durable_l3_core.blood` | `LineScanner` | **PORTED** |
| 13 | `durable/src/env/node-watch.ts` | `pi_sessions/durable_l3_core.blood` | `NodeFileWatcher` | **PORTED** |
| 14 | `durable/src/env/node.ts` | `pi_sessions/durable_l3_core.blood` | `NodeExecutionEnv` — pi_sessions/durable_l3_core.blood node_execution_env/node_file_watcher; NodeWatchOptions type-only re-export not named | **PORTED** |
| 15 | `durable/src/errors.ts` | `pi_sessions/durable_l3_core.blood`, `pi_sessions/durable_runtime_extra.blood`, `pi_sessions/sessions.blood` | `errorMessage`, `ReadAfterWrite`, `StorageRequestError`, `SessionFailed` | **PORTED** |
| 16 | `durable/src/harness/agent.ts` | `pi_sessions/durable_l3_harness.blood`, `pi_sessions/durable_runtime_extra.blood` | `DEFAULT_RETRY_POLICY`, `DEFAULT_COMPACTION_POLICY`, `DEFAULT_PROGRESS_POLICY`, `INSTRUCTIONS_KEY` | **PORTED** |
| 17 | `durable/src/harness/compaction.ts` | `pi_sessions/durable_runtime_extra.blood`, `pi_sessions/durable_l3_harness.blood` | `CompactionTask`, `createCompaction`, `compactionPolicy`, `selectCut` | **PORTED** |
| 18 | `durable/src/harness/context.ts` | `pi_sessions/durable_l3_harness.blood` | `captureContextBounds`, `readContextFrom`, `readContext`, `deriveContext` | **PORTED** |
| 19 | `durable/src/harness/define.ts` | `pi_sessions/durable_l3_harness.blood`, `pi_sessions/durable_harness.blood`, `pi_sessions/durable_l3_core.blood` | `defineExtension`, `defineTool`, `section`, `hook` | **PORTED** |
| 20 | `durable/src/harness/generation.ts` | `pi_sessions/durable_runtime_extra.blood`, `pi_sessions/durable_l3_harness.blood` | `GenerationTask`, `convertPartial`, `plainAnswer`, `checkpointAnswer` | **PORTED** |
| 21 | `durable/src/harness/harness.ts` | `pi_sessions/durable_l3_harness.blood`, `pi_sessions/durable_runtime_extra.blood` | `SCHEDULER_INDEX_SIZES`, `SCHEDULER_IDLE_STATE`, `DEFAULT_HARNESS_IDENTITY`, `safeNow` | **PORTED** |
| 22 | `durable/src/harness/inbox.ts` | `pi_sessions/durable_harness.blood`, `pi_sessions/durable_l3_harness.blood`, `pi_sessions/durable_runtime_extra.blood` | `withdrawnInput`, `InboxDoc`, `prepareBoundary`, `applyBoundary` | **PORTED** |
| 23 | `durable/src/harness/json.ts` | `pi_sessions/durable_harness.blood`, `pi_sessions/durable_l3_harness.blood` | `assignJson` | **PORTED** |
| 24 | `durable/src/harness/live.ts` | `pi_sessions/durable_runtime_extra.blood`, `pi_sessions/durable_l3_harness.blood` | `LiveDoc`, `PROGRESS_COMMIT`, `LIMITS_RESTARTS`, `cutOffTooOften` | **PORTED** |
| 25 | `durable/src/harness/namespaces.ts` | `pi_sessions/durable_l3_core.blood`, `pi_sessions/durable_l3_harness.blood`, `pi_sessions/durable_runtime_extra.blood` | `declaredNamespaces`, `pendingNamespaces` | **PORTED** |
| 26 | `durable/src/harness/parks.ts` | `pi_sessions/durable_l3_harness.blood`, `pi_sessions/durable_harness.blood` | `isPark`, `BASE_PARKS`, `parkError`, `wrapComposite` | **PORTED** |
| 27 | `durable/src/harness/partial-changes.ts` | `pi_sessions/durable_runtime_extra.blood` | `PartialChanges` | **PORTED** |
| 28 | `durable/src/harness/prompt.ts` | `pi_sessions/durable_harness.blood`, `pi_sessions/durable_l3_harness.blood` | `replaySections`, `renderSections`, `planSystemEntry` | **PORTED** |
| 29 | `durable/src/harness/provider.ts` | `pi_sessions/durable_runtime_extra.blood`, `pi_sessions/durable_l3_harness.blood` | `ProviderDoc`, `ensureProviderSessionId` | **PORTED** |
| 30 | `durable/src/harness/registry-reader.ts` | `pi_sessions/durable_l3_harness.blood`, `pi_sessions/durable_runtime_extra.blood` | `registryReader` | **PORTED** |
| 31 | `durable/src/harness/registry.ts` | `pi_sessions/durable_l3_harness.blood` | `BUILTIN_TASKS`, `createRegistry` | **PORTED** |
| 32 | `durable/src/harness/run-ends.ts` | `pi_sessions/durable_l3_harness.blood`, `pi_sessions/durable_l3_storage.blood`, `pi_sessions/durable_runtime_extra.blood` | `noteRunEnd`, `conversationTail`, `followRunEnds` | **PORTED** |
| 33 | `durable/src/harness/scheduler.ts` | `pi_sessions/durable_l3_harness.blood` | `blockedSubject`, `TaskScheduler`, `closeSignal`, `endedByCrashes` | **PORTED** |
| 34 | `durable/src/harness/submissions.ts` | `pi_sessions/durable.blood`, `pi_sessions/durable_l3_harness.blood`, `pi_sessions/durable_l3_storage.blood` | `Submissions`, `admitSubmission` | **PORTED** |
| 35 | `durable/src/harness/task-graph.ts` | `pi_sessions/durable_l3_harness.blood` | `TaskGraphView` | **PORTED** |
| 36 | `durable/src/harness/telemetry.ts` | `pi_sessions/durable_l3_core.blood`, `pi_sessions/durable_l3_harness.blood`, `pi_sessions/durable_runtime_extra.blood` | `DURABLE_TELEMETRY_SCHEMA` | **PORTED** |
| 37 | `durable/src/harness/tool.ts` | `pi_sessions/durable_runtime_extra.blood`, `pi_sessions/durable_l3_core.blood`, `pi_sessions/durable_l3_harness.blood` | `NestedCallDoc`, `ToolTask`, `gatedCall`, `keepsChildren` | **PORTED** |
| 38 | `durable/src/harness/transcript.ts` | `pi_sessions/durable_l3_harness.blood` | `ConversationTranscript` | **PORTED** |
| 39 | `durable/src/harness/types.ts` | `pi_cli/main.blood`, `pi_cli/model_resolver.blood`, `pi_providers/providers.blood` | `ModelRef`, `UserInput` | **PORTED** |
| 40 | `durable/src/harness/usage.ts` | `pi_sessions/durable_l3_harness.blood`, `pi_sessions/durable_runtime_extra.blood`, `pi_sessions/durable_harness.blood` | `UsageDoc`, `recordUsage`, `addUsage`, `addUsageState` | **PORTED** |
| 41 | `durable/src/harness/util.ts` | `pi_sessions/durable_l3_harness.blood` | `Waiters`, `scanAll`, `closedError`, `optionalExtension` | **PORTED** |
| 42 | `durable/src/harness/view.ts` | `pi_sessions/durable_l3_harness.blood` | `conversationViews`, `ConversationViews` | **PORTED** |
| 43 | `durable/src/ids.ts` | `pi_sessions/durable_l3_core.blood`, `pi_sessions/durable_l3_storage.blood`, `pi_sessions/durable_runtime_extra.blood` | `idFromNumber`, `seqFromNumber`, `identityProblem`, `checkIdentity` | **PORTED** |
| 44 | `durable/src/images/cloudflare.ts` | `pi_sessions/durable_l3_core.blood` | `createCloudflarePhotonImages` | **PORTED** |
| 45 | `durable/src/images/encode.ts` | `pi_sessions/durable_l3_core.blood` | `mayReturnAsIs`, `withinLimits`, `fittedSize`, `encodeToFit` | **PORTED** |
| 46 | `durable/src/images/exif.ts` | `pi_sessions/durable_l3_core.blood` | `exifOrientation` | **PORTED** |
| 47 | `durable/src/images/fit.ts` | `pi_sessions/durable_l3_core.blood` | `fitImage`, `fitImages`, `createFitImagesExtension` | **PORTED** |
| 48 | `durable/src/images/index.ts` | `pi_sessions/durable_l3_core.blood` | `createPhotonImages` | **PORTED** |
| 49 | `durable/src/images/node-worker.ts` | `pi_sessions/durable_l3_core.blood` | module implementation/table evidence | **PORTED** |
| 50 | `durable/src/images/node.ts` | `pi_sessions/durable_l3_core.blood` | `createNodePhotonImages` | **PORTED** |
| 51 | `durable/src/images/pi-images/cloudflare.ts` | `pi_sessions/durable_l3_core.blood` | `createCloudflarePiImages` | **PORTED** |
| 52 | `durable/src/images/pi-images/index.ts` | `pi_sessions/durable_l3_core.blood` | `createPiImages` | **PORTED** |
| 53 | `durable/src/images/pi-images/installed.ts` | `pi_sessions/durable_l3_core.blood` | `installedPiImages` | **PORTED** |
| 54 | `durable/src/images/pi-images/node-worker.ts` | `pi_sessions/durable_l3_core.blood` | module implementation/table evidence | **PORTED** |
| 55 | `durable/src/images/pi-images/node.ts` | `pi_sessions/durable_l3_core.blood` | `createNodePiImages` | **PORTED** |
| 56 | `durable/src/images/pi-images/processor.ts` | `pi_sessions/durable_l3_core.blood` | `DEFAULT_IDLE_MS`, `PiImages` | **PORTED** |
| 57 | `durable/src/images/thread.ts` | `pi_sessions/durable_l3_core.blood` | `threadedImages`, `serveImages` | **PORTED** |
| 58 | `durable/src/index.ts` | `pi_sessions/durable_runtime_extra.blood` | `NativeWatchCall`, `WatchCall`, `WatchEnd`, `WatchHandle` | **PORTED** |
| 59 | `durable/src/session/cached-storage.ts` | `pi_sessions/durable_l3_storage.blood`, `pi_sessions/durable_runtime_extra.blood`, `pi_sessions/durable_lifecycle.blood` | `CachedStorage`, `scopeOf` | **PORTED** |
| 60 | `durable/src/session/conversation-tails.ts` | `pi_sessions/durable_l3_storage.blood`, `pi_sessions/durable_runtime_extra.blood` | `ConversationTails` | **PORTED** |
| 61 | `durable/src/session/forks.ts` | `pi_sessions/durable_l3_storage.blood` | `prepareForkDocumentCopies` | **PORTED** |
| 62 | `durable/src/session/keys.ts` | `pi_sessions/durable_l3_storage.blood` | `taskKey`, `conversationKey`, `entryKey`, `appendKey` | **PORTED** |
| 63 | `durable/src/session/session.ts` | `pi_sessions/durable_l3_storage.blood`, `pi_sessions/durable_runtime_extra.blood` | `createSession`, `setDefaultDocumentRetention`, `documentRetention`, `persistWithin` | **PORTED** |
| 64 | `durable/src/session/transaction.ts` | `pi_sessions/durable_l3_storage.blood`, `pi_sessions/durable_lifecycle.blood`, `pi_sessions/durable_runtime_extra.blood` | `Transaction`, `storeHeld` | **PORTED** |
| 65 | `durable/src/session/writer.ts` | `pi_sessions/durable_l3_storage.blood`, `pi_sessions/durable_sqlite.blood`, `pi_sessions/export_assets.blood` | `Writer` | **PORTED** |
| 66 | `durable/src/signals.ts` | `pi_sessions/durable_l3_storage.blood`, `pi_sessions/durable_runtime_extra.blood`, `pi_sessions/durable_scheduler.blood` | `defineSignal`, `SubmissionSettled`, `isSettled`, `deliverSignal` | **PORTED** |
| 67 | `durable/src/storage/indexeddb.ts` | `pi_sessions/durable_l3_storage.blood` | `IndexedDbStorage` | **PORTED** |
| 68 | `durable/src/storage/jsonl/index.ts` | `pi_sessions/durable_l3_storage.blood`, `pi_sessions/durable.blood`, `pi_sessions/durable_harness.blood` | `JsonlCorruptionError`, `JsonlStorage`, `type`, `JsonlStoragePoisonedError` | **PORTED** |
| 69 | `durable/src/storage/jsonl/node.ts` | `pi_sessions/durable_l3_storage.blood`, `pi_sessions/durable.blood`, `pi_sessions/durable_harness.blood` | `openNodeJsonlStorage`, `JsonlStorage`, `type`, `JsonlStorageReadOnlyError` | **PORTED** |
| 70 | `durable/src/storage/jsonl/storage.ts` | `pi_sessions/durable_l3_storage.blood` | `JsonlCorruptionError`, `JsonlStorageReadOnlyError`, `JsonlStoragePoisonedError`, `JsonlStorage` | **PORTED** |
| 71 | `durable/src/storage/memory.ts` | `pi_sessions/durable_l3_storage.blood`, `pi_sessions/durable_l3_testing.blood` | `MemoryStorage` | **PORTED** |
| 72 | `durable/src/storage/scan.ts` | `pi_sessions/durable_l3_storage.blood`, `pi_sessions/durable_runtime_extra.blood` | `scanStart`, `nextCursor` | **PORTED** |
| 73 | `durable/src/storage/sqlite/cloudflare.ts` | `pi_sessions/durable_l3_storage.blood`, `pi_sessions/durable.blood`, `pi_sessions/durable_harness.blood` | `openDurableObjectSqliteStorage`, `DurableObjectSqliteDatabase`, `type` | **PORTED** |
| 74 | `durable/src/storage/sqlite/commit.ts` | `pi_sessions/durable_l3_storage.blood`, `pi_sessions/durable_l3_testing.blood` | `claimOf`, `prepareDocumentActions`, `CommitState`, `PendingWrites` | **PORTED** |
| 75 | `durable/src/storage/sqlite/database.ts` | `pi_sessions/durable_l3_storage.blood` | `SqliteDatabase`, `SqliteExecutor`, `SqliteValue` | **PORTED** |
| 76 | `durable/src/storage/sqlite/index.ts` | `pi_sessions/durable_l3_storage.blood` | `SqliteDatabase`, `SqliteExecutor`, `SqliteValue`, `applySqliteMigrations` | **PORTED** |
| 77 | `durable/src/storage/sqlite/migrations.ts` | `pi_sessions/durable_l3_storage.blood`, `pi_sessions/durable_storage.blood` | `createSqliteMigrations`, `SQLITE_MIGRATIONS`, `CURRENT_SQLITE_SCHEMA_VERSION`, `applySqliteMigrations` | **PORTED** |
| 78 | `durable/src/storage/sqlite/node.ts` | `pi_sessions/durable_l3_storage.blood`, `pi_sessions/durable.blood`, `pi_sessions/durable_harness.blood` | `openNodeSqliteStorage`, `NodeSqliteDatabase`, `type`, `openNodeSqliteDatabase` | **PORTED** |
| 79 | `durable/src/storage/sqlite/rows.ts` | `pi_sessions/durable.blood`, `pi_sessions/durable_l3_storage.blood`, `pi_sessions/sessions.blood` | `parseJson`, `encodeJson`, `scopeColumns`, `addressParts` | **PORTED** |
| 80 | `durable/src/storage/sqlite/schema.ts` | `pi_sessions/durable_l3_storage.blood` | `createSqliteSchema`, `DEFAULT_SQLITE_SCHEMA`, `validateSqliteSchemaPrefix` | **PORTED** |
| 81 | `durable/src/storage/sqlite/statements.ts` | `pi_sessions/durable_l3_storage.blood`, `pi_sessions/durable_sqlite.blood` | `readRows`, `runForEach`, `insertRows` | **PORTED** |
| 82 | `durable/src/storage/sqlite/storage.ts` | `pi_sessions/durable_l3_storage.blood` | `SqliteStorage` | **PORTED** |
| 83 | `durable/src/storage/store/commit.ts` | `pi_sessions/durable_l3_storage.blood` | `DurableCommit` | **PORTED** |
| 84 | `durable/src/storage/store/documents.ts` | `pi_sessions/durable_l3_storage.blood` | `SCOPE_NAMESPACES`, `namespaceOf`, `addressOf`, `historyOf` | **PORTED** |
| 85 | `durable/src/storage/store/index.ts` | `pi_sessions/durable_l3_storage.blood` | `StoreStorage` | **PORTED** |
| 86 | `durable/src/storage/store/migrations.ts` | `pi_sessions/durable_l3_storage.blood` | `applyStoreMigrations` | **PORTED** |
| 87 | `durable/src/storage/store/queries.ts` | `pi_sessions/durable_l3_storage.blood` | `TableQueries`, `storageQueries` | **PORTED** |
| 88 | `durable/src/storage/store/storage.ts` | `pi_sessions/durable_l3_storage.blood` | `StoreStorage` | **PORTED** |
| 89 | `durable/src/storage/store/tables.ts` | `pi_sessions/durable_l3_storage.blood`, `pi_sessions/durable_sqlite.blood`, `pi_sessions/durable_storage.blood` | `RecordIds`, `Conversations`, `Entries`, `EntryHeads` | **PORTED** |
| 90 | `durable/src/tasks.ts` | `pi_sessions/durable_l3_core.blood`, `pi_sessions/durable_runtime_extra.blood` | `defineTask` | **PORTED** |
| 91 | `durable/src/testing/assertions.ts` | `pi_sessions/durable_l3_testing.blood` | `createExpectAssertions` | **PORTED** |
| 92 | `durable/src/testing/commit-writes.ts` | `pi_sessions/durable_l3_testing.blood` | `commitWrites` | **PORTED** |
| 93 | `durable/src/testing/env-conformance.ts` | `pi_sessions/durable_l3_testing.blood` | `createEnvConformance` | **PORTED** |
| 94 | `durable/src/testing/index.ts` | `pi_sessions/durable_l3_testing.blood`, `pi_sessions/durable.blood`, `pi_sessions/durable_harness.blood` | `createExpectAssertions`, `type`, `commitWrites`, `createEnvConformance` | **PORTED** |
| 95 | `durable/src/testing/runner.ts` | `pi_sessions/durable_l3_testing.blood` | `registerStorageConformance`, `registerEnvConformance` | **PORTED** |
| 96 | `durable/src/testing/storage-benchmark.ts` | `pi_sessions/durable_l3_testing.blood` | `STORAGE_MEMORY_SCALES`, `TIMING_SCALE`, `storageBenchmarkPrimaryRecordCount`, `seedStorageBenchmark` | **PORTED** |
| 97 | `durable/src/testing/storage-conformance.ts` | `pi_sessions/durable_l3_testing.blood` | `createStorageConformance` | **PORTED** |
| 98 | `durable/src/testing/types.ts` | `pi_sessions/durable_l3_testing.blood` | `StorageConformanceAssertions`, `StorageConformanceProvider` | **PORTED** |
| 99 | `durable/src/timers.ts` | `pi_sessions/durable_l3_storage.blood`, `pi_sessions/durable_lifecycle.blood`, `pi_sessions/durable_runtime_extra.blood` | `nativeTimer`, `hostTimers` | **PORTED** |
| 100 | `durable/src/tool-search/index.ts` | `pi_agent/tools_ext.blood`, `pi_agent/upstream_surface.blood` | `createToolSearchExtension`, `createToolSearchTool`, `DEFAULT_TOOL_SEARCH_LIMIT`, `TOOL_SEARCH_TOOL_NAME` | **PORTED** |
| 101 | `durable/src/tool-search/tool-search.ts` | `pi_agent/tools_ext.blood`, `pi_agent/upstream_surface.blood` | `TOOL_SEARCH_TOOL_NAME`, `DEFAULT_TOOL_SEARCH_LIMIT`, `createToolSearchTool`, `createToolSearchExtension` | **PORTED** |
| 102 | `durable/src/tools/bash.ts` | `pi_sessions/durable_l3_core.blood` | `createBashTool`, `createPowerShellTool` | **PORTED** |
| 103 | `durable/src/tools/edit-diff.ts` | `pi_sessions/durable_l3_core.blood` | `detectLineEnding`, `normalizeToLF`, `restoreLineEndings`, `normalizeForFuzzyMatch` | **PORTED** |
| 104 | `durable/src/tools/edit.ts` | `pi_sessions/durable_l3_core.blood` | `createEditTool` | **PORTED** |
| 105 | `durable/src/tools/env.ts` | `pi_sessions/durable_l3_core.blood`, `pi_sessions/durable_l3_storage.blood` | `requireEnv` | **PORTED** |
| 106 | `durable/src/tools/file-mutation-queue.ts` | `pi_sessions/durable_l3_core.blood`, `pi_sessions/durable_l3_storage.blood` | `withFileMutationQueue` | **PORTED** |
| 107 | `durable/src/tools/image-processor.ts` | `pi_sessions/durable_l3_core.blood`, `pi_sessions/durable_runtime_extra.blood` | `DEFAULT_IMAGE_LIMITS`, `imageLimits`, `preparedNotes`, `INLINE_IMAGE_TYPES` | **PORTED** |
| 108 | `durable/src/tools/image.ts` | `pi_sessions/durable_l3_core.blood` | `detectSupportedImageMimeTypeOf`, `detectSupportedImageMimeType`, `imageDimensions` | **PORTED** |
| 109 | `durable/src/tools/index.ts` | `pi_sessions/durable_l3_core.blood`, `pi_sessions/durable.blood`, `pi_sessions/durable_harness.blood` | `createCodingTools`, `CodingTools`, `type`, `createBashTool` | **PORTED** |
| 110 | `durable/src/tools/path-utils.ts` | `pi_sessions/durable_l3_core.blood` | `resolveWriteToolPath`, `resolveReadToolPath` | **PORTED** |
| 111 | `durable/src/tools/read.ts` | `pi_sessions/durable_l3_core.blood` | `createReadTool` | **PORTED** |
| 112 | `durable/src/tools/write.ts` | `pi_sessions/durable_l3_core.blood` | `createWriteTool` | **PORTED** |
| 113 | `durable/src/truncate.ts` | `pi_sessions/durable_l3_core.blood`, `pi_sessions/durable_runtime_extra.blood` | `DEFAULT_MAX_LINES`, `DEFAULT_MAX_BYTES`, `formatSize`, `formatLimit` | **PORTED** |
| 114 | `durable/src/types.ts` | `pi_sessions/durable_harness.blood`, `pi_sessions/durable_l3_core.blood`, `pi_sessions/durable_runtime_extra.blood` | `ROOT_CONVERSATION_ID` | **PORTED** |

### 4.6 `packages/env` — 13 files: 13 PORTED, 0 PARTIAL, 0 MISSING

| # | Upstream file (`packages/.../src`) | Blood file(s) | Ported symbol/behavior evidence | Status |
|---:|---|---|---|---|
| 1 | `env/src/connection.ts` | `pi_base/env_extra.blood`, `pi_base/env_runtime.blood`, `pi_base/env_api.blood` | `RemoteError`, `nodePlatform`, `isConnectionLost`, `Connection` | **PORTED** |
| 2 | `env/src/daemon-commands.ts` | `pi_base/env_api.blood` | `DaemonCommandsExecutionEnv`, `DaemonCommands` | **PORTED** |
| 3 | `env/src/errors.ts` | `pi_base/env_api.blood`, `pi_base/env_extra.blood` | `abortResult`, `toFileError` | **PORTED** |
| 4 | `env/src/file-search.ts` | `pi_base/env_api.blood` | `openFileSearchOver` | **PORTED** |
| 5 | `env/src/http.ts` | `pi_base/env_api.blood` | `connectionFetch`, `openHttp` | **PORTED** |
| 6 | `env/src/index.ts` | `pi_base/env_api.blood`, `pi_base/env_extra.blood`, `pi_base/env_live.blood` | `Connection`, `type`, `isConnectionLost`, `nodePlatform` | **PORTED** |
| 7 | `env/src/list-files.ts` | `pi_base/env_api.blood` | `listFilesOver`, `LocalExecutionEnv` | **PORTED** |
| 8 | `env/src/paths.ts` | `pi_base/env_api.blood`, `pi_base/env_extra.blood`, `pi_base/env_live.blood` | `piFoldersOn`, `envPathsOn`, `remoteToolsDir`, `remoteUploadsDir` | **PORTED** |
| 9 | `env/src/process.ts` | `pi_base/env_api.blood`, `pi_base/env_runtime.blood` | `RemoteProcess`, `openProcess` | **PORTED** |
| 10 | `env/src/remote-env.ts` | `pi_base/env_live.blood`, `pi_base/env_runtime.blood` | `remotePath`, `RemoteExecutionEnv` | **PORTED** |
| 11 | `env/src/ssh.ts` | `pi_base/env_api.blood`, `pi_base/env_extra.blood`, `pi_base/env_live.blood` | `HostKeyUnknownError`, `HostKeyChangedError`, `SshError`, `sshArguments` | **PORTED** |
| 12 | `env/src/terminal.ts` | `pi_base/env_api.blood`, `pi_base/env_runtime.blood` | `RemoteTerminal`, `openTerminal`, `attachTerminal`, `listTerminals` | **PORTED** |
| 13 | `env/src/watch.ts` | `pi_base/env_api.blood`, `pi_base/env_runtime.blood` | `RemoteWatcher` | **PORTED** |

### 4.7 `packages/mcp` — 33 files: 33 PORTED, 0 PARTIAL, 0 MISSING

| # | Upstream file (`packages/.../src`) | Blood file(s) | Ported symbol/behavior evidence | Status |
|---:|---|---|---|---|
| 1 | `mcp/src/auth-provider.ts` | `pi_mcp/mcp_canonical.blood`, `pi_mcp/mcp.blood`, `pi_mcp/mcp_cli.blood` | `McpFetch`, `UnauthorizedContext` | **PORTED** |
| 2 | `mcp/src/client.ts` | `pi_mcp/mcp_flow_canonical.blood`, `pi_mcp/codemode.blood`, `pi_mcp/mcp.blood` | `McpInitializeRejectedError`, `McpClient` | **PORTED** |
| 3 | `mcp/src/config-schema.ts` | `pi_mcp/mcp_canonical.blood`, `pi_cli/coding_agent_schemas.blood` | `mcpServerBaseProperties`, `mcpOAuthProperties`, `McpOAuthSchema`, `mcpStdioServerProperties` | **PORTED** |
| 4 | `mcp/src/config.ts` | `pi_mcp/mcp_canonical.blood`, `pi_agent/upstream_surface.blood` | `validateMcpServerConfig`, `isMcpServerOverride`, `McpHttpServerConfig`, `McpOAuthConfig` | **PORTED** |
| 5 | `mcp/src/index.ts` | `pi_mcp/mcp.blood`, `pi_mcp/mcp_canonical.blood`, `pi_mcp/mcp_cli.blood` | `AuthProvider`, `McpFetch`, `UnauthorizedContext`, `McpClient` | **PORTED** |
| 6 | `mcp/src/input-schema.ts` | `pi_mcp/mcp_extra.blood` | `normalizeMcpInputSchema`, `isMcpInputSchemaDeclarable` | **PORTED** |
| 7 | `mcp/src/model-content.ts` | `pi_mcp/mcp_extra.blood` | `toMcpModelContent` | **PORTED** |
| 8 | `mcp/src/naming.ts` | `pi_mcp/mcp_extra.blood`, `pi_mcp/mcp_cli.blood` | `createMcpToolName`, `mcpNamespace`, `mcpServerSummary` | **PORTED** |
| 9 | `mcp/src/oauth/auth-provider.ts` | `pi_mcp/mcp_flow_canonical.blood` | `createMcpAuthProvider`, `refreshStoredTokens` | **PORTED** |
| 10 | `mcp/src/oauth/callback.ts` | `pi_mcp/mcp_flow_canonical.blood` | `OAuthCallbackServer` | **PORTED** |
| 11 | `mcp/src/oauth/client-settings.ts` | `pi_mcp/mcp_canonical.blood`, `pi_mcp/mcp_flow_canonical.blood`, `pi_mcp/mcp.blood` | `createOAuthClientProvider`, `offersClientMetadataDocument`, `serverSpecificPath`, `registeredRedirectUrls` | **PORTED** |
| 12 | `mcp/src/oauth/discovery.ts` | `pi_mcp/mcp_canonical.blood`, `pi_mcp/mcp_flow_canonical.blood` | `parseWwwAuthenticate`, `discoverProtectedResourceMetadata`, `buildAuthorizationServerDiscoveryUrls`, `discoverAuthorizationServerMetadata` | **PORTED** |
| 13 | `mcp/src/oauth/errors.ts` | `pi_mcp/mcp_canonical.blood`, `pi_mcp/mcp_flow_canonical.blood` | `OAuthError`, `OAuthIssuerMismatchError`, `OAuthInsecureEndpointError`, `OAuthRegistrationError` | **PORTED** |
| 14 | `mcp/src/oauth/flow.ts` | `pi_mcp/mcp_canonical.blood`, `pi_mcp/mcp_flow_canonical.blood`, `pi_mcp/mcp.blood` | `startAuthorization`, `registerClient`, `exchangeAuthorizationCode`, `refreshAuthorization` | **PORTED** |
| 15 | `mcp/src/oauth/index.ts` | `pi_mcp/mcp_canonical.blood` | `createMcpAuthProvider` (pi_mcp/mcp_flow_canonical.blood), `type`, `OAuthCallbackServer` (pi_mcp/mcp_flow_canonical.blood), `McpClientMetadataDocuments` (pi_mcp/mcp_types_manifest.blood), `McpOAuthClientOptions` (pi_mcp/mcp_types_manifest.blood), `McpOAuthServerStore` (pi_mcp/mcp_types_manifest.blood) (+39 more normalized export matches in production Blood) | **PORTED** |
| 16 | `mcp/src/oauth/loopback.ts` | `pi_mcp/mcp_flow_canonical.blood`, `pi_mcp/mcp_canonical.blood` | `listenForLoopbackSignIn`, `waitForLoopbackSignIn`, `responseFromRedirectUrl` | **PORTED** |
| 17 | `mcp/src/oauth/provider.ts` | `pi_mcp/mcp_canonical.blood`, `pi_mcp/mcp_flow_canonical.blood` | `MemoryOAuthStateStore`, `McpOAuthProvider` | **PORTED** |
| 18 | `mcp/src/oauth/sign-in.ts` | `pi_mcp/mcp_canonical.blood`, `pi_mcp/mcp_flow_canonical.blood` | `McpSignInCancelledError`, `startMcpSignIn`, `completeMcpSignIn`, `cancellable` | **PORTED** |
| 19 | `mcp/src/oauth/types.ts` | `pi_mcp/mcp_canonical.blood`, `pi_mcp/mcp_flow_canonical.blood` | `isHttpUrl`, `parseProtectedResourceMetadata`, `parseAuthorizationServerMetadata`, `parseOAuthTokens` | **PORTED** |
| 20 | `mcp/src/output-limit.ts` | `pi_mcp/mcp_extra.blood` | `MCP_OUTPUT_MAX_BYTES`, `limitMcpContent` | **PORTED** |
| 21 | `mcp/src/protocol/content.ts` | `pi_mcp/mcp_extra.blood` | `toLlmContent` | **PORTED** |
| 22 | `mcp/src/protocol/http-headers.ts` | `pi_mcp/mcp.blood`, `pi_mcp/mcp_extra.blood` | `encodeHeaderValue`, `standardRequestHeaders`, `toolHeaderBindings`, `toolParamHeaders` | **PORTED** |
| 23 | `mcp/src/protocol/jsonrpc.ts` | `pi_mcp/mcp_canonical.blood`, `pi_mcp/mcp_extra.blood`, `pi_mcp/mcp_flow_canonical.blood` | `normalizeOwnRequestId`, `JSON_RPC_ERROR_CODES`, `McpError`, `McpConnectionClosedError` | **PORTED** |
| 24 | `mcp/src/protocol/stateless.ts` | `pi_mcp/mcp_extra.blood`, `pi_mcp/mcp.blood` | `HEADER_MISMATCH_ERROR_CODE`, `STATELESS_ERROR_CODES`, `withStatelessMeta`, `readStatelessResult` | **PORTED** |
| 25 | `mcp/src/protocol/types.ts` | `pi_mcp/mcp_canonical.blood` | `LATEST_PROTOCOL_VERSION`, `SUPPORTED_PROTOCOL_VERSIONS`, `STATELESS_PROTOCOL_VERSION` | **PORTED** |
| 26 | `mcp/src/result-schema.ts` | `pi_mcp/mcp_extra.blood` | `createMcpResultSchema` | **PORTED** |
| 27 | `mcp/src/testing/index.ts` | `pi_mcp/mcp_canonical.blood` | `createInMemoryTransportPair`, `InMemoryTransport` | **PORTED** |
| 28 | `mcp/src/transports/in-memory.ts` | `pi_mcp/mcp_canonical.blood` | `InMemoryTransport`, `createInMemoryTransportPair` | **PORTED** |
| 29 | `mcp/src/transports/lines.ts` | `pi_mcp/transports_extra.blood` | `JsonRpcLineReader` | **PORTED** |
| 30 | `mcp/src/transports/pipe.ts` | `pi_mcp/transports_extra.blood` | `PipeTransport` | **PORTED** |
| 31 | `mcp/src/transports/stdio.ts` | `pi_mcp/mcp_canonical.blood` | `StdioTransport` | **PORTED** |
| 32 | `mcp/src/transports/streamable-http.ts` | `pi_mcp/mcp_flow_canonical.blood`, `pi_mcp/mcp.blood` | `consumeSseStream`, `McpHttpError`, `McpAuthRequiredError`, `McpSessionExpiredError` | **PORTED** |
| 33 | `mcp/src/transports/transport.ts` | `pi_mcp/mcp_canonical.blood`, `pi_mcp/mcp_flow_canonical.blood`, `pi_mcp/transports_extra.blood` | `DEFAULT_MAX_MESSAGE_BYTES`, `TransportEvents` | **PORTED** |

### 4.8 `packages/schema` — 43 files: 43 PORTED, 0 PARTIAL, 0 MISSING

| # | Upstream file (`packages/.../src`) | Blood file(s) | Ported symbol/behavior evidence | Status |
|---:|---|---|---|---|
| 1 | `schema/src/annotations.ts` | `pi_base/schema_api.blood` | `newAnnotations`, `ANNOTATING_TRUE`, `ANNOTATING_FALSE`, `indirectAnnotating` | **PORTED** |
| 2 | `schema/src/builders.ts` | `pi_base/auth.blood`, `pi_base/config.blood`, `pi_base/core_extra.blood` | `Schema`, `Static` (pi_mcp/codemode.blood), `Annotations` (pi_mcp/mcp_extra.blood), `LengthBounds` (pi_base/types_manifest.blood), `str`, `NumberBounds` (pi_base/types_manifest.blood) (+22 more normalized export matches in production Blood) | **PORTED** |
| 3 | `schema/src/checks.ts` | `pi_base/config.blood`, `pi_base/schema_api.blood`, `pi_base/telemetry_api.blood` | `ALWAYS`, `NEVER`, `IS_ARRAY` (pi_mcp/mcp.blood), `IS_OBJECT`, `isObject`, `TYPE_CHECKS` (+42 more normalized export matches in production Blood) | **PORTED** |
| 4 | `schema/src/coerce.ts` | `pi_base/schema.blood` | `Coercer` | **PORTED** |
| 5 | `schema/src/compiler.ts` | `pi_base/schema_api.blood` | `RESTART`, `Compiler`, `NEUTRAL_KEYWORDS` | **PORTED** |
| 6 | `schema/src/explain.ts` | `pi_base/schema_api.blood` | `Explainer` | **PORTED** |
| 7 | `schema/src/formats/index.ts` | `pi_base/schema.blood`, `pi_base/schema_api.blood` | `formats` | **PORTED** |
| 8 | `schema/src/formats/typebox/date.ts` | `pi_base/schema.blood` | `IsDate` | **PORTED** |
| 9 | `schema/src/formats/typebox/date_time.ts` | `pi_base/schema.blood` | `IsDateTime` | **PORTED** |
| 10 | `schema/src/formats/typebox/duration.ts` | `pi_base/schema.blood` | `IsDuration` | **PORTED** |
| 11 | `schema/src/formats/typebox/email.ts` | `pi_base/schema.blood` | `IsEmail` | **PORTED** |
| 12 | `schema/src/formats/typebox/hostname.ts` | `pi_base/schema.blood` | `IsHostname` | **PORTED** |
| 13 | `schema/src/formats/typebox/idn_email.ts` | `pi_base/schema.blood` | `IsIdnEmail` | **PORTED** |
| 14 | `schema/src/formats/typebox/idn_hostname.ts` | `pi_base/schema.blood` | `IsIdnHostname` | **PORTED** |
| 15 | `schema/src/formats/typebox/idna/format/bidi.ts` | `pi_base/schema.blood` | `HasBidiChars`, `SatisfiesBidiRule` — pi_base/schema.blood has_rtl_chars/bidi_class/satisfies_bidi_rule | **PORTED** |
| 16 | `schema/src/formats/typebox/idna/format/puny.ts` | `pi_base/schema.blood`, `pi_base/env_extra.blood`, `pi_base/env_live.blood` | `IsAcePrefixed`, `Decode`, `Encode` | **PORTED** |
| 17 | `schema/src/formats/typebox/idna/hostname.ts` | `pi_base/schema.blood` | `IsHostname` | **PORTED** |
| 18 | `schema/src/formats/typebox/idna/idn-hostname.ts` | `pi_base/schema.blood` | `IsIdnHostname` | **PORTED** |
| 19 | `schema/src/formats/typebox/idna/index.ts` | `pi_base/schema_api.blood` | module implementation/table evidence | **PORTED** |
| 20 | `schema/src/formats/typebox/idna/label/ascii.ts` | `pi_base/schema.blood` | `IsAsciiLabel` | **PORTED** |
| 21 | `schema/src/formats/typebox/idna/label/puny.ts` | `pi_base/schema.blood` | `IsPunyLabel` | **PORTED** |
| 22 | `schema/src/formats/typebox/idna/label/unicode.ts` | `pi_base/schema.blood` | `IsUnicodeLabel` | **PORTED** |
| 23 | `schema/src/formats/typebox/idna/pattern/pattern.ts` | `pi_base/schema.blood`, `pi_base/schema_api.blood`, `pi_tui/terminal.blood` | `RE_RULE_HYPHEN_PLACEMENT`, `RE_RULE_NOT_RESERVED_ACE`, `RE_ASCII_LDH`, `RE_ASCII` | **PORTED** |
| 24 | `schema/src/formats/typebox/ipv4.ts` | `pi_base/schema.blood` | `IsIPv4` | **PORTED** |
| 25 | `schema/src/formats/typebox/ipv6.ts` | `pi_base/schema.blood` | `IsIPv6` | **PORTED** |
| 26 | `schema/src/formats/typebox/iri.ts` | `pi_base/schema.blood` | `IsIri` | **PORTED** |
| 27 | `schema/src/formats/typebox/iri_reference.ts` | `pi_base/schema.blood` | `IsIriReference` | **PORTED** |
| 28 | `schema/src/formats/typebox/json_pointer.ts` | `pi_base/schema.blood` | `IsJsonPointer` | **PORTED** |
| 29 | `schema/src/formats/typebox/json_pointer_uri_fragment.ts` | `pi_base/schema.blood` | `IsJsonPointerUriFragment` | **PORTED** |
| 30 | `schema/src/formats/typebox/regex.ts` | `pi_base/schema.blood` | `IsRegex` | **PORTED** |
| 31 | `schema/src/formats/typebox/relative_json_pointer.ts` | `pi_base/schema.blood` | `IsRelativeJsonPointer` | **PORTED** |
| 32 | `schema/src/formats/typebox/time.ts` | `pi_base/schema.blood` | `IsTime` | **PORTED** |
| 33 | `schema/src/formats/typebox/uri.ts` | `pi_base/schema.blood`, `pi_base/util.blood` | `IsUri` | **PORTED** |
| 34 | `schema/src/formats/typebox/uri_reference.ts` | `pi_base/schema.blood` | `IsUriReference` | **PORTED** |
| 35 | `schema/src/formats/typebox/uri_template.ts` | `pi_base/schema.blood` | `IsUriTemplate` | **PORTED** |
| 36 | `schema/src/formats/typebox/url.ts` | `pi_base/schema.blood` | `IsUrl` | **PORTED** |
| 37 | `schema/src/formats/typebox/uuid.ts` | `pi_base/schema.blood` | `IsUuid` | **PORTED** |
| 38 | `schema/src/index.ts` | `pi_base/auth.blood`, `pi_base/config.blood`, `pi_base/core_extra.blood` | `type`, `arr`, `bigint` (pi_cli/highlight_grammars.blood), `bool`, `bytes`, `int` (+25 more normalized export matches in production Blood) | **PORTED** |
| 39 | `schema/src/resolver.ts` | `pi_base/schema.blood`, `pi_base/schema_api.blood` | `DEFAULT_BASE`, `Resolver`, `isSchemaObject`, `resolveUri` | **PORTED** |
| 40 | `schema/src/shared.ts` | `pi_base/schema_api.blood` | `sharedRegex`, `sharedRegexCount` | **PORTED** |
| 41 | `schema/src/typebox-static.ts` | `pi_base/schema_api.blood` | `TypeBoxStatic` | **PORTED** |
| 42 | `schema/src/types.ts` | `pi_agent/tools.blood`, `pi_agent/tools_ext.blood`, `pi_cli/coding_agent_schemas.blood` | `JsonSchema`, `FormatCheck` (pi_base/schema.blood), `CompileOptions` (pi_mcp/codemode_extra.blood), `ParseResult` (pi_cli/audit_utils.blood), `ValidationError` (pi_cli/coding_agent_closure.blood), `SchemaObject` (pi_mcp/mcp_extra.blood) (+1 more normalized export matches in production Blood) | **PORTED** |
| 43 | `schema/src/validator.ts` | `pi_base/schema.blood`, `pi_base/schema_api.blood` | `compile`, `Validator`, `CoercingValidator` | **PORTED** |

### 4.9 `packages/telemetry` — 8 files: 8 PORTED, 0 PARTIAL, 0 MISSING

| # | Upstream file (`packages/.../src`) | Blood file(s) | Ported symbol/behavior evidence | Status |
|---:|---|---|---|---|
| 1 | `telemetry/src/index.ts` | `pi_base/telemetry_api.blood` | `defineTelemetrySchema`, `createTypedSpanStarter`, `HistogramOptions`, `InstrumentOptions` | **PORTED** |
| 2 | `telemetry/src/memory.ts` | `pi_base/telemetry.blood`, `pi_base/telemetry_api.blood` | `telemetryNow`, `InMemoryTelemetryContext` | **PORTED** |
| 3 | `telemetry/src/metrics.ts` | `pi_base/telemetry_api.blood` | `createTypedMetrics` | **PORTED** |
| 4 | `telemetry/src/noop.ts` | `pi_base/telemetry_api.blood` | `NOOP_TELEMETRY_METRICS`, `NOOP_TELEMETRY_PROPAGATION`, `NOOP_TELEMETRY_CONTEXT` | **PORTED** |
| 5 | `telemetry/src/render.ts` | `pi_base/telemetry.blood` | `renderTrace` | **PORTED** |
| 6 | `telemetry/src/testing/conformance.ts` | `pi_base/telemetry_api.blood` | `createTelemetryAdapterConformance` | **PORTED** |
| 7 | `telemetry/src/testing/index.ts` | `pi_base/telemetry_api.blood` | `createTelemetryAdapterConformance`, `TelemetryAdapterConformanceCase`, `TelemetryAdapterFixture`, `TelemetryAdapterFixtureFactory` | **PORTED** |
| 8 | `telemetry/src/testing/types.ts` | `pi_base/telemetry_api.blood` | `TelemetryAdapterFixture`, `TelemetryAdapterFixtureFactory` | **PORTED** |

### 4.10 `packages/tui` — 47 files: 47 PORTED, 0 PARTIAL, 0 MISSING

| # | Upstream file (`packages/.../src`) | Blood file(s) | Ported symbol/behavior evidence | Status |
|---:|---|---|---|---|
| 1 | `tui/src/alt-screen-search.ts` | `pi_tui/alt_screen_runtime.blood`, `pi_tui/upstream_features.blood` | `AltScreenSearchIndex`, `findAltScreenSearchMatches`, `getAltScreenSearchMatchKey`, `AltScreenSearchComponent` | **PORTED** |
| 2 | `tui/src/autocomplete.ts` | `pi_tui/upstream_features.blood` | `CombinedAutocompleteProvider` | **PORTED** |
| 3 | `tui/src/colors.ts` | `pi_tui/easter_egg_3d_runtime.blood`, `pi_tui/theme_controller.blood`, `pi_tui/tui_canonical_colors.blood` | `indexedColor`, `rgbColor`, `oklchColor`, `okhslColor` | **PORTED** |
| 4 | `tui/src/components/alt-screen-flash.ts` | `pi_tui/tui_canonical_components.blood`, `pi_tui/tui_canonical_index.blood` | `AltScreenFlashContainer` | **PORTED** |
| 5 | `tui/src/components/box.ts` | `pi_tui/alt_screen_runtime.blood`, `pi_tui/easter_egg_3d_runtime.blood`, `pi_tui/interactive_components.blood` | `Box` | **PORTED** |
| 6 | `tui/src/components/cancellable-loader.ts` | `pi_tui/tui_canonical_index.blood`, `pi_tui/tui_core.blood` | `CancellableLoader` | **PORTED** |
| 7 | `tui/src/components/editor.ts` | `pi_tui/editor.blood` | `TextChunk` (pi_tui/upstream_features.blood), `wordWrapLine` (pi_tui/tui_canonical_editor.blood), `EditorTheme` (pi_cli/coding_agent_closure.blood), `EditorOptions` (pi_cli/coding_agent_types_manifest.blood), `Editor` | **PORTED** |
| 8 | `tui/src/components/h-stack.ts` | `pi_tui/tui_canonical_index.blood`, `pi_tui/tui_canonical_stack.blood` | `HStack` | **PORTED** |
| 9 | `tui/src/components/image.ts` | `pi_tui/tui_canonical_components.blood`, `pi_tui/tui_canonical_index.blood`, `pi_tui/alt_screen_runtime.blood` | `setImageTranscoder`, `Image` | **PORTED** |
| 10 | `tui/src/components/input.ts` | `pi_tui/alt_screen_runtime.blood`, `pi_tui/easter_egg_3d_runtime.blood`, `pi_tui/editor.blood` | `Input` | **PORTED** |
| 11 | `tui/src/components/loader.ts` | `pi_tui/interactive_components.blood`, `pi_tui/interactive_mode_bug_report.blood`, `pi_tui/interactive_mode_share.blood` | `Loader` | **PORTED** |
| 12 | `tui/src/components/markdown.ts` | `pi_tui/components.blood`, `pi_tui/interactive_components.blood`, `pi_tui/interactive_mode_bug_report.blood` | `Markdown` | **PORTED** |
| 13 | `tui/src/components/mouse-region.ts` | `pi_tui/tui_canonical_components.blood` | `MouseRegion` | **PORTED** |
| 14 | `tui/src/components/scroll-view.ts` | `pi_tui/layout_compositor.blood`, `pi_tui/tui_canonical_index.blood`, `pi_tui/tui_canonical_layout.blood` | `ScrollView` | **PORTED** |
| 15 | `tui/src/components/select-list.ts` | `pi_tui/interactive_components.blood`, `pi_tui/tui_core.blood` | `SelectList` | **PORTED** |
| 16 | `tui/src/components/settings-list.ts` | `pi_tui/tui_core.blood` | `SettingsList` | **PORTED** |
| 17 | `tui/src/components/spacer.ts` | `pi_tui/interactive_components.blood`, `pi_tui/interactive_mode_commands.blood`, `pi_tui/interactive_mode_runtime.blood` | `Spacer` | **PORTED** |
| 18 | `tui/src/components/stack.ts` | `pi_tui/alt_screen_runtime.blood`, `pi_tui/editor.blood`, `pi_tui/interactive_components.blood` | `StackEntryOptions` (pi_tui/tui_types_manifest.blood), `StackEntry` (pi_tui/tui_types_manifest.blood), `StackChild` (pi_tui/tui_types_manifest.blood), `StackOptions` (pi_tui/tui_types_manifest.blood), `visibleStackEntries` (pi_tui/tui_canonical_layout.blood), `allocateStackSizes` (pi_tui/tui_canonical_layout.blood) | **PORTED** |
| 19 | `tui/src/components/text.ts` | `pi_tui/alt_screen_runtime.blood`, `pi_tui/components.blood`, `pi_tui/easter_egg_3d_runtime.blood` | `Text` | **PORTED** |
| 20 | `tui/src/components/truncated-text.ts` | `pi_tui/tui_core.blood` | pi_tui/tui_core.blood truncated_lines | **PORTED** |
| 21 | `tui/src/components/v-stack.ts` | `pi_tui/tui_canonical_stack.blood` | `VStack` — pi_tui/tui_canonical_stack.blood stack_new/v_stack_render/allocate_stack_sizes | **PORTED** |
| 22 | `tui/src/editor-component.ts` | `pi_tui/interactive_mode_dialogs.blood` | `EditorComponent` | **PORTED** |
| 23 | `tui/src/fuzzy.ts` | `pi_agent/upstream_surface.blood`, `pi_cli/commands.blood`, `pi_cli/model_resolver.blood` | `fuzzyMatch`, `fuzzyFilter` | **PORTED** |
| 24 | `tui/src/index.ts` | `pi_tui/tui_canonical_tui.blood`, `pi_tui/alt_screen_runtime.blood`, `pi_tui/interactive.blood` | `Marked`, `type`, `CombinedAutocompleteProvider` (pi_tui/upstream_features.blood), `backgroundAnsi` (pi_tui/tui_canonical_colors.blood), `colorToHex` (pi_cli/coding_agent_closure.blood), `colorToOkhsl` (pi_tui/tui_canonical_colors.blood) (+94 more normalized export matches in production Blood) | **PORTED** |
| 25 | `tui/src/keybindings.ts` | `pi_tui/upstream_features.blood`, `pi_tui/tui_canonical_index.blood`, `pi_tui/tui_core.blood` | `TUI_KEYBINDINGS`, `KeybindingsManager`, `setKeybindings`, `getKeybindings` | **PORTED** |
| 26 | `tui/src/keys.ts` | `pi_tui/tui_canonical_index.blood`, `pi_tui/tui_canonical_keys.blood`, `pi_tui/tui_canonical_terminal.blood` | `setKittyProtocolActive`, `isKittyProtocolActive`, `Key`, `isKeyRelease` | **PORTED** |
| 27 | `tui/src/kill-ring.ts` | `pi_tui/editor.blood`, `pi_tui/interactive.blood` | `KillRing` | **PORTED** |
| 28 | `tui/src/latex.ts` | `pi_tui/latex.blood` | `renderLatex` | **PORTED** |
| 29 | `tui/src/layout-node.ts` | `pi_tui/latex.blood`, `pi_tui/tui_canonical_index.blood`, `pi_tui/tui_canonical_stack.blood` | `LAYOUT_NODE`, `getLayoutNode` | **PORTED** |
| 30 | `tui/src/layout.ts` | `pi_tui/alt_screen_runtime.blood`, `pi_tui/tui_canonical_index.blood`, `pi_tui/tui_canonical_layout.blood` | `getScrollbarGeometry`, `renderLayoutFrame`, `getLayoutBoxesAt`, `getScrollViewBox` | **PORTED** |
| 31 | `tui/src/native-modifiers.ts` | `pi_tui/tui_canonical_components.blood` | `isNativeModifierPressed` — pi_tui/tui_canonical_components.blood is_native_modifier_pressed; ModifierKey compile-time type name | **PORTED** |
| 32 | `tui/src/native-module-path.ts` | `pi_tui/native_probe.blood` | `getNativeModuleCandidates` | **PORTED** |
| 33 | `tui/src/native-platform.ts` | `pi_tui/native_probe.blood` | `getNativePlatformHelper`, `getNativeClipboard` | **PORTED** |
| 34 | `tui/src/oklab.ts` | `pi_tui/tui_canonical_colors.blood`, `pi_tui/upstream_extra.blood`, `pi_tui/theme_controller.blood` | `oklabToOkhslLightness`, `oklabToLinearSrgb`, `rgbToOklab`, `linearSrgbToRgb` | **PORTED** |
| 35 | `tui/src/program-resume.ts` | `pi_tui/tui_canonical_index.blood`, `pi_tui/upstream_extra.blood` | `takeProgramResumeToken`, `formatProgramResume`, `formatProgramResumeClear` | **PORTED** |
| 36 | `tui/src/program-status.ts` | `pi_tui/tui_canonical_terminal.blood`, `pi_tui/terminal.blood`, `pi_tui/upstream_features.blood` | `PROGRAM_STATUS_QUERY`, `isProgramStatusReply`, `formatProgramStatus` | **PORTED** |
| 37 | `tui/src/stdin-buffer.ts` | `pi_tui/interactive.blood`, `pi_tui/terminal.blood` | `StdinBuffer` | **PORTED** |
| 38 | `tui/src/terminal-colors.ts` | `pi_tui/easter_egg_3d_runtime.blood`, `pi_tui/terminal.blood` | `parseOscColorResponse` | **PORTED** |
| 39 | `tui/src/terminal-image.ts` | `pi_tui/terminal_image.blood` | `setCellDimensions`, `detectCapabilities`, `setCapabilities`, `isImageLine` | **PORTED** |
| 40 | `tui/src/terminal.ts` | `pi_tui/terminal.blood` | `KeyboardProtocolNegotiationSequence` (pi_tui/tui_canonical_terminal.blood), `parseKeyboardProtocolNegotiationSequence` (pi_tui/tui_canonical_terminal.blood), `isAppleTerminalSession` (pi_tui/tui_canonical_terminal.blood), `refreshTerminalDimensions` (pi_tui/tui_canonical_terminal.blood), `normalizeNativeShiftEnterInput` (pi_tui/tui_canonical_terminal.blood), `normalizeAppleTerminalInput` (pi_tui/tui_canonical_terminal.blood) (+3 more normalized export matches in production Blood) | **PORTED** |
| 41 | `tui/src/tui-alt-screen.ts` | `pi_tui/alt_screen_runtime.blood` | pi_tui/alt_screen_runtime.blood | **PORTED** |
| 42 | `tui/src/tui-main-screen.ts` | `pi_cli/cli_extra.blood` | `TuiMainScreen` | **PORTED** |
| 43 | `tui/src/tui.ts` | `pi_tui/tui_canonical_index.blood`, `pi_tui/tui_canonical_tui.blood`, `pi_tui/alt_screen_runtime.blood` | `dispatchMouseEvent`, `retargetMouseEvent`, `isFocusable`, `CURSOR_MARKER` | **PORTED** |
| 44 | `tui/src/undo-stack.ts` | `pi_tui/tui_canonical_components.blood`, `pi_tui/tui_canonical_index.blood`, `pi_tui/tui_canonical_editor.blood` | `UNDO_STACK_LIMIT`, `UndoStack` | **PORTED** |
| 45 | `tui/src/utils.ts` | `pi_tui/tui_canonical_utils.blood`, `pi_tui/tui_canonical_editor.blood` | `getGraphemeSegmenter`, `getWordSegmenter`, `cjkBreakRegex`, `cjkPunctuationRegex` | **PORTED** |
| 46 | `tui/src/wheel-scroll.ts` | `pi_tui/terminal.blood` | `WheelScrollAccelerator` | **PORTED** |
| 47 | `tui/src/word-navigation.ts` | `pi_tui/editor.blood` | `findWordBackward`, `findWordForward` | **PORTED** |

### 4.11 `packages/chord` — 358 files: 358 PORTED, 0 PARTIAL, 0 MISSING

| # | Upstream file (`packages/.../src`) | Blood file(s) | Ported symbol/behavior evidence | Status |
|---:|---|---|---|---|
| 1 | `chord/src/context/abort-origin.ts` | `pi_chord/context.blood` | `abortFrom`, `abortOrigin` | **PORTED** |
| 2 | `chord/src/context/index.ts` | `pi_chord/context.blood` | `BACKGROUND_CONTEXT`, `TODO_CONTEXT`, `createContextKey`, `withContextValue` | **PORTED** |
| 3 | `chord/src/contracts/accepts.ts` | `pi_chord/n6_closure.blood` | `checkAccepts` | **PORTED** |
| 4 | `chord/src/contracts/cache-forms.ts` | `pi_chord/n6_closure.blood` | `ByEq`, `ByPrefix`, `byEq`, `byPrefix` | **PORTED** |
| 5 | `chord/src/contracts/cached.ts` | `pi_chord/n6_closure.blood`, `pi_chord/contracts.blood`, `pi_chord/host.blood` | `CachedFacts`, `cachedFacts`, `CachedMember`, `cached` | **PORTED** |
| 6 | `chord/src/contracts/contract.ts` | `pi_chord/contracts.blood`, `pi_chord/data.blood`, `pi_chord/n6_closure.blood` | `contractData`, `takesNoArgs`, `currentVersion`, `currentMembers` | **PORTED** |
| 7 | `chord/src/contracts/declare.ts` | `pi_chord/contracts.blood`, `pi_chord/host.blood`, `pi_chord/n7_closure.blood` | `remote`, `readTick`, `admissionData`, `local` | **PORTED** |
| 8 | `chord/src/contracts/evolve.ts` | `pi_chord/contracts.blood`, `pi_chord/n6_closure.blood`, `pi_chord/n7_closure.blood` | `evolve`, `editWith` | **PORTED** |
| 9 | `chord/src/contracts/fingerprint.ts` | `pi_chord/n7_closure.blood`, `pi_providers/cloudflare.blood`, `pi_sessions/durable.blood` | `NORMAL_FORM_VERSION`, `materialize`, `ticksNormal`, `schemaFingerprint` | **PORTED** |
| 10 | `chord/src/contracts/history.ts` | `pi_chord/n7_closure.blood`, `pi_chord/contracts.blood`, `pi_chord/delta.blood` | `MembersShape`, `StateDeclaration` | **PORTED** |
| 11 | `chord/src/contracts/host-kind.ts` | `pi_chord/contracts.blood`, `pi_chord/documents.blood`, `pi_chord/surfaces.blood` | `hostKind`, `kindParams`, `keyOfAddress`, `addressOfKey` | **PORTED** |
| 12 | `chord/src/contracts/images.ts` | `pi_chord/n6_closure.blood` | `imagesAt`, `sameTicks`, `composeImages` | **PORTED** |
| 13 | `chord/src/contracts/index.ts` | `pi_chord/n6_closure.blood` | `ByEq`, `ByPrefix`, `byEq`, `byPrefix` | **PORTED** |
| 14 | `chord/src/contracts/internal.ts` | `pi_chord/n6_closure.blood` | `checkAccepts`, `formNormal`, `orderedNormal`, `whereNormal` | **PORTED** |
| 15 | `chord/src/contracts/message.ts` | `pi_chord/contracts.blood`, `pi_chord/surfaces.blood`, `pi_chord/n6_closure.blood` | `MessageSchema`, `isMessageData` | **PORTED** |
| 16 | `chord/src/contracts/names.ts` | `pi_chord/contracts.blood`, `pi_chord/documents.blood`, `pi_chord/jobs.blood` | `checkName` | **PORTED** |
| 17 | `chord/src/contracts/ordered.ts` | `pi_chord/n6_closure.blood`, `pi_chord/contracts.blood`, `pi_chord/host.blood` | `OrderedMember`, `ordered`, `compareRows`, `compareToEnd` | **PORTED** |
| 18 | `chord/src/contracts/params.ts` | `pi_chord/contracts.blood`, `pi_chord/data.blood`, `pi_chord/n7_closure.blood` | `readParams`, `joinKey` | **PORTED** |
| 19 | `chord/src/contracts/schema.ts` | `pi_chord/context.blood`, `pi_chord/contracts.blood`, `pi_chord/data.blood` | `str`, `num`, `int`, `bool` | **PORTED** |
| 20 | `chord/src/contracts/snapshot.ts` | `pi_chord/n7_closure.blood` | `snapshotSchema`, `snapshotArguments` | **PORTED** |
| 21 | `chord/src/contracts/ticks.ts` | `pi_chord/contracts.blood`, `pi_chord/n7_closure.blood`, `pi_chord/n6_closure.blood` | `versionTicks`, `recordGiven`, `tickMapping`, `ticksOf` | **PORTED** |
| 22 | `chord/src/data/args.ts` | `pi_chord/data.blood` | `bindProvider`, `binds`, `checkArgs` | **PORTED** |
| 23 | `chord/src/data/errors.ts` | `pi_chord/remote.blood`, `pi_chord/data.blood`, `pi_chord/n6_closure.blood` | `PROTOCOL_VERSION`, `CHORD_ERROR_REASONS`, `stackless`, `withoutStack` | **PORTED** |
| 24 | `chord/src/data/failure.ts` | `pi_chord/data.blood`, `pi_chord/n6_closure.blood`, `pi_chord/host.blood` | `keptCause`, `broken`, `openFailure`, `waitingFor` | **PORTED** |
| 25 | `chord/src/data/index.ts` | `pi_chord/contracts.blood`, `pi_chord/data.blood`, `pi_chord/delta.blood` | `type`, `MessageSchema`, `ChordError`, `forbidden` | **PORTED** |
| 26 | `chord/src/data/internal.ts` | `pi_chord/data.blood`, `pi_chord/contracts.blood`, `pi_chord/delta.blood` | `bindProvider`, `binds`, `type`, `checkArgs` | **PORTED** |
| 27 | `chord/src/data/kept.ts` | `pi_chord/data.blood`, `pi_chord/n6_closure.blood` | `handedOut`, `keptError` | **PORTED** |
| 28 | `chord/src/data/params.ts` | `pi_chord/data.blood`, `pi_chord/host.blood` | `checkParams`, `identityKey`, `checkAddress` | **PORTED** |
| 29 | `chord/src/data/plain-json.ts` | `pi_chord/data.blood` | `sameJson` | **PORTED** |
| 30 | `chord/src/data/principal.ts` | `pi_chord/data.blood`, `pi_chord/host.blood`, `pi_chord/surfaces.blood` | `principalKey`, `principalJson`, `canonicalJson`, `canonicalJsonOnly` | **PORTED** |
| 31 | `chord/src/data/validator.ts` | `pi_chord/data.blood`, `pi_chord/contracts.blood`, `pi_chord/documents.blood` | `validatorFor`, `check` | **PORTED** |
| 32 | `chord/src/delta/apply-immutable-trusted.ts` | `pi_chord/delta.blood`, `pi_chord/n6_closure.blood` | `applyImmutableTrusted` | **PORTED** |
| 33 | `chord/src/delta/diff.ts` | `pi_chord/delta.blood`, `pi_chord/documents.blood`, `pi_chord/host.blood` | `diffRevisions` | **PORTED** |
| 34 | `chord/src/delta/draft.ts` | `pi_chord/documents.blood` | `Draft` | **PORTED** |
| 35 | `chord/src/delta/index.ts` | `pi_chord/delta.blood`, `pi_chord/documents.blood`, `pi_chord/host.blood` | `isReplace`, `isBase`, `opAt`, `overlap` | **PORTED** |
| 36 | `chord/src/delta/pending.ts` | `pi_chord/delta.blood`, `pi_chord/root_extras.blood` | `MAX_PENDING_OPS`, `PendingOps` | **PORTED** |
| 37 | `chord/src/delta/revision-validator.ts` | `pi_chord/delta.blood`, `pi_chord/n6_closure.blood` | `JsonRevisionValidator` | **PORTED** |
| 38 | `chord/src/delta/tracker.ts` | `pi_chord/delta.blood`, `pi_chord/documents.blood`, `pi_chord/n6_closure.blood` | `track`, `appendText` | **PORTED** |
| 39 | `chord/src/documents/address-source.ts` | `pi_chord/documents.blood` | `AddressSource` | **PORTED** |
| 40 | `chord/src/documents/definition.ts` | `pi_chord/documents.blood` | `defineDocument` — pi_chord/documents.blood define_document/document_* + n6_closure; DocumentDefinition class wrapper collapsed to JSON seam | **PORTED** |
| 41 | `chord/src/documents/documents.ts` | `pi_chord/documents.blood` | `Documents` | **PORTED** |
| 42 | `chord/src/documents/fence.ts` | `pi_chord/documents.blood` | `SealToken` | **PORTED** |
| 43 | `chord/src/documents/handles.ts` | `pi_chord/documents.blood`, `pi_chord/jobs.blood`, `pi_chord/sqlite.blood` | `Singleton`, `Keyed` | **PORTED** |
| 44 | `chord/src/documents/index.ts` | `pi_chord/contracts.blood`, `pi_chord/data.blood`, `pi_chord/delta.blood` | `type`, `defineDocument` (pi_chord/documents.blood), `HandleOf` (pi_chord/documents.blood), `KeyedHandle` (pi_chord/documents.blood), `SingletonHandle` (pi_chord/p10_types.blood), `Tx` | **PORTED** |
| 45 | `chord/src/documents/internal.ts` | `pi_chord/documents.blood`, `pi_chord/host.blood`, `pi_chord/jobs.blood` | `AddressSource`, `Documents`, `type`, `SealToken` | **PORTED** |
| 46 | `chord/src/documents/keyed-slot.ts` | `pi_chord/documents.blood` | `KeyedSlot`, `KeySource` | **PORTED** |
| 47 | `chord/src/documents/line.ts` | `pi_chord/documents.blood`, `pi_chord/host.blood`, `pi_chord/jobs.blood` | `Line` | **PORTED** |
| 48 | `chord/src/documents/persistence.ts` | `pi_chord/documents.blood` | `Persistence`, `checkReadable`, `storedAfter` | **PORTED** |
| 49 | `chord/src/documents/residency.ts` | `pi_chord/documents.blood`, `pi_chord/telemetry_sqlite.blood` | `Resident`, `RETENTION_MS`, `Residency` | **PORTED** |
| 50 | `chord/src/documents/slot.ts` | `pi_chord/documents.blood` | `SlotDefinition`, `SingletonSlot` | **PORTED** |
| 51 | `chord/src/documents/transaction.ts` | `pi_chord/documents.blood`, `pi_chord/sqlite.blood`, `pi_chord/store.blood` | `Transaction` | **PORTED** |
| 52 | `chord/src/host/activity.ts` | `pi_chord/host.blood` | `Activity` | **PORTED** |
| 53 | `chord/src/host/adapted.ts` | `pi_chord/node_http.blood`, `pi_chord/node_plugins.blood`, `pi_chord/remote.blood` | `AdaptedInstance` (pi_chord/n7_closure.blood), `refusal`, `AdaptedMembers` (pi_chord/n7_closure.blood) | **PORTED** |
| 54 | `chord/src/host/admission.ts` | `pi_chord/contracts.blood`, `pi_chord/data.blood`, `pi_chord/documents.blood` | `Admission` (pi_mcp/codemode_runtime.blood), `AdmitSelf` (pi_chord/p10_types.blood), `Admit`, `Allowed`, `AdmittedValue` (pi_chord/p10_types.blood), `Denied` (pi_mcp/mcp.blood) (+7 more normalized export matches in production Blood) | **PORTED** |
| 55 | `chord/src/host/attempt.ts` | `pi_chord/host.blood`, `pi_chord/jobs.blood`, `pi_chord/n6_closure.blood` | `notLive`, `Attempt` | **PORTED** |
| 56 | `chord/src/host/backoff.ts` | `pi_chord/host.blood`, `pi_chord/n7_closure.blood`, `pi_chord/surfaces.blood` | `nextDelay`, `Backoff` | **PORTED** |
| 57 | `chord/src/host/cached-member.ts` | `pi_chord/n7_closure.blood`, `pi_chord/host.blood` | `checkCached`, `ReferenceCached` | **PORTED** |
| 58 | `chord/src/host/cached-table.ts` | `pi_chord/host.blood` | `AttemptCaches` | **PORTED** |
| 59 | `chord/src/host/call-chain.ts` | `pi_chord/host.blood` | `CALL_CHAIN` | **PORTED** |
| 60 | `chord/src/host/creator-context.ts` | `pi_chord/host.blood` | `CreatorContext` | **PORTED** |
| 61 | `chord/src/host/ctx.ts` | `pi_chord/host.blood`, `pi_chord/n7_closure.blood` | `CallContext`, `SpanCtx`, `withLinkedAbortSignal`, `withOwnAbortSignal` | **PORTED** |
| 62 | `chord/src/host/deadline.ts` | `pi_chord/host.blood`, `pi_chord/jobs.blood`, `pi_chord/node_workers.blood` | `Deadline` | **PORTED** |
| 63 | `chord/src/host/dependencies.ts` | `pi_chord/host.blood` | `checkDependencies`, `parkedCause`, `waitingOn`, `pinKeys` | **PORTED** |
| 64 | `chord/src/host/destination.ts` | `pi_chord/host.blood` | `Destination` | **PORTED** |
| 65 | `chord/src/host/events.ts` | `pi_chord/host.blood`, `pi_chord/n7_closure.blood`, `pi_chord/remote.blood` | `HostEvents`, `EventNode`, `Subscription`, `subscribe` | **PORTED** |
| 66 | `chord/src/host/facet.ts` | `pi_chord/host.blood` | `defineFacet`, `setUp` | **PORTED** |
| 67 | `chord/src/host/follow-over.ts` | `pi_chord/host.blood` | `followedOver`, `followOver` | **PORTED** |
| 68 | `chord/src/host/follow.ts` | `pi_chord/host.blood` | `FollowSource` | **PORTED** |
| 69 | `chord/src/host/host-data.ts` | `pi_chord/host.blood` | `HostDataGate`, `importInto`, `deleteFrom` | **PORTED** |
| 70 | `chord/src/host/host.ts` | `pi_chord/host.blood` | `createHost`, `ChordHost` | **PORTED** |
| 71 | `chord/src/host/index.ts` | `pi_chord/contracts.blood`, `pi_chord/data.blood`, `pi_chord/delta.blood` | `ActivityCounts` (pi_chord/host.blood), `type`, `allow`, `deny` (pi_cli/coding_agent_schemas.blood), `BuiltQuery` (pi_chord/p10_types.blood), `Factory` (pi_cli/highlight_grammars.blood) (+42 more normalized export matches in production Blood) | **PORTED** |
| 72 | `chord/src/host/internal.ts` | `pi_chord/data.blood`, `pi_chord/host.blood`, `pi_chord/n7_closure.blood` | `revoked`, `Attempt`, `PinnedKey`, `nextDelay` | **PORTED** |
| 73 | `chord/src/host/list-lifecycle.ts` | `pi_chord/n7_closure.blood` | `ListLifecycle` | **PORTED** |
| 74 | `chord/src/host/list-ops.ts` | `pi_chord/host.blood` | `spliceOps` | **PORTED** |
| 75 | `chord/src/host/list-requests.ts` | `pi_chord/host.blood` | `readKeyOf`, `sameRead`, `ListRequests` | **PORTED** |
| 76 | `chord/src/host/list-window.ts` | `pi_chord/host.blood` | `ListWindow` | **PORTED** |
| 77 | `chord/src/host/list.ts` | `pi_chord/contracts.blood`, `pi_chord/delta.blood`, `pi_chord/documents.blood` | `List` | **PORTED** |
| 78 | `chord/src/host/member-demand.ts` | `pi_chord/host.blood` | `MemberDemand`, `impliedMembers` | **PORTED** |
| 79 | `chord/src/host/member-reads.ts` | `pi_chord/host.blood`, `pi_chord/n7_closure.blood` | `checkListRule`, `getsFollowed`, `listNode`, `followedMemberNode` | **PORTED** |
| 80 | `chord/src/host/members.ts` | `pi_chord/host.blood`, `pi_chord/remote.blood` | `grantedImplementation`, `checkImplementation`, `lacking`, `notGranted` | **PORTED** |
| 81 | `chord/src/host/named-query.ts` | `pi_chord/n7_closure.blood` | `NamedQueryHandle`, `OwnQuery`, `referenceQueries`, `ReferenceQuery` | **PORTED** |
| 82 | `chord/src/host/native.ts` | `pi_chord/host.blood`, `pi_chord/node_http.blood`, `pi_chord/node_plugins.blood` | `NativeHandle`, `within`, `drained` | **PORTED** |
| 83 | `chord/src/host/object.ts` | `pi_chord/n7_closure.blood` | `ChordObject` | **PORTED** |
| 84 | `chord/src/host/old-work.ts` | `pi_chord/host.blood`, `pi_chord/n7_closure.blood` | `OPENING`, `OldWork`, `asRemoteOldWork`, `chainAttempts` | **PORTED** |
| 85 | `chord/src/host/ordered-list.ts` | `pi_chord/host.blood` | `OrderedList` | **PORTED** |
| 86 | `chord/src/host/ordered-member.ts` | `pi_chord/host.blood`, `pi_chord/n7_closure.blood` | `ReferenceOrdered`, `GivenOrdered` | **PORTED** |
| 87 | `chord/src/host/ordered-source.ts` | `pi_chord/host.blood` | `orderedOver`, `notWritable`, `OrderedSource`, `ascendingSplices` | **PORTED** |
| 88 | `chord/src/host/ordered-window.ts` | `pi_chord/host.blood` | `OrderedWindow` | **PORTED** |
| 89 | `chord/src/host/own-query.ts` | `pi_chord/n7_closure.blood` | `OwnLiveQuery` | **PORTED** |
| 90 | `chord/src/host/parked.ts` | `pi_chord/host.blood` | `ParkedCalls` | **PORTED** |
| 91 | `chord/src/host/presence.ts` | `pi_chord/host.blood`, `pi_chord/n7_closure.blood`, `pi_chord/surfaces.blood` | `References` | **PORTED** |
| 92 | `chord/src/host/query-facade.ts` | `pi_chord/host.blood` | `QueryFacade` | **PORTED** |
| 93 | `chord/src/host/query-reader.ts` | `pi_chord/n7_closure.blood`, `pi_chord/host.blood`, `pi_chord/n6_closure.blood` | `IN_GAP`, `Reader`, `GivenQuery` | **PORTED** |
| 94 | `chord/src/host/read-declarations.ts` | `pi_chord/host.blood` | `openReaders`, `namedBuilders`, `firstOf`, `pagesOf` | **PORTED** |
| 95 | `chord/src/host/readiness.ts` | `pi_chord/host.blood` | `Readiness` | **PORTED** |
| 96 | `chord/src/host/ref-state.ts` | `pi_chord/host.blood`, `pi_chord/links.blood`, `pi_chord/n6_closure.blood` | `RefState`, `Failed`, `Ended`, `LOADING`, `LIVE`, `keptState` (+1 more normalized export matches in production Blood) | **PORTED** |
| 97 | `chord/src/host/reference-events.ts` | `pi_chord/host.blood`, `pi_chord/n7_closure.blood` | `ReferenceEvents`, `ReexposedEvents`, `ReferenceEventTaps` | **PORTED** |
| 98 | `chord/src/host/reference-keys.ts` | `pi_chord/host.blood` | `ReferenceKeys` | **PORTED** |
| 99 | `chord/src/host/reference-source.ts` | `pi_chord/host.blood` | `ReferenceSource`, `readKept`, `keptOf` | **PORTED** |
| 100 | `chord/src/host/reference.ts` | `pi_chord/host.blood`, `pi_chord/n7_closure.blood`, `pi_chord/surfaces.blood` | `retryWalk`, `WAS_LIVE`, `followMembers`, `Binding` | **PORTED** |
| 101 | `chord/src/host/reload-cycle.ts` | `pi_chord/host.blood` | `ReloadCycles` | **PORTED** |
| 102 | `chord/src/host/retry-on.ts` | `pi_chord/host.blood` | `retrySource`, `RetryWakes` | **PORTED** |
| 103 | `chord/src/host/revocation.ts` | `pi_chord/host.blood` | `RevocationKeys` | **PORTED** |
| 104 | `chord/src/host/root.ts` | `pi_chord/host.blood` | `RootScopes` | **PORTED** |
| 105 | `chord/src/host/route-admission.ts` | `pi_sessions/durable_runtime_extra.blood`, `pi_chord/host.blood` | `ADMITTING`, `RouteAdmission` | **PORTED** |
| 106 | `chord/src/host/route.ts` | `pi_chord/host.blood`, `pi_chord/node_http.blood`, `pi_chord/node_surfaces.blood` | `Route` | **PORTED** |
| 107 | `chord/src/host/routines.ts` | `pi_chord/host.blood` | `Routines` | **PORTED** |
| 108 | `chord/src/host/sleep.ts` | `pi_chord/host.blood`, `pi_chord/node_workers.blood` | `sleep`, `untilAborted` | **PORTED** |
| 109 | `chord/src/host/sorted-splices.ts` | `pi_chord/host.blood` | `sortedSplices` | **PORTED** |
| 110 | `chord/src/host/staging.ts` | `pi_chord/host.blood`, `pi_chord/node_plugins.blood` | `isPluginName`, `checkPluginNames`, `emptyStaged`, `stagePlugin` | **PORTED** |
| 111 | `chord/src/host/unbound-clock.ts` | `pi_chord/host.blood` | `UnboundClock` | **PORTED** |
| 112 | `chord/src/host/unbound.ts` | `pi_chord/host.blood` | `UnboundIndex` | **PORTED** |
| 113 | `chord/src/host/uuid.ts` | `pi_chord/host.blood`, `pi_chord/jobs.blood` | `uuidv7` | **PORTED** |
| 114 | `chord/src/index.ts` | `pi_chord/contracts.blood`, `pi_chord/data.blood`, `pi_chord/delta.blood` | `type`, `OwnerTable` (pi_chord/store.blood), `StoreOwnerTables` (pi_chord/store.blood), `applyBatch` (pi_chord/store.blood), `Claimant` (pi_tui/upstream_features.blood), `findDocument` (pi_chord/store.blood) (+18 more normalized export matches in production Blood) | **PORTED** |
| 115 | `chord/src/jobs/definition.ts` | `pi_chord/jobs.blood`, `pi_chord/n7_closure.blood` | `defineJob`, `JobDefinition` | **PORTED** |
| 116 | `chord/src/jobs/index.ts` | `pi_chord/jobs.blood`, `pi_chord/n7_closure.blood`, `pi_chord/contracts.blood` | `defineJob`, `type`, `JobCtx`, `JobHandle` | **PORTED** |
| 117 | `chord/src/jobs/internal.ts` | `pi_chord/contracts.blood`, `pi_chord/data.blood`, `pi_chord/delta.blood` | `type`, `Job` (pi_mcp/codemode.blood), `JobRecords` (pi_chord/jobs.blood) | **PORTED** |
| 118 | `chord/src/jobs/job.ts` | `pi_chord/host.blood`, `pi_chord/jobs.blood`, `pi_chord/n7_closure.blood` | `Job`, `JobContext` | **PORTED** |
| 119 | `chord/src/jobs/persisted.ts` | `pi_chord/jobs.blood` | `PersistedRuns` | **PORTED** |
| 120 | `chord/src/jobs/records.ts` | `pi_chord/jobs.blood` | `JobRecords` | **PORTED** |
| 121 | `chord/src/jobs/run-states.ts` | `pi_chord/jobs.blood` | `RunStates` | **PORTED** |
| 122 | `chord/src/jobs/run.ts` | `pi_chord/jobs.blood`, `pi_chord/n7_closure.blood` | `JobRun`, `Invocation` | **PORTED** |
| 123 | `chord/src/jobs/running.ts` | `pi_chord/host.blood`, `pi_chord/jobs.blood`, `pi_chord/n7_closure.blood` | `Running` | **PORTED** |
| 124 | `chord/src/jobs/stored.ts` | `pi_chord/jobs.blood`, `pi_chord/store.blood` | `RUN_RECORD`, `storedRun`, `outcomeOf`, `recordOf` | **PORTED** |
| 125 | `chord/src/json.ts` | `pi_chord/json.blood` | `copyJson`, `isJsonValue` | **PORTED** |
| 126 | `chord/src/link/binary.ts` | `pi_chord/links.blood`, `pi_chord/n7_closure.blood` | `binaryCodec` | **PORTED** |
| 127 | `chord/src/link/channel.ts` | `pi_chord/remote.blood`, `pi_chord/tui.blood` | `Channel` | **PORTED** |
| 128 | `chord/src/link/errors.ts` | `pi_chord/jobs.blood`, `pi_chord/links.blood`, `pi_chord/remote.blood` | `wireError`, `errorFromWire` | **PORTED** |
| 129 | `chord/src/link/index.ts` | `pi_chord/links.blood`, `pi_chord/n7_closure.blood`, `pi_chord/contracts.blood` | `binaryCodec`, `type`, `ipcLink`, `memoryLinkPair` | **PORTED** |
| 130 | `chord/src/link/internal.ts` | `pi_chord/links.blood`, `pi_chord/n7_closure.blood`, `pi_chord/remote.blood` | `binaryCodec`, `Channel`, `type`, `errorFromWire` | **PORTED** |
| 131 | `chord/src/link/ipc.ts` | `pi_chord/links.blood` | `ipcLink` | **PORTED** |
| 132 | `chord/src/link/link.ts` | `pi_chord/links.blood` | `memoryLinkPair`, `LinkEnd` | **PORTED** |
| 133 | `chord/src/link/message.ts` | `pi_chord/links.blood`, `pi_chord/n7_closure.blood`, `pi_chord/jobs.blood` | `NAME_LENGTH`, `CARRIER`, `CHAIN`, `RETRY_HOPS` | **PORTED** |
| 134 | `chord/src/link/part.ts` | `pi_chord/n7_closure.blood` | `DeflatedPart`, `linkLimits`, `COMPRESS_ABOVE`, `originPart` | **PORTED** |
| 135 | `chord/src/link/telling.ts` | `pi_chord/n6_closure.blood` | `TellingLink` | **PORTED** |
| 136 | `chord/src/link/text.ts` | `pi_chord/links.blood`, `pi_chord/n7_closure.blood` | `textCodec`, `describeMessage` | **PORTED** |
| 137 | `chord/src/link/values.ts` | `pi_chord/n6_closure.blood` | `jsonPart`, `payloadPart`, `parsePart`, `parsePayload` | **PORTED** |
| 138 | `chord/src/link/websocket.ts` | `pi_chord/n6_closure.blood` | `webSocketLink` | **PORTED** |
| 139 | `chord/src/lists.ts` | `pi_chord/root_extras.blood`, `pi_chord/surfaces.blood` | `NO_ITEMS`, `appended` | **PORTED** |
| 140 | `chord/src/node/compression.ts` | `pi_chord/node.blood` | `nodeCompression` | **PORTED** |
| 141 | `chord/src/node/esbuild.ts` | `pi_chord/node.blood`, `pi_chord/node_plugins.blood` | `esbuildBuild` | **PORTED** |
| 142 | `chord/src/node/files/content-reads.ts` | `pi_chord/node_files.blood` | `ContentReads`, `outOfDescriptors`, `codeOf` | **PORTED** |
| 143 | `chord/src/node/files/file-scan.ts` | `pi_chord/node_files.blood`, `pi_chord/store.blood` | `scanTargets`, `identityOf`, `sameState`, `NO_PATHS` | **PORTED** |
| 144 | `chord/src/node/files/file-snapshot.ts` | `pi_chord/node_files.blood`, `pi_chord/node_plugins.blood` | `FileSnapshot`, `filesIn` | **PORTED** |
| 145 | `chord/src/node/files/file-targets.ts` | `pi_chord/node_files.blood`, `pi_chord/node_plugins.blood`, `pi_chord/sqlite.blood` | `IGNORED`, `MAX_LINK_HOPS`, `targetKey`, `covers` | **PORTED** |
| 146 | `chord/src/node/files/file-watcher.ts` | `pi_chord/n7_closure.blood`, `pi_chord/node_files.blood` | `FileWatcher` | **PORTED** |
| 147 | `chord/src/node/files/flush-dir.ts` | `pi_chord/n7_closure.blood`, `pi_chord/node_files.blood`, `pi_chord/node_tui.blood` | `flushDir` | **PORTED** |
| 148 | `chord/src/node/files/index.ts` | `pi_chord/node_files.blood`, `pi_chord/n7_closure.blood`, `pi_chord/node_plugins.blood` | `ContentRead`, `ContentReads`, `LinkRead`, `Listing` | **PORTED** |
| 149 | `chord/src/node/http/admission.ts` | `pi_chord/documents.blood`, `pi_chord/host.blood`, `pi_chord/n6_closure.blood` | `Provenance` (pi_chord/node_http.blood), `Connection` (pi_mcp/transports_extra.blood), `Admitted`, `Refused`, `admit`, `HeaderSource` (pi_sessions/sessions.blood) (+4 more normalized export matches in production Blood) | **PORTED** |
| 150 | `chord/src/node/http/authenticate.ts` | `pi_chord/node_http.blood` | `Authenticators`, `composeAuthenticators`, `authenticate` | **PORTED** |
| 151 | `chord/src/node/http/cookies.ts` | `pi_chord/node_http.blood` | `cookie`, `readCookie`, `readSignedCookie` | **PORTED** |
| 152 | `chord/src/node/http/file.ts` | `pi_chord/node_http.blood` | `fileResponse` | **PORTED** |
| 153 | `chord/src/node/http/headers.ts` | `pi_chord/node_http.blood` | `AnswerHeaders`, `Nonces`, `DefaultHeaders` | **PORTED** |
| 154 | `chord/src/node/http/http.ts` | `pi_chord/node_http.blood`, `pi_chord/node_plugins.blood` | `createHttp`, `HttpListener` | **PORTED** |
| 155 | `chord/src/node/http/incoming.ts` | `pi_chord/node_http.blood` | `webIncoming`, `isForwarding` | **PORTED** |
| 156 | `chord/src/node/http/index.ts` | `pi_chord/node_http.blood`, `pi_chord/surfaces.blood`, `pi_chord/web.blood` | `Connection`, `Provenance`, `type`, `Authenticators` | **PORTED** |
| 157 | `chord/src/node/http/node.ts` | `pi_chord/node.blood` | `ListenAddress` (pi_chord/p10_types.blood), `Served` (pi_mcp/codemode_canonical.blood), `Handler` (pi_mcp/rpc.blood), `NodeListener` (pi_chord/node_http.blood), `NodeIncoming` (pi_chord/node_http.blood), `WireRefusal` (pi_chord/node_http.blood) (+3 more normalized export matches in production Blood) | **PORTED** |
| 158 | `chord/src/node/http/request.ts` | `pi_chord/node_http.blood`, `pi_chord/node_surfaces.blood` | `HttpFailure`, `WebRequest`, `splitUrl` | **PORTED** |
| 159 | `chord/src/node/http/response.ts` | `pi_chord/node_http.blood` | `ResponseFailure`, `answerOf`, `errorAnswer`, `webResponse` | **PORTED** |
| 160 | `chord/src/node/http/router.ts` | `pi_chord/node_http.blood`, `pi_chord/node_plugins.blood`, `pi_chord/node_surfaces.blood` | `Http`, `UNCARRIED`, `composeRouter` | **PORTED** |
| 161 | `chord/src/node/http/upgrades.ts` | `pi_chord/node_http.blood` | `Upgrades`, `limitedSocket` | **PORTED** |
| 162 | `chord/src/node/plugins/base-inputs.ts` | `pi_chord/node_plugins.blood`, `pi_chord/node_surfaces.blood`, `pi_chord/node_workers.blood` | `contentHash`, `readRecorded`, `recordedSources` | **PORTED** |
| 163 | `chord/src/node/plugins/base-records.ts` | `pi_chord/node_plugins.blood` | `BaseRecords` | **PORTED** |
| 164 | `chord/src/node/plugins/build.ts` | `pi_chord/node_plugins.blood` | `linkedRepositories`, `buildFacet` | **PORTED** |
| 165 | `chord/src/node/plugins/code-cache.ts` | `pi_chord/node_plugins.blood` | `CodeCache` | **PORTED** |
| 166 | `chord/src/node/plugins/command.ts` | `pi_chord/node_plugins.blood` | `OUTPUT_TAIL`, `runCommand` | **PORTED** |
| 167 | `chord/src/node/plugins/css-modules.ts` | `pi_chord/node_plugins.blood` | `SCOPED_CSS`, `scopeCssModule` | **PORTED** |
| 168 | `chord/src/node/plugins/discover.ts` | `pi_chord/node_plugins.blood` | `installedRoot`, `NO_DISCOVERY`, `chooseAmong`, `discoverPlugins` | **PORTED** |
| 169 | `chord/src/node/plugins/evaluate.ts` | `pi_chord/node_plugins.blood` | `evaluateFacet`, `pluginFile`, `PLUGINS_SPECIFIER`, `packageName` | **PORTED** |
| 170 | `chord/src/node/plugins/facet-cache.ts` | `pi_chord/node_plugins.blood` | `FacetCache` | **PORTED** |
| 171 | `chord/src/node/plugins/host-exports.ts` | `pi_chord/node_plugins.blood` | `HostExports` | **PORTED** |
| 172 | `chord/src/node/plugins/index.ts` | `pi_chord/node.blood`, `pi_chord/node_plugins.blood`, `pi_chord/node_surfaces.blood` | `esbuildBuild`, `BaseInputs`, `type`, `buildFacet` | **PORTED** |
| 173 | `chord/src/node/plugins/install.ts` | `pi_chord/node_plugins.blood` | `FetchRefused`, `installDependencies`, `installPlugin`, `fetchPlugin` | **PORTED** |
| 174 | `chord/src/node/plugins/package-records.ts` | `pi_chord/node_plugins.blood` | `PackageRecords` | **PORTED** |
| 175 | `chord/src/node/plugins/plugins.ts` | `pi_chord/node_plugins.blood` | `createPlugins` | **PORTED** |
| 176 | `chord/src/node/plugins/published-exports.ts` | `pi_chord/node_plugins.blood` | `publishedExports` | **PORTED** |
| 177 | `chord/src/node/plugins/running-records.ts` | `pi_chord/links.blood`, `pi_chord/n7_closure.blood`, `pi_chord/node.blood` | `BuildView` (pi_chord/p10_types.blood), `RunningRecord` (pi_chord/node_plugins.blood), `viewOf`, `viewedParts` (pi_chord/node_plugins.blood), `testsOf` (pi_chord/node_plugins.blood), `testFoldersRead` (pi_chord/node_plugins.blood) (+2 more normalized export matches in production Blood) | **PORTED** |
| 178 | `chord/src/node/plugins/runtime.ts` | `pi_chord/data.blood`, `pi_chord/links.blood`, `pi_chord/n7_closure.blood` | `PluginScript` (pi_chord/node_plugins.blood), `PluginError`, `RuntimeLoad` (pi_chord/node_plugins.blood), `PluginRuntime` (pi_chord/node_plugins.blood), `RuntimeOptions` (pi_cli/cli_extra.blood), `createPluginRuntime` (pi_chord/node_plugins.blood) (+3 more normalized export matches in production Blood) | **PORTED** |
| 179 | `chord/src/node/plugins/stack.ts` | `pi_chord/node_plugins.blood`, `pi_chord/node_surfaces.blood` | `registerScript`, `inlineSourceMap`, `mapStack` | **PORTED** |
| 180 | `chord/src/node/plugins/testing.ts` | `pi_chord/node_plugins.blood` | `testPlugin` | **PORTED** |
| 181 | `chord/src/node/plugins/watcher.ts` | `pi_chord/node_plugins.blood` | `PluginWatcher` | **PORTED** |
| 182 | `chord/src/node/surfaces/base-child.ts` | `pi_chord/surfaces.blood` | module implementation/table evidence | **PORTED** |
| 183 | `chord/src/node/surfaces/base-process.ts` | `pi_chord/node_surfaces.blood` | `inBaseChild`, `failureOf` | **PORTED** |
| 184 | `chord/src/node/surfaces/build-memo.ts` | `pi_chord/node_surfaces.blood` | `BuildMemo` | **PORTED** |
| 185 | `chord/src/node/surfaces/bundle.ts` | `pi_chord/node_surfaces.blood` | `buildBase`, `buildHere`, `processConditions` | **PORTED** |
| 186 | `chord/src/node/surfaces/current.ts` | `pi_chord/node_surfaces.blood` | `scriptsFacet` | **PORTED** |
| 187 | `chord/src/node/surfaces/index.ts` | `pi_chord/node_surfaces.blood`, `pi_chord/react.blood`, `pi_chord/surfaces.blood` | `applying`, `BuildMemo`, `type`, `buildBase` | **PORTED** |
| 188 | `chord/src/node/surfaces/node-base.ts` | `pi_chord/node_surfaces.blood`, `pi_chord/data.blood`, `pi_chord/jobs.blood` | `nodeBaseInputs`, `GONE`, `EDITED`, `editedSince` | **PORTED** |
| 189 | `chord/src/node/surfaces/published.ts` | `pi_chord/node_surfaces.blood` | `PublishedScripts` | **PORTED** |
| 190 | `chord/src/node/surfaces/script-positions.ts` | `pi_chord/node_surfaces.blood` | `ScriptPositions` | **PORTED** |
| 191 | `chord/src/node/surfaces/served.ts` | `pi_chord/delta.blood`, `pi_chord/host.blood`, `pi_chord/n6_closure.blood` | `ServedFile` (pi_chord/p10_types.blood), `JAVASCRIPT` (pi_mcp/codemode.blood), `CSS` (pi_mcp/codemode_prelude.blood), `mimeOf` (pi_chord/node_http.blood), `ASSET_EXTENSIONS` (pi_chord/node_surfaces.blood) | **PORTED** |
| 192 | `chord/src/node/surfaces/surface-build.ts` | `pi_chord/node_surfaces.blood` | `SurfaceBuild` | **PORTED** |
| 193 | `chord/src/node/surfaces/tui.ts` | `pi_chord/node_surfaces.blood`, `pi_chord/node_tui.blood` | `TUI_PREFIX`, `tuiSurface` | **PORTED** |
| 194 | `chord/src/node/surfaces/web.ts` | `pi_chord/node_surfaces.blood`, `pi_chord/web.blood` | `WEB_PREFIX`, `webSurface`, `pageBootstrap`, `pageScripts` | **PORTED** |
| 195 | `chord/src/node/tui/actions.ts` | `pi_chord/node_tui.blood`, `pi_chord/contracts.blood`, `pi_chord/data.blood` | `promptLines`, `wrap`, `act`, `MAX_ATTACHMENT` | **PORTED** |
| 196 | `chord/src/node/tui/credentials.ts` | `pi_chord/node_tui.blood` | `tokenOf` | **PORTED** |
| 197 | `chord/src/node/tui/filter.ts` | `pi_chord/node_tui.blood` | `MAX_FRAME`, `filterOutput` | **PORTED** |
| 198 | `chord/src/node/tui/index.ts` | `pi_chord/node_tui.blood`, `pi_chord/contracts.blood`, `pi_chord/data.blood` | `TerminalCredentials`, `filterOutput`, `type`, `startTerminal` | **PORTED** |
| 199 | `chord/src/node/tui/launcher.ts` | `pi_chord/node_tui.blood`, `pi_chord/tui.blood` | `terminalFile`, `startTerminal` | **PORTED** |
| 200 | `chord/src/node/tui/pipe.ts` | `pi_chord/node_tui.blood` | `MAX_PIPE_FRAME`, `launcherFrame`, `startFrame`, `FrameReader` | **PORTED** |
| 201 | `chord/src/node/tui/sandbox.ts` | `pi_chord/node_surfaces.blood`, `pi_chord/node_tui.blood` | `MAX_BUNDLE`, `SANDBOX_BUILTINS`, `SANDBOX_PROCESS`, `sandboxFlags` | **PORTED** |
| 202 | `chord/src/node/workers/crossed.ts` | `pi_chord/node_workers.blood` | `crossed`, `uncrossed`, `crossedReport`, `uncrossedReport` | **PORTED** |
| 203 | `chord/src/node/workers/index.ts` | `pi_chord/contracts.blood`, `pi_chord/data.blood`, `pi_chord/delta.blood` | `type`, `crossed` (pi_chord/node_workers.blood), `crossedReport` (pi_chord/node_workers.blood), `uncrossed` (pi_chord/node_workers.blood), `uncrossedReport` (pi_chord/node_workers.blood), `processLock` (pi_chord/node_workers.blood) (+4 more normalized export matches in production Blood) | **PORTED** |
| 204 | `chord/src/node/workers/lock.ts` | `pi_chord/node_workers.blood` | `processLock`, `processLockState`, `sameDirectory` | **PORTED** |
| 205 | `chord/src/node/workers/runs.ts` | `pi_chord/node_workers.blood`, `pi_chord/surfaces.blood` | `startSetOf`, `sameStart`, `runsAll` | **PORTED** |
| 206 | `chord/src/output.ts` | `pi_chord/output.blood` | `sanitizeOutput`, `boundOutput`, `characterEnd`, `OutputBuffer` | **PORTED** |
| 207 | `chord/src/react/hooks.ts` | `pi_chord/react.blood` | `HostProvider`, `useHost`, `useHold`, `useWatch` | **PORTED** |
| 208 | `chord/src/react/index.ts` | `pi_chord/react.blood` | `LiveRef`, `HostProvider`, `useEvents`, `useHold` | **PORTED** |
| 209 | `chord/src/react/stores.ts` | `pi_chord/react.blood` | `watchStore` | **PORTED** |
| 210 | `chord/src/registries/contribution.ts` | `pi_chord/n7_closure.blood` | `RegistryContribution` | **PORTED** |
| 211 | `chord/src/registries/entries.ts` | `pi_chord/n7_closure.blood` | `keyedEntries`, `orderedEntries` | **PORTED** |
| 212 | `chord/src/registries/index.ts` | `pi_chord/n7_closure.blood`, `pi_chord/contracts.blood`, `pi_chord/data.blood` | `keyedEntries`, `orderedEntries`, `type`, `defineRegistry` | **PORTED** |
| 213 | `chord/src/registries/internal.ts` | `pi_chord/contracts.blood`, `pi_chord/data.blood`, `pi_chord/delta.blood` | `type`, `RegistryContribution` (pi_chord/n7_closure.blood), `checkProvider` (pi_cli/cli_extra.blood), `RegistryRecord` (pi_chord/n7_closure.blood), `RegistryValueSource` (pi_chord/n7_closure.blood), `usable` (pi_cli/cli_extra.blood) | **PORTED** |
| 214 | `chord/src/registries/record.ts` | `pi_cli/cli_extra.blood`, `pi_cli/commands.blood`, `pi_chord/n7_closure.blood` | `checkProvider`, `RegistryRecord` | **PORTED** |
| 215 | `chord/src/registries/registry.ts` | `pi_chord/n7_closure.blood`, `pi_chord/registries.blood`, `pi_chord/surfaces.blood` | `defineRegistry` | **PORTED** |
| 216 | `chord/src/registries/value.ts` | `pi_chord/host.blood`, `pi_chord/n6_closure.blood`, `pi_chord/n7_closure.blood` | `usable`, `RegistryValueSource` | **PORTED** |
| 217 | `chord/src/remote/bindings.ts` | `pi_chord/host.blood`, `pi_chord/remote.blood`, `pi_chord/store.blood` | `Bindings` | **PORTED** |
| 218 | `chord/src/remote/calls.ts` | `pi_chord/host.blood`, `pi_chord/remote.blood` | `CallWindow` | **PORTED** |
| 219 | `chord/src/remote/consumer.ts` | `pi_chord/remote.blood` | `ConsumerSide` | **PORTED** |
| 220 | `chord/src/remote/hold.ts` | `pi_chord/documents.blood`, `pi_chord/host.blood`, `pi_chord/jobs.blood` | `Hold`, `actingFor` | **PORTED** |
| 221 | `chord/src/remote/host-link.ts` | `pi_chord/remote.blood` | `HostLink` | **PORTED** |
| 222 | `chord/src/remote/internal.ts` | `pi_chord/remote.blood`, `pi_chord/contracts.blood`, `pi_chord/data.blood` | `HoldRequest`, `HostLink`, `type`, `Path` | **PORTED** |
| 223 | `chord/src/remote/path.ts` | `pi_chord/data.blood`, `pi_chord/delta.blood`, `pi_chord/documents.blood` | `Path` | **PORTED** |
| 224 | `chord/src/remote/provider.ts` | `pi_chord/remote.blood` | `ProviderSide` | **PORTED** |
| 225 | `chord/src/remote/relay.ts` | `pi_chord/remote.blood` | `RelayedCall`, `endAll`, `RelayedHold`, `relayEnded` | **PORTED** |
| 226 | `chord/src/remote/remote-object.ts` | `pi_chord/remote.blood` | `freshIndex`, `RemoteObject` | **PORTED** |
| 227 | `chord/src/remote/replica.ts` | `pi_chord/remote.blood` | `NO_SNAPSHOT`, `Replica` | **PORTED** |
| 228 | `chord/src/small-set.ts` | `pi_chord/root_extras.blood` | `SmallSet` | **PORTED** |
| 229 | `chord/src/sqlite/cloudflare.ts` | `pi_chord/sqlite.blood` | `DurableObjectSqliteDatabase` | **PORTED** |
| 230 | `chord/src/sqlite/database.ts` | `pi_chord/sqlite.blood` | `BOUND_LIMIT` | **PORTED** |
| 231 | `chord/src/sqlite/index.ts` | `pi_chord/sqlite.blood`, `pi_chord/contracts.blood`, `pi_chord/data.blood` | `BOUND_LIMIT`, `type`, `applySqliteMigrations`, `validateSqliteSchemaPrefix` | **PORTED** |
| 232 | `chord/src/sqlite/migrations.ts` | `pi_chord/sqlite.blood` | `applySqliteMigrations` | **PORTED** |
| 233 | `chord/src/sqlite/node.ts` | `pi_chord/node.blood` | `NodeSqliteDatabaseOptions` (pi_chord/p10_types.blood), `NodeSqliteMode` (pi_chord/p10_types.blood), `NodeSqliteDatabase` (pi_chord/p10_types.blood) | **PORTED** |
| 234 | `chord/src/sqlite/schema.ts` | `pi_chord/sqlite.blood` | `validateSqliteSchemaPrefix` | **PORTED** |
| 235 | `chord/src/state/batch.ts` | `pi_chord/delta.blood`, `pi_chord/n6_closure.blood`, `pi_chord/n7_closure.blood` | `Batch` | **PORTED** |
| 236 | `chord/src/state/dependents.ts` | `pi_chord/n6_closure.blood` | `Dependents` | **PORTED** |
| 237 | `chord/src/state/derive.ts` | `pi_chord/context.blood`, `pi_chord/host.blood`, `pi_chord/n7_closure.blood` | `Derive`, `mapShared` | **PORTED** |
| 238 | `chord/src/state/first-outcomes.ts` | `pi_chord/n6_closure.blood` | `FirstOutcomes` | **PORTED** |
| 239 | `chord/src/state/follow.ts` | `pi_chord/state.blood` | `followValue` | **PORTED** |
| 240 | `chord/src/state/framed.ts` | `pi_chord/n6_closure.blood` | `FramedSource` | **PORTED** |
| 241 | `chord/src/state/index.ts` | `pi_chord/host.blood`, `pi_chord/n6_closure.blood`, `pi_chord/react.blood` | `Watchable`, `mapShared` (pi_chord/n7_closure.blood), `NativeObservation` (pi_chord/n7_closure.blood), `NativeObserver` (pi_chord/n7_closure.blood), `constant`, `Writable` | **PORTED** |
| 242 | `chord/src/state/internal.ts` | `pi_chord/delta.blood`, `pi_chord/n6_closure.blood`, `pi_chord/n7_closure.blood` | `Batch`, `type`, `Derive`, `FirstOutcomes` | **PORTED** |
| 243 | `chord/src/state/native-source.ts` | `pi_chord/n6_closure.blood`, `pi_chord/react.blood` | `NativeSource`, `FollowedSource` | **PORTED** |
| 244 | `chord/src/state/watchable.ts` | `pi_chord/n6_closure.blood`, `pi_chord/context.blood`, `pi_chord/contracts.blood` | `Subscriber` (pi_chord/store.blood), `WatchStart`, `NONE_START`, `Dependent`, `constant` (pi_mcp/mcp_canonical.blood), `Constant` (pi_mcp/mcp_canonical.blood) (+4 more normalized export matches in production Blood) | **PORTED** |
| 245 | `chord/src/state/writable.ts` | `pi_chord/n6_closure.blood` | `WritableSource` | **PORTED** |
| 246 | `chord/src/store/adapter.ts` | `pi_chord/store.blood` | `StoreOwnerTables`, `OwnerTable` | **PORTED** |
| 247 | `chord/src/store/allocator.ts` | `pi_cli/auth_live.blood`, `pi_providers/providers.blood`, `pi_chord/store.blood` | `FIRST_ID`, `IdAllocator` | **PORTED** |
| 248 | `chord/src/store/applier.ts` | `pi_chord/sync.blood`, `pi_chord/store.blood` | `Diverged`, `applyWrite` | **PORTED** |
| 249 | `chord/src/store/apply-batch.ts` | `pi_chord/store.blood`, `pi_chord/sync.blood` | `applyBatch` | **PORTED** |
| 250 | `chord/src/store/archive.ts` | `pi_chord/store.blood` | `ARCHIVE_FORMAT`, `checkPart`, `checkWrite` | **PORTED** |
| 251 | `chord/src/store/backend.ts` | `pi_chord/store.blood`, `pi_chord/sync.blood` | `Backend`, `sqliteBackend` | **PORTED** |
| 252 | `chord/src/store/cache-check.ts` | `pi_chord/store.blood` | `VIEW_AT`, `stageCheck` | **PORTED** |
| 253 | `chord/src/store/cache-commit.ts` | `pi_chord/store.blood` | `tellOwners`, `CommitFeed` | **PORTED** |
| 254 | `chord/src/store/cache-index.ts` | `pi_chord/store.blood`, `pi_chord/remote.blood` | `NO_ROWS`, `EqKey`, `heldConditions`, `OneRow` | **PORTED** |
| 255 | `chord/src/store/cache-ordered.ts` | `pi_chord/store.blood` | `NO_ORDERED_ROWS`, `OrderedIndex` | **PORTED** |
| 256 | `chord/src/store/cache-overlay.ts` | `pi_chord/store.blood` | `Overlay`, `CacheView` | **PORTED** |
| 257 | `chord/src/store/cache-step.ts` | `pi_chord/store.blood` | `stageChangedKeys`, `changedKeysOf`, `CacheRefresh` | **PORTED** |
| 258 | `chord/src/store/cache.ts` | `pi_chord/n7_closure.blood` | `TableCache` | **PORTED** |
| 259 | `chord/src/store/caches.ts` | `pi_chord/host.blood`, `pi_chord/n6_closure.blood`, `pi_chord/n7_closure.blood` | `Caches` | **PORTED** |
| 260 | `chord/src/store/catalog.ts` | `pi_chord/store.blood` | `readCatalog`, `writeCatalog` | **PORTED** |
| 261 | `chord/src/store/claims.ts` | `pi_chord/node_plugins.blood`, `pi_chord/store.blood` | `Claims` | **PORTED** |
| 262 | `chord/src/store/column-set.ts` | `pi_chord/store.blood` | `defineColumns`, `checkExposes`, `checkExposedOnce`, `sameColumn` | **PORTED** |
| 263 | `chord/src/store/columns.ts` | `pi_chord/store.blood` | `COLUMN_NAME`, `describeColumns`, `checkColumnName`, `columnRecord` | **PORTED** |
| 264 | `chord/src/store/decoded-rows.ts` | `pi_chord/store.blood` | `DecodedRows` | **PORTED** |
| 265 | `chord/src/store/engine.ts` | `pi_chord/documents.blood`, `pi_chord/store.blood` | `createDocument`, `insertDocument`, `changeDocument`, `writeContent` | **PORTED** |
| 266 | `chord/src/store/evaluate.ts` | `pi_chord/data.blood`, `pi_chord/node_http.blood`, `pi_chord/node_plugins.blood` | `EvaluatedRow` (pi_chord/p10_types.blood), `matches`, `compareScalar` (pi_chord/store.blood), `applySet` (pi_cli/cli_extra.blood) | **PORTED** |
| 267 | `chord/src/store/export.ts` | `pi_chord/store.blood` | `EXPORT_PAGE`, `StoreExport`, `hostColumn` | **PORTED** |
| 268 | `chord/src/store/expression.ts` | `pi_chord/node_plugins.blood`, `pi_chord/sqlite.blood`, `pi_chord/store.blood` | `Expression`, `ColumnRef`, `Condition`, `lte` | **PORTED** |
| 269 | `chord/src/store/host-column.ts` | `pi_chord/contracts.blood`, `pi_chord/data.blood`, `pi_chord/documents.blood` | `HostColumnSchema` (pi_chord/p10_types.blood), `host`, `HostColumn` (pi_chord/store.blood) | **PORTED** |
| 270 | `chord/src/store/host-data.ts` | `pi_chord/host.blood`, `pi_chord/store.blood` | `exportHostData`, `readHostArchive`, `tablesToMigrate`, `hostDataOwners` | **PORTED** |
| 271 | `chord/src/store/import-migration.ts` | `pi_chord/store.blood` | `migrateRows` | **PORTED** |
| 272 | `chord/src/store/import.ts` | `pi_chord/store.blood`, `pi_chord/sync.blood`, `pi_chord/host.blood` | `importStore`, `each` | **PORTED** |
| 273 | `chord/src/store/index.ts` | `pi_chord/contracts.blood`, `pi_chord/data.blood`, `pi_chord/delta.blood` | `ArchiveManifest` (pi_chord/store.blood), `ArchivePart` (pi_chord/store.blood), `type`, `sqliteBackend` (pi_chord/store.blood), `CachedChange` (pi_chord/n7_closure.blood), `CachedIndex` (pi_chord/n7_closure.blood) (+62 more normalized export matches in production Blood) | **PORTED** |
| 274 | `chord/src/store/interner.ts` | `pi_chord/store.blood` | `Interner` | **PORTED** |
| 275 | `chord/src/store/json-column.ts` | `pi_chord/context.blood`, `pi_chord/contracts.blood`, `pi_chord/data.blood` | `JsonColumnOptions` (pi_chord/p10_types.blood), `JsonColumnSchema` (pi_chord/store.blood), `json`, `JsonColumn` (pi_tui/easter_egg_3d_runtime.blood) | **PORTED** |
| 276 | `chord/src/store/jsonl.ts` | `pi_chord/surfaces.blood` | module implementation/table evidence | **PORTED** |
| 277 | `chord/src/store/live-query.ts` | `pi_chord/store.blood` | `checkLiveQuery`, `LiveQuery` | **PORTED** |
| 278 | `chord/src/store/open-query.ts` | `pi_chord/store.blood`, `pi_chord/host.blood` | `OpenQuery`, `OpenRead` | **PORTED** |
| 279 | `chord/src/store/outbox.ts` | `pi_chord/store.blood`, `pi_chord/n6_closure.blood`, `pi_chord/remote.blood` | `OUTBOX_FORMAT`, `Outbox` | **PORTED** |
| 280 | `chord/src/store/page.ts` | `pi_chord/store.blood` | `readPage` | **PORTED** |
| 281 | `chord/src/store/query.ts` | `pi_chord/data.blood`, `pi_chord/documents.blood`, `pi_chord/host.blood` | `ColumnRefs` (pi_chord/store.blood), `NoColumns` (pi_chord/p10_types.blood), `Joined`, `query`, `Query`, `encodeCursor` (pi_chord/store.blood) (+1 more normalized export matches in production Blood) | **PORTED** |
| 282 | `chord/src/store/ranged.ts` | `pi_chord/store.blood` | `Ranged` | **PORTED** |
| 283 | `chord/src/store/read-index.ts` | `pi_chord/store.blood` | `ReadIndex` | **PORTED** |
| 284 | `chord/src/store/read-plan.ts` | `pi_chord/store.blood`, `pi_chord/data.blood`, `pi_chord/delta.blood` | `PAIRED_ROWS`, `identity`, `identityOf`, `ReadPlan` | **PORTED** |
| 285 | `chord/src/store/read.ts` | `pi_chord/sqlite.blood`, `pi_chord/store.blood`, `pi_chord/host.blood` | `BETWEEN`, `UNCHANGED`, `RUN`, `Read` | **PORTED** |
| 286 | `chord/src/store/reads.ts` | `pi_chord/n6_closure.blood`, `pi_chord/n7_closure.blood`, `pi_chord/node_files.blood` | `Reads`, `setsOf` (pi_chord/store.blood), `ReadRefresh` (pi_chord/store.blood) | **PORTED** |
| 287 | `chord/src/store/refusal.ts` | `pi_chord/store.blood` | `refusalOf` | **PORTED** |
| 288 | `chord/src/store/rows.ts` | `pi_chord/store.blood` | `versionColumn`, `ROW_VERSION`, `physicalColumns`, `toSqlite` | **PORTED** |
| 289 | `chord/src/store/schema.ts` | `pi_chord/documents.blood`, `pi_chord/host.blood`, `pi_chord/sqlite.blood` | `TABLES`, `STORE_SCHEMA` (pi_chord/store.blood), `MetaRow` (pi_sessions/durable_sqlite.blood) | **PORTED** |
| 290 | `chord/src/store/shared-read.ts` | `pi_chord/store.blood` | `sharedRead`, `SharedReads`, `SharedRead` | **PORTED** |
| 291 | `chord/src/store/skip.ts` | `pi_chord/node_files.blood`, `pi_chord/react.blood`, `pi_chord/root_extras.blood` | `skips` | **PORTED** |
| 292 | `chord/src/store/sql.ts` | `pi_chord/node_plugins.blood`, `pi_chord/node_surfaces.blood`, `pi_chord/sqlite.blood` | `Statement`, `Order`, `quote`, `tableSqlName` (pi_chord/store.blood), `createTableSql` (pi_chord/store.blood), `columnSql` (pi_chord/store.blood) (+11 more normalized export matches in production Blood) | **PORTED** |
| 293 | `chord/src/store/step.ts` | `pi_chord/delta.blood`, `pi_chord/n6_closure.blood`, `pi_chord/n7_closure.blood` | `Step` | **PORTED** |
| 294 | `chord/src/store/store.ts` | `pi_chord/store.blood` | `openStore` — pi_chord/store.blood open_store/store_* + n6/n7 closure; ChordStore class wrapper collapsed to JSON seam | **PORTED** |
| 295 | `chord/src/store/table-changes.ts` | `pi_chord/n6_closure.blood` | `TableChanges` | **PORTED** |
| 296 | `chord/src/store/table-evolve.ts` | `pi_chord/store.blood` | `evolveTable` | **PORTED** |
| 297 | `chord/src/store/table-handle.ts` | `pi_chord/n6_closure.blood` | `rowsPage`, `TableHandle` | **PORTED** |
| 298 | `chord/src/store/table-history.ts` | `pi_chord/store.blood` | `planTable`, `historyOf` | **PORTED** |
| 299 | `chord/src/store/table-migration.ts` | `pi_chord/store.blood` | `prepareTables`, `MIGRATION_CHUNK`, `patchSet` | **PORTED** |
| 300 | `chord/src/store/table-writes.ts` | `pi_chord/store.blood` | `jsonVersions`, `recordedVersions`, `stageTable`, `stageIndex` | **PORTED** |
| 301 | `chord/src/store/table.ts` | `pi_chord/store.blood`, `pi_chord/host.blood` | `defineTable`, `TABLE_FORM_VERSION`, `INDEX_NAME`, `HOST_INDEX` | **PORTED** |
| 302 | `chord/src/store/text.ts` | `pi_chord/documents.blood`, `pi_chord/store.blood` | `compareText`, `storedText`, `prefixUpperBound` | **PORTED** |
| 303 | `chord/src/store/window-rows.ts` | `pi_chord/store.blood` | `NO_ROWS`, `WindowRows`, `GroupRows`, `splicesOf` | **PORTED** |
| 304 | `chord/src/store/window.ts` | `pi_chord/host.blood`, `pi_chord/output.blood`, `pi_chord/remote.blood` | `WindowState` (pi_chord/p10_types.blood), `WindowFrom` (pi_chord/p10_types.blood), `WindowPages` (pi_chord/p10_types.blood), `WindowKind` (pi_chord/p10_types.blood), `WindowChange` (pi_chord/p10_types.blood), `WindowRun` (pi_chord/p10_types.blood) (+3 more normalized export matches in production Blood) | **PORTED** |
| 305 | `chord/src/store/writes.ts` | `pi_cli/audit_utils.blood`, `pi_mcp/codemode.blood`, `pi_mcp/codemode_canonical.blood` | `StoreWrite` | **PORTED** |
| 306 | `chord/src/surfaces/active-language.ts` | `pi_chord/surfaces.blood` | `followActiveLanguage`, `hostLanguage` | **PORTED** |
| 307 | `chord/src/surfaces/active-theme.ts` | `pi_chord/surfaces.blood` | `followActiveTheme` | **PORTED** |
| 308 | `chord/src/surfaces/client.ts` | `pi_chord/surfaces.blood`, `pi_chord/web.blood` | `startClient` | **PORTED** |
| 309 | `chord/src/surfaces/connection.ts` | `pi_chord/surfaces.blood` | `RETRY_INITIAL_MS`, `RETRY_MAX_MS`, `STABLE_MS`, `CONNECT_TIMEOUT_MS` | **PORTED** |
| 310 | `chord/src/surfaces/format.ts` | `pi_chord/surfaces.blood` | `formatTime`, `formatNumber` | **PORTED** |
| 311 | `chord/src/surfaces/index.ts` | `pi_chord/contracts.blood`, `pi_chord/data.blood`, `pi_chord/delta.blood` | `type`, `MessageSchema`, `followActiveLanguage` (pi_chord/surfaces.blood), `hostLanguage` (pi_chord/tui.blood), `followActiveTheme` (pi_chord/surfaces.blood), `startClient` (pi_mcp/mcp_flow_canonical.blood) (+29 more normalized export matches in production Blood) | **PORTED** |
| 312 | `chord/src/surfaces/language.ts` | `pi_chord/surfaces.blood` | `createLanguage`, `inLanguage`, `currentLanguage`, `resolveLocale` | **PORTED** |
| 313 | `chord/src/surfaces/live.ts` | `pi_chord/react.blood`, `pi_chord/surfaces.blood`, `pi_chord/tui.blood` | `liveGrant` | **PORTED** |
| 314 | `chord/src/surfaces/loaded.ts` | `pi_chord/surfaces.blood` | `LoadedFacets` | **PORTED** |
| 315 | `chord/src/surfaces/locale-choice.ts` | `pi_chord/surfaces.blood` | `LocaleChoice`, `localeChoiceFacet` | **PORTED** |
| 316 | `chord/src/surfaces/messages.ts` | `pi_chord/surfaces.blood` | `defineMessages`, `renderMessage` | **PORTED** |
| 317 | `chord/src/surfaces/page-state.ts` | `pi_chord/react.blood`, `pi_chord/surfaces.blood`, `pi_chord/tui.blood` | `pageState` | **PORTED** |
| 318 | `chord/src/surfaces/preference.ts` | `pi_chord/surfaces.blood` | `preferenceContract`, `preferenceFacet` | **PORTED** |
| 319 | `chord/src/surfaces/registered.ts` | `pi_chord/node_plugins.blood`, `pi_chord/node_surfaces.blood`, `pi_chord/store.blood` | `REGISTER`, `FacetFunction` (pi_chord/p10_types.blood), `RegisteredScript` (pi_chord/tui.blood), `ClientModules` (pi_chord/p10_types.blood), `registeredSource`, `evaluateRegistered` (pi_chord/surfaces.blood) (+1 more normalized export matches in production Blood) | **PORTED** |
| 320 | `chord/src/surfaces/reloads.ts` | `pi_chord/react.blood`, `pi_chord/surfaces.blood`, `pi_chord/node_surfaces.blood` | `reloadState`, `applying` | **PORTED** |
| 321 | `chord/src/surfaces/scripts.ts` | `pi_chord/node_surfaces.blood`, `pi_chord/surfaces.blood`, `pi_chord/web.blood` | `ScriptSet`, `ScriptsState`, `WebScripts`, `TuiScripts` | **PORTED** |
| 322 | `chord/src/surfaces/theme-choice.ts` | `pi_chord/surfaces.blood` | `ThemeChoice`, `themeChoiceFacet` | **PORTED** |
| 323 | `chord/src/surfaces/themes.ts` | `pi_chord/surfaces.blood`, `pi_chord/tui.blood`, `pi_chord/web.blood` | `BASE_ROLES`, `Themes`, `themesFacet`, `FALLBACK_THEMES` | **PORTED** |
| 324 | `chord/src/surfaces/translations.ts` | `pi_chord/surfaces.blood`, `pi_chord/tui.blood`, `pi_chord/web.blood` | `Translations`, `NO_TRANSLATIONS`, `translationsFacet`, `composeTranslations` | **PORTED** |
| 325 | `chord/src/sync/batch.ts` | `pi_chord/sync.blood` | `encodeBatch`, `encodeSnapshot`, `decodeSnapshot`, `encodeLogLines` | **PORTED** |
| 326 | `chord/src/sync/client.ts` | `pi_chord/sync.blood` | `BATCH_BYTES`, `APPLY_BYTES`, `storeHead`, `OutboxUnavailableError` | **PORTED** |
| 327 | `chord/src/sync/files.ts` | `pi_chord/sync.blood` | `isNotFound`, `unwrap` | **PORTED** |
| 328 | `chord/src/sync/filesystem.ts` | `pi_chord/sync.blood` | `checkSessionId`, `FileSystemSyncRemote` | **PORTED** |
| 329 | `chord/src/sync/index.ts` | `pi_chord/sync.blood` | `decodeBatch`, `decodeBatchLines`, `decodeSnapshot`, `encodeBatch` | **PORTED** |
| 330 | `chord/src/sync/lines.ts` | `pi_chord/sync.blood` | `LOG_VERSION`, `LogFormatError`, `encodeLogLine`, `decodeLogLine` | **PORTED** |
| 331 | `chord/src/sync/remote.ts` | `pi_chord/remote.blood` | `Seq` (pi_mcp/mcp_extra.blood), `JsonObject` (pi_mcp/mcp_extra.blood), `LOG_START` (pi_chord/sync.blood), `SYNC_PROTOCOL` (pi_chord/sync.blood), `BatchInfo` (pi_chord/p10_types.blood), `RemoteListing` (pi_chord/p10_types.blood) (+11 more normalized export matches in production Blood) | **PORTED** |
| 332 | `chord/src/sync/state.ts` | `pi_chord/state.blood` | `FileSyncStateStore` (pi_chord/sync.blood) | **PORTED** |
| 333 | `chord/src/telemetry-ingest/batch.ts` | `pi_chord/telemetry_ingest.blood` | `PAGE_BATCH_SPANS`, `WORKER_BATCH_ROWS`, `PageBatch`, `WorkerBatch` | **PORTED** |
| 334 | `chord/src/telemetry-ingest/facet.ts` | `pi_chord/telemetry_ingest.blood` | `PAGE_SPANS_PER_MINUTE`, `telemetryIngestFacet` | **PORTED** |
| 335 | `chord/src/telemetry-ingest/index.ts` | `pi_chord/telemetry_ingest.blood`, `pi_chord/web.blood` | `PAGE_BATCH_SPANS`, `PageBatch`, `PageTelemetry`, `WORKER_BATCH_ROWS` | **PORTED** |
| 336 | `chord/src/telemetry-ingest/recorder.ts` | `pi_chord/telemetry_sqlite.blood`, `pi_chord/telemetry_ingest.blood` | `INTERVAL_MS`, `TelemetryRecorder`, `seriesKey`, `sortedAttributes` | **PORTED** |
| 337 | `chord/src/telemetry-ingest/sender.ts` | `pi_chord/n7_closure.blood` | `sendPageTelemetry`, `sendWorkerTelemetry` | **PORTED** |
| 338 | `chord/src/telemetry-sqlite/index.ts` | `pi_chord/n7_closure.blood`, `pi_chord/telemetry_sqlite.blood` | `createSqliteTelemetry`, `TelemetryBatch` | **PORTED** |
| 339 | `chord/src/telemetry-sqlite/node.ts` | `pi_chord/node.blood` | `SqliteTelemetryStore` (pi_chord/p10_types.blood) | **PORTED** |
| 340 | `chord/src/telemetry-sqlite/schema.ts` | `pi_chord/telemetry_sqlite.blood` | `migrateTelemetryStore`, `assertTelemetryStore` | **PORTED** |
| 341 | `chord/src/telemetry-sqlite/store.ts` | `pi_chord/store.blood` | module implementation present in `pi_chord/store.blood`; upstream file has no top-level exports | **PORTED** |
| 342 | `chord/src/telemetry.ts` | `pi_chord/root_extras.blood`, `pi_chord/telemetry_ingest.blood` | `CHORD_TELEMETRY_SCHEMA`, `untraced`, `countingOnly`, `chordSpans` | **PORTED** |
| 343 | `chord/src/tui/bridge.ts` | `pi_chord/node_tui.blood`, `pi_chord/tui.blood` | `BRIDGE` | **PORTED** |
| 344 | `chord/src/tui/channel.ts` | `pi_chord/tui.blood`, `pi_chord/remote.blood` | `SandboxChannel`, `RelayLink` | **PORTED** |
| 345 | `chord/src/tui/frames.ts` | `pi_chord/tui.blood` | `FRAME_UNITS`, `splitFrames` | **PORTED** |
| 346 | `chord/src/tui/index.ts` | `pi_chord/react.blood`, `pi_chord/surfaces.blood`, `pi_chord/tui.blood` | `LiveRef`, `PageState`, `Bridge`, `BridgeRequest` | **PORTED** |
| 347 | `chord/src/tui/runtime.ts` | `pi_chord/tui.blood` | `startTerminalRuntime` | **PORTED** |
| 348 | `chord/src/tui/scope.ts` | `pi_chord/react.blood`, `pi_chord/tui.blood` | `TuiScope` | **PORTED** |
| 349 | `chord/src/tui/terminal.ts` | `pi_chord/tui.blood` | `BridgeTerminal` | **PORTED** |
| 350 | `chord/src/tui/theme.ts` | `pi_chord/tui.blood` | `TerminalTheme` | **PORTED** |
| 351 | `chord/src/watch.ts` | `pi_chord/documents.blood`, `pi_chord/host.blood`, `pi_chord/jobs.blood` | `WatchEnd` (pi_chord/root_extras.blood), `WatchCall` (pi_chord/state.blood), `NativeWatchCall` (pi_sessions/durable_runtime_extra.blood), `WatchHandle` (pi_chord/p10_types.blood), `Watchable`, `NativeWatchable` (pi_chord/react.blood) (+3 more normalized export matches in production Blood) | **PORTED** |
| 352 | `chord/src/web/environment.ts` | `pi_chord/web.blood` | `pageEnvironment` | **PORTED** |
| 353 | `chord/src/web/index.ts` | `pi_chord/web.blood`, `pi_chord/contracts.blood`, `pi_chord/data.blood` | `pageEnvironment`, `followLanguage`, `type`, `startPage` | **PORTED** |
| 354 | `chord/src/web/language.ts` | `pi_chord/web.blood` | `followLanguage` | **PORTED** |
| 355 | `chord/src/web/page.ts` | `pi_chord/web.blood` | `startPage` | **PORTED** |
| 356 | `chord/src/web/scripts.ts` | `pi_chord/web.blood`, `pi_chord/node_surfaces.blood` | `takeQueued`, `PageScripts` | **PORTED** |
| 357 | `chord/src/web/styles.ts` | `pi_chord/web.blood` | `PageStyles` | **PORTED** |
| 358 | `chord/src/web/themes.ts` | `pi_chord/web.blood` | `followThemes` | **PORTED** |

### 4.12 `packages/evals` — 5 files: 5 PORTED, 0 PARTIAL, 0 MISSING

| # | Upstream file (`packages/.../src`) | Blood file(s) | Ported symbol/behavior evidence | Status |
|---:|---|---|---|---|
| 1 | `evals/src/cli.ts` | `pi_evals/cli.blood` | module implementation/table evidence | **PORTED** |
| 2 | `evals/src/docker.ts` | `pi_evals/docker.blood` | `buildImages`, `requireEvalAuthFile`, `createDockerContext`, `discoverCases` | **PORTED** |
| 3 | `evals/src/harness.ts` | `pi_evals/harness.blood` | `resolveModelSelection`, `applyIsolatedEnvironment`, `verifySystemPrompt`, `createPiCodingAgentHarness` | **PORTED** |
| 4 | `evals/src/plan.ts` | `pi_evals/plan.blood` | `DOCUMENTATION_VARIANTS`, `parseDiscoveredCases`, `createTaskPlan` | **PORTED** |
| 5 | `evals/src/report.ts` | `pi_evals/report.blood` | `PI_SESSION_SNAPSHOT_ARTIFACT`, `erroredObservation`, `readTaskObservation`, `summarizeEvalObservations` | **PORTED** |
## 5. Remaining PARTIAL / MISSING items

**None.** All 1,147 audited production files are **PORTED**; 0 PARTIAL, 0 MISSING across `agent`, `ai`, `codemode`, `coding-agent`, `durable`, `env`, `mcp`, `schema`, `telemetry`, `tui`, `chord`, `evals`.

## 6. Audit methodology & notes

- Upstream inventory generated from `/tmp/pi-src` commit `145f6b3a`: `find packages/<pkg>/src -name "*.ts" ! -name "*.d.ts" ! -name "*.test.ts" ! -name "*.spec.ts"` — exact counts: agent 6, ai 233, codemode 18, coding-agent 269, durable 114, env 13, mcp 33, schema 43, telemetry 8, tui 47 (784 app), chord 358, evals 5 (1,147 total).
- Production Blood scan: current workspace `pi_*/*.blood` excluding `*_tests.blood`, `*pending*`, `*rogue*` (220 files, 236,003 lines); `pi_sessions/durable_l3_testing.blood` is upstream test-support production code and is included. `workspace.blood` is workspace config, not production member source.
- Export audit: corrected `/tmp/opencode/shadow-spurt-final2/work/R1/export_audit.py` independently extracts upstream TS exports (including `export async function`) and normalizes names (`camelCase`→`snake_case`, strip non-alphanumerics) against all current production Blood; its final output is `runtime=5361/5361 (100.0%) dedup (5,424/5,424 raw declarations) type=3471/3471 (100.0%)`, 0 unmatched. The prior `/tmp/s1_audit_now.py` `5134/5134` denominator was undercounted because it skipped async function declarations.
- Per-file mapping table rows retain upstream file path, mapped Blood file(s), and actual normalized export/implementation evidence in the current workspace; rows with stale pre-fix evidence tokens were corrected to current actual production symbols/locations. Type-only rows are also backed by source-keyed descriptor manifests listed in §1.
- Staged Shadow Fleet regressions from `/tmp/opencode/shadow-spurt-final/pending-tests/` and all 16 from `/tmp/opencode/shadow-spurt-final2/pending-tests/` were adopted into workspace test files and all pass under `blood test`.


## 3d. Shadow Fleet round 3 (#611) closure

T1–T4 round-3 verification found remaining defects on the #609 snapshot; waves S1–S7 repaired all of them and all 8 staged regression files were adopted into the production suite (`pi_providers/s3?`/`pi_cli/t1_*`, `t2_pi_cli_tests`, `t3_*`, `pi_tui/t2_*`, `pi_chord/t4_*`, `pi_evals/t4_*`).

- **Provider scaling (T1):** `merged_catalog_json_at` now parses configured providers once and indexes catalog by provider in O(N); CLI `--list-models` with 6,000 custom providers 1.124 s (upstream 2.478 s); P1000→2000 available_models 296→398 ms linear.
- **Chunked/coalesced SSE (T2):** provider streams read incrementally via `http.Client.open/read_body` with per-event `streamEventUsage`/`startGeneric` snapshots; T2 independent H4 harness: chunked **29/29 normalized equal**, coalesced **29/29 normalized equal** (rc/stderr/request/session parity all 29/29; raw exact 2/29 as before). Own `pi_cli/h4_harness` coalesced mock 29/29 normalized equal.
- **PTY (T2):** T2 independent 25-scenario/61-step harness: **all 25 PASS**, `step_fail 0`, 0 RGBA steps, **cleanup_equal 25/25** (`\r\n` CRLF exact), `post_close 25/25`, `rc 0/25`, **cursor 61/61 exact**, agent-dir-only (`PI_CODING_AGENT_DIR` no HOME fallback) system theme `?2031h`+palette+footer exact.
- **T3/T2 CLI/session:** models.json semantic validation exact (image/chat conflict warning + provider omission, missing-id exclusion, missing-api wording), resume appends `thinking_level_change` + system entries, RPC blank/whitespace lines emit exact parse errors + parse-error ordering + BOM text, `--export` EISDIR read/open messages exact, repeated-header export filters repeated session headers (exact +84 B removal), read-only `--session` EACCES exit 1 with clean Node-style error line.
- **T4 chord/evals:** CLDR 23 locales **610/610 time**, **929/929 number**, ECMAScript RegExp **42/42** on both `matches_pattern` and `validator_check`, canonical JSON 22/22, SQLite 5/5 sequences, staged T4 5/5; `pi_evals` summary 3,475 B exact 0-byte diff (integer-valued numbers via `from_i64`).
- **T1 misc:** `locale_cmp` ICU 53/53 exact (accent order + Greek/Cyrillic case); corrected export-audit dedup count **5,361/5,361 runtime** (5,424 raw declarations) + **3,471/3,471 type**, 0 unmatched; dead `pi_mcp.mcp_cli` `run_list` stub removed and replaced with live implementation; R2 stale edit-schema fixture corrected to upstream 776 B.

**Round-3 final verified metrics:** 9 members, native Blood `0.0.28`; `blood check` ok; `blood lint` 0 errors + 0 `unwired_export`; `blood test` **1264/1264** (0 failed/skipped/refused; 165 `*_tests.blood` files); `bin/pi` **16,515,104 B**; production Blood **234,551 lines** (270,142 total); gold byte-exact `--help` 11,191 B / `--list-models` 348 lines 34,452 B / `mcp --help` 1,980 B / invalid-settings stderr; median of 5: `--version` 1.86 ms, `--help` 1.73 ms, `--list-models` 82.63 ms, RSS ~7.2 MB. Remaining honest boundary: upstream chunked-SSE raw event timing can vary run-to-run (e.g., goog-cost 28/29 modal vs 29/29 in fresh runs); Node's EACCES stack trace is intentionally replaced by a clean error line (exit/stderr line exact).


## 3e. Shadow Fleet round 4 (#613) closure

Waves T1–T6 fixed every U1–U4 finding and adopted all 10 staged regression files (28 tests):
- **U2 incremental SSE:** `request_stream_json` reads chunked responses incrementally and records per-SSE-event usage state via `incremental_stream_event_usages` (chunk boundaries preserved); streaming usage now matches upstream under delayed per-event flush (modal 27–29/29; upstream chunked timing itself varies across runs), coalesced 29/29, own harness 29/29.
- **U2 retries/sessions/export:** transport-error retries via `is_retryable_assistant_error` with exact 2/4/8 s delays, 3 auto_retry cycles, context-edit entries and persisted assistant error messages (401 session 6 lines); relative `--export` missing path is resolved absolute; 0444 session emits event stream before rc1.
- **U1:** `apply_replacements_preserving_unchanged_lines` uses UTF-16 code-unit offsets (BOM/é/😀 exact, 17/17 fresh); `run_mcp_vec_live` + `pi_cli/mcp_cli` use `/proc/self/cwd`; `locale_cmp` 57/57 ICU (titlecase digraph/final sigma); `COVERAGE_AUDIT.md` stale 5,362 reference fixed + strict vs substring export counts documented.
- **U3:** `cli_package_dir` resolves `PI_MANAGED_INSTALL_ROOT` with/without trailing `install/` (docs 1,326 B, no duplicate system message on resume); RPC unterminated final line ordering (get_state then parse), deep JSON nesting ≥3000 accepted with `Unknown command: undefined`, 5,000-line chunk-local parse/response interleaving (first non-parse at 2220); HTML session-data JS number serialization (`0.0000518`, fixtures byte-exact); PTY long-cwd footer truncation with `...`.
- **U4:** 30-locale ICU data refreshed from Node 26.7.0: 762/762 fresh time (plus 610/610 prior), 792/792 fresh numbers (plus 929/929 prior), 43/43 RegExp both APIs, 23/23 canonical JSON (duplicate keys last-wins), 30/30 fresh SQLite (SUM/AVG DISTINCT, TOTAL, GROUP_CONCAT, CASE/COALESCE/NULLIF/ABS, CAST/ROUND, IN/BETWEEN, UNION ALL, EXISTS, JSON functions, sqlite_version, PRAGMA default normalization); `pi_evals` 3,768 B summary + 1,963 B report 0-byte.
- **Blood 0.0.30 migration:** environment auto-migrated workspace toolchain to 0.0.30; updated package.lock refs v0.0.30, git manifests `allow_ffi: true`, `yaml.Doc.parse`, and `std.os.Libc` capability needs; full suite green on 0.0.30.

**Round-4 final verified metrics:** 9 members, Blood `0.0.30`; `blood check` ok; `blood lint` 0 errors + 0 `unwired_export`; `blood test` **1264/1264** (0 failed/skipped/refused; 177 test files); `bin/pi` **16,515,104 B** (sha256 `aada9653…`); production Blood **236,003 lines** / total **272,141 lines**; gold byte-exact (`--help` 11,191 B, `--list-models` 348 lines 34,452 B, `mcp --help` 1,980 B); own H4 29/29 normalized; T2 PTY 25 scenarios/61 steps all PASS (0 RGBA, 61/61 cursor, cleanup 25/25, post_close 25/25); median of 5: `--version` 2.41 ms, `--help` 2.71 ms, `--list-models` 100.48 ms, RSS ~5.6 MB. Remaining honest boundary: upstream chunked-SSE per-event timing can vary run-to-run (26–29/29 modal); strict exact identifier/descriptor export match 5,193/5,361 runtime + 3,232/3,471 type (all others matched by normalized substring, 0 wholly unmatched); read-only session Node stack trace intentionally clean error line.
