# H4 deterministic differential e2e harness — measured report

Harness: `pi_cli/h4_harness/differential.mjs` (spawns `mock_provider.mjs` + `mock_mcp.mjs`,
drives installed upstream pi `1.12.0` bundle and `bin/pi` with identical
`PI_CODING_AGENT_DIR`/cwd/session dir, captures stdout/stderr bytes, HTTP requests,
session JSONL and RPC/MCP output, and emits exact + normalized diffs).

Repro:
```
node pi_cli/h4_harness/differential.mjs           # uses bin/pi (or SPURT_PI=/tmp/pi-h4/pi)
H4_REPORT=/tmp/h4-report.json blood test ...
```
Measured configuration: 29 scenarios across OpenAI Chat Completions, OpenAI Responses,
Anthropic Messages and Google Generative AI SSE (text, thinking deltas, tool-call rounds,
usage/cost, empty/length/mid-stream errors, HTTP 401/429/500 retry), session JSONL, RPC,
and MCP stdio connected/disconnected list.

## Exact results (final binary 9,647,400 B, sha-identical snapshot/tmp/production build)
- Byte-exact upstream: `--help` 11,191 B, `--version` 7 B, `mcp --help` 1,980 B,
  `--list-models` 31,086 B, `--list-models zzzznope` 30 B.
- Byte-exact startup models.json diagnostics for 6 variants: missing file, empty, `{bad`,
  `{}`, `{"providers":[]}`, valid `{"providers":{}}`; combined invalid settings + models.json
  warning ordering exact.
- MCP stdio connected mock (`mcp list --json` 393/393 B, `mcp list` 160/160 B) and disabled
  mock list exact.
- RPC `parse` + unknown-command response bytes exact (tests lock both lines).
- 29 harness scenarios: 2 exact (`mcp-list-json`, `mcp-list-text`), 4 exit-code equal, 4
  stderr exact, 4 request-log canonical equal. Provider scenarios all currently exit 1 on
  Spurt with `Error: Unknown provider "mockchat"` (0 requests vs upstream 1–2).
- Blood tests added: `pi_cli/h4_exact_e2e_tests.blood` 17 tests (startup models warnings,
  session header UUIDv7/ms, exact NDJSON text/thinking/toolcall message_update lines and
  full stream lines, four provider SSE round-trips, midstream error, RPC exact bytes +
  get_state defaults, MCP disabled list JSON/text, session JSONL golden load).
- `blood test pi_cli`: **96/96 pass**. Full workspace `blood test`: **582/591 pass**
  (9 failures in other workers' live modules: 8 `pi_sessions/durable_runtime_tests.blood`
  scheduler assertions, 1 `pi_tui/easter_egg_3d_runtime_tests.blood:747 shimmer` bounds trap).

## Fixed in pi_cli/*
- `model_features.blood` + `main.blood`: exact `models.json` parse/schema startup warnings
  (`Failed to parse models.json: …`, `Invalid models.json schema: …`, blank line + `File: …`)
  and settings-first ordering.
- `main.blood`: UUIDv7 session ids for ephemeral sessions and fallback, millisecond ISO
  session header timestamps, 8-hex entry ids + ms entry timestamps.
- `main.blood`: request `stream:true` (matches upstream wire request; real provider SSE
  responses now parse), default thinking `medium`, default model selection from available
  snapshot (`model_resolver.blood pick_default_model_json`), `type:"chat"` in RPC model.
- `mcp_cli.blood`: `mcp list --json` reports `"disabled"` for disabled servers (was
  `"disconnected"`).
- `pi_integration_tests.blood`: provider stub now returns SSE and expects upstream
  `thinking enabled + reasoning_effort high` for deepseek-flash default.

## Remaining exact deltas (cross-member evidence)
1. Custom `models.json` providers/models ignored at CLI runtime: `pi_cli/main.blood:661`
   resolves only `pi_providers.catalog.catalog_json()`; `pi_cli/commands.blood:1710`
   available_models_json filters catalog only; parser at `pi_cli/model_features.blood:297`
   is not wired. Upstream `model-config.ts`/`provider-composer.ts` adds custom providers and
   models. Result: all 24 provider/session/mcp-prompt scenarios fail pre-request.
2. Provider model metadata lookup is built-in only: `pi_providers/providers.blood:216`
   `model_info` + `parse_ctx:577` ignore request/model metadata (custom provider reasoning,
   cost, compat, maxTokens), so custom models cannot yield upstream request/cost parity.
3. Runtime NDJSON event shape: `pi_cli/main.blood` `event_line` wraps `{type,timestamp,data}`
   and emits no `turn_start`, `turn_end`, `agent_settled`, streaming `message_update`
   (thinking/text/toolcall start/delta/end), or retry events (`auto_retry_start`); upstream
   `--mode json` emits flat agent-session events (e.g. chat-text 15 lines/9,145 B upstream).
4. Session JSONL: runtime omits `model_change` and `thinking_level_change` entries;
   `pi_sessions/sessions.blood:242` `now_iso` emits nanoseconds (`…117766029Z`) and
   `session_create` names files with nanoseconds vs upstream millisecond
   (`…57-965Z`) — observed in `session-chat` captured session filenames.
5. RPC: `pi_mcp/rpc.blood:1142`/`normalize_state:150-155` forces `sessionFile:null` and
   `sessionName:null` keys (upstream JSON omits undefined); `get_commands` Spurt `[]`/92 B
   vs upstream builtin `llama`,`mcp` list/505 B; `get_available_models` Spurt 1,009,217 B
   (full 1,767 catalog from `pi_cli/main.blood build_rpc_state`) vs upstream 151,692 B
   credential-gated/ordered; `--mode json` provider errors exit 1 on Spurt vs upstream 0.

## H5 resolution (measured final binary /tmp/pi-h5/pi, 9,906,336 B)
- Harness: 29/29 scenarios normalized-equivalent (`stdoutNormalizedEqual=29`,
  `exitEqual=29`, `stderrExact=29`, `requestCanonicalEqual=29`,
  `sessionNormalizedEqual=29`); only deterministic MCP scenarios are raw-byte
  exact (2/29). Remaining raw stdout deltas are purely wall-clock timestamps,
  UUIDs, measured `durationMs`, and random 8-hex entry ids (all normalized in
  `normalizeText`; zero structural deltas).
- `rpc-state` 151,692/151,692 B normalized-exact (317 available models:
  313 vercel-ai-gateway + 4 custom, builtin models with `type:"chat"` appended,
  custom models preserving models.json field order without `type`).
- `rpc-errors` 945/945 B normalized-exact; `get_state` omits undefined
  `sessionFile`/`sessionName`; builtin `get_commands` without `--no-extensions`
  is byte-exact 505 B (`llama`,`mcp`), and `[]` under `--no-extensions`.
- Providers: all four SSE APIs produce upstream-identical request bodies and
  stream-event traces; custom `models.json` providers/models resolve with exact
  upstream api/baseUrl/reasoning/cost/compat/maxTokens/thinkingLevelMap.
- Sessions: exact ms filename/header timestamps + `model_change` /
  `thinking_level_change` / message entries; session JSONL normalized exact.
- Tests: `blood test pi_cli` 102/102 (6 new H5 exact-gold tests),
  `blood test pi_providers` 108/108, full workspace `blood test` 624/624 pass.
- Default-env byte-exact preserved: `--help` 11,191 B, `--version` 7 B,
  `mcp --help` 1,980 B, `--list-models` 34,452 B, `--list-models zzzznope` 30 B.
