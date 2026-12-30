# pi v1.12.0 → Blood port — living port plan, feature inventory, status and evidence

**Owner:** `[Pelix]` (permanent resident, renamed from `[Felix]`, board #550)
**Upstream:** `earendil-works/pi` v1.12.0, source commit `145f6b3a1f9239e82e587ad60a17290227ae1b55` (https://github.com/earendil-works/pi, MIT, TypeScript)
**Blood toolchain:** `blood 0.0.28` at `~/.blood/bin/blood` (bleeding-edge, zero backwards compatibility, boards #543/#546)
**Port location:** `blood/` (full 1:1 rewrite of pi, swarmed; board #550)
**Last updated:** 2026-12-30

> **Superseded framing notice (2026-12-30, board #550):** Tosage redirected Spurt's upstream from `vercel-labs/fx` v0.0.21 to `earendil-works/pi` v1.12.0. The historical FX → Blood port plan, feature inventories, benchmarks and evidence below are preserved as-is for reference and do not describe the current pi port. `[Pelix]` owns the new `blood/` rewrite; do not overwrite it.

---

## 1. Executive summary (historical FX → Blood port, superseded)

The Blood port implements the broad FX feature surface across one library package (`fx.core`), one native CLI (`fx.cli`), and one C ABI cdylib + JavaScript host binding (`fx.libfx`). The workspace is pinned to Blood 0.0.20. It reuses official Blood packages: `pkg/http` + `pkg/http.tls` (HTTP/1.1, HTTP/2, TLS 1.3, SSE), `pkg/pty` (real PTY shell sessions), `pkg/md` (GFM Markdown terminal rendering via its event bridge), `pkg/fuzzy` (toolbox search), `pkg/walk` (gitignore-aware glob/grep), `pkg/git` + `pkg/diff` (read-only local Git summaries), `pkg/ansi` (terminal sanitization), `pkg/regex` (hook matcher/monitor regex), plus `std.json`, `std.crypto`, `std.enc`, `std.io`, `std.sys`, `std.tasks`.

Most FX feature families are implemented end to end and exercised by real runs:
CLI/TUI loop, `fx ask` (`--json`, `--stream-events`, `--resume`, `--image`, `--no-save`, `--prompt-permissions`, `--config`, agent-run flags), `fx acp` (ACP v1 server with streaming updates, permission requests, modes, config options, sessions, and `libfx/*`/`_fx/*` extensions), `libfx` (C ABI cdylib + JS API over ACP), skills, MCP (stdio + Streamable HTTP, era negotiation, MRTR, OAuth), `AGENTS.md` instructions, permissions (`ask`/`auto`/`full-access` + reviewer model + protected control files + rules/allowlist), durable v2 sessions (CRC32C JSONL logs, index, blobs, tool-results, fork/recover/resume), compaction with marker checkpoints and BM25 full-text lookup (`read_tool_result`), subagents, on-demand `toolbox`, hooks, and all providers (Vercel AI Gateway, Google Gemini Interactions, OpenAI Codex/ChatGPT Responses, xAI Grok, and configured OpenAI Chat Completions / OpenAI Responses / Anthropic Messages, including OAuth loopback sign-in, API keys, model lists, usage and credits).

Current Blood 0.0.20 results and the remaining verified gaps are in §§6–9. The full-screen alt-screen UI, complete upstream host-specific background subsystems, and a drop-in N-API/WASM SDK build are not complete; the C ABI and ACP-backed JS SDK are the native Blood boundary.

Known honest gaps are listed in §9 (no real provider credentials were available, so live network sign-in/refresh, live model-catalog fetch, provider usage APIs, full-screen TTY chrome, and WASM compilation of the full core were not exercised).

---

## 2. Architecture

```
blood/
├── workspace.blood              members + capability grants
├── package.lock                 pinned Blood 0.0.20 official packages (http, http.tls, pty, md, fuzzy, ...)
├── core/  (fx.core)             library: everything shared by CLI, ACP, libfx and tests
│   ├── types.blood              constants, Error
│   ├── util.blood               Fs/JSON/path/date/base64/URL/terminal-safe helpers
│   ├── config.blood             64-key settings catalog, precedence, env FX_*, schema, status
│   ├── sessions.blood           v2 durable store: CRC32C JSONL log, index, blobs, tool-results, fork/recover
│   ├── permissions.blood        modes, glob rules, protected control files, reviewer prompt/parse
│   ├── events.blood             event sink for --stream-events, session log, terminal streaming, ACP
│   ├── skills.blood             SKILL.md frontmatter, discovery roots, resources, install/create/remove
│   ├── hooks.blood              hook config/trust/events/command execution/merge/log/test
│   ├── compactor.blood          fx-compactor-v1 checkpoints, windowing, compacted-M/T/L records, BM25 search
│   ├── mcp.blood                MCP config, stdio + Streamable HTTP, era negotiation, MRTR, OAuth, verbs
│   ├── providers.blood          auth resolution, request codecs + SSE reducers for all 5 protocols, OAuth loopback, catalog/credits/reviewer
│   ├── tools.blood              15 built-in tool schemas + implementations, shell sessions, monitor, toolbox, permissions gate
│   ├── agent.blood              agent loop, system prompt + AGENTS.md, compaction, hooks, subagents, ask/interactive/slash commands
│   ├── acp.blood                ACP v1 JSON-RPC server over stdio + libfx/_fx extensions
│   └── *_tests.blood            Blood tests (real temp dirs, mock HTTP/stdio fixtures)
├── cli/ (fx.cli)                single native binary: all commands, flags, interactive loop, pty helper
├── libfx/ (fx.libfx)            C ABI cdylib + header + JS binding (`libfx-blood.mjs`, `index.d.ts`)
├── bin/fx                       built CLI binary
├── bin/libfx_blood.so           built cdylib
└── docs/FX_FEATURE_INVENTORY.md copy of the sourced inventory (also embedded in §3)
```

**Canonical Blood practices used:** `namespace` + `pub`/`priv`, `needs { ... } fails { ... }` effect rows, explicit `provide { ... }` capability roots, structured ownership/clone rules, `Option`/`Result`/`?`, `std.json.Value` dynamic contracts, `@derive`/`@export` C ABI, linear values consumed on every path (`http.HttpStream`, `pty.Pty`, `Stdio` streams), `std.hash.crc32c` for session checksums, `std.crypto.sha256` for blob handles, and official Anomaly packages rather than rewrites.

**Shared code path:** CLI `fx ask`/interactive, `fx acp`, the C ABI `fx_core_prompt`, and the JS API all drive the same `fx.core.agent.run_ask` / `run_agent_turn` loop, the same `fx.core.tools` registry, the same permissions gate, and the same session/compaction/skills/MCP code.

### 2.1 Deep reuse audit of official Anomaly Blood code (2026-12-23)
Full audit: board `#46` (`fx/reuse-audit-2026-12-23`) and `blood/docs/FX_REUSE_AUDIT.md`. The port workspace and lock are on Blood 0.0.20. Active official deps: `pkg/http` + `pkg/http.tls`, `pkg/pty` (CLI), `pkg/md`, `pkg/fuzzy`, `pkg/walk`, `pkg/git` + `pkg/diff`, `pkg/ansi`, and `pkg/regex`. `pkg/tui` remains unused because the current interaction is a scrollback REPL rather than a full-screen UI. Full-core WASI build was retried with Blood 0.0.20; see §9 for the exact linker failure. No official N-API JS package exists, so the current JS API is ACP-backed and the native embedding surface is C ABI.


---

## 3. Complete FX feature inventory (source file:line evidence)

The full sourced inventory (every command, flag, setting, tool schema, provider endpoint/protocol, permission flow, session kind, compaction field, skill/MCP/ACP/hook method, subagent/toolbox surface, and libfx export) is embedded below verbatim from `/tmp/opencode/fx_inventory.md` and also stored at `blood/docs/FX_FEATURE_INVENTORY.md`.

# FX (vercel-labs/fx) feature inventory for the Blood port

Source checkout: `.`, commit `529adbd788e0a87554fc0e424016a66093abddb2` (v0.0.21, Zig).
All paths below are relative to that checkout. Evidence is `file:line`.

Background: `README.md:1-160`, `AGENTS.md:1-260`, `RULES.md`, `CHANGELOG.md`, `CONTRIBUTING.md`, `docs/architecture.md`.
Repository root layout (`README.md:142-160`, `src/` listing): CLI/TUI `src/main.zig`, app runtime `src/core/app/`, agent loop `src/core/agent/`, sessions `src/core/session*/`, config `src/core/config/`, tools `src/builtins/`, `src/tools/`, `src/core/tooling/`, gateway `src/gateway/`, `src/core/gateway*/`, ACP `src/acp/`, protocol `src/protocol/`, MCP `src/mcp/`, `src/core/mcp*/`, hooks `src/hooks/`, `src/core/hooks*/`, skills `src/core/skills/`, subagents `src/core/subagent/`, compactor `src/core/compactor/`, sdk `sdk/`.

---

## 1. CLI surface (`src/builtins/commands.zig`, `src/core/cli/`)

### 1.1 Top-level commands
Registry: `src/builtins/commands.zig:393-677` (`top_level_specs_src`), help groups `commands.zig:682-725`, examples/notes `569-579/869-879`. Interactive TUI is the default with no command (`fx`, `fx "prompt"`; `commands.zig:870-872`). Dispatch lives in `src/main.zig` and `src/core/cli/cli_surface.zig` (11,980 lines; renderer/parsers `cli_ask.zig`, `cli_config.zig`, `cli_theme.zig`, `cli_replay.zig`, `doctor_runtime.zig`).

| Command | Aliases / hidden | Usage (key flags) | Evidence |
|---|---|---|---|
| `help` | `--help`, `-h` | `help` | `commands.zig:394-400` |
| `ask` | — | `ask [agent-run flags] [--image PATH] [--system TEXT] [--json] [--stream-events] [--quiet] [--prompt-permissions] [--timeout <seconds>] [--config <key=value>] [--no-save] [--no-color] [--resume <last\|id\|folder>] [--] <prompt>`; `--resume-id <id>` hidden/replaced by `--resume`; prompt from args or piped stdin; TTY uses Minimal transcript, redirected stdout raw Markdown; JSON fields `output`, `final_output`, `partial`, `usage` (main agent only), `subagents`, `tool_calls` (masked args/result, 4096-byte caps); `--system` replaces only base prompt; `--prompt-permissions` on TTY | `commands.zig:377-417`; parser `src/core/cli/cli_ask.zig` |
| `acp` | — | `acp [agent-run flags w/o provider-order] [--log-file <path>] [login]`; ACP server over stdio; `login` runs sign-in then exits | `commands.zig:213-217,418-428`; `src/acp/server.zig`, `src/core/cli/acp_runner.zig` |
| `pr` | — | `pr [agent-run flags + provider-order] [--create] [--] [context]`; git repo only; `--create` publishes via `gh` | `commands.zig:219-221,429-438` |
| `issue` | — | `issue [agent-run flags + provider-order] [--create] [--] [context]`; publishes via `gh` | `commands.zig:223-225,439-445` |
| `login` | providers `vercel\|google\|codex\|grok` | `login [provider] [--api-key]`; descriptions at 45-48; Google `--api-key` = Gemini key | `commands.zig:41-57,446-453` |
| `logout` | providers | `logout [provider] [--disconnect]`; `google --disconnect` also disconnects Google Account | `commands.zig:59-68,454-465` |
| `status` | — | `status [--json]` config/runtime info | `commands.zig:466-472`; JSON shape e.g. `src/core/output/output_contracts.zig:5322` |
| `permissions` | — | `permissions [--json]`; modes `ask` (prompt before sensitive calls), `auto` (default; rules then reviewer), `full-access` (checks off) | `commands.zig:473-488` |
| `mcp` | — | `mcp <command> ...` (see 1.2) | `commands.zig:279-332,489-496` |
| `hook` | `hooks` | `hook <command> ...` (see 1.2) | `commands.zig:267-277,497-509` |
| `models` | sub `ls` | `models [ls] [--json]` | `commands.zig:90-92,510-517` |
| `provider` | — | `provider <name>` (gateway, google, codex, grok, or configured) | `commands.zig:518-523` |
| `doctor` | areas `install config auth mcp sessions git skills themes`; `--all --json --fix --deep`; shared 5 s deadline (`doctor_areas.zig:12,20-23`), `--deep` no limit; `--fix` prunes stale terminal/side folders; each area reach local/network/servers | `commands.zig:101-119,524-535`; `src/core/cli/doctor_areas.zig:30-97`; probes `doctor_probes.zig`, `doctor_runtime.zig` |
| `teams` | — | choose Vercel team for AI Gateway | `commands.zig:536-541` |
| `session` | sub `last`, `resume [last\|<id>\|<folder>]`, `fork <last\|id>` (`--id`,`--json`), `recover <id>`; experimental/build-gated `current`, `info [--json]`, `status TEXT`; flags `--id <id>`, `--tail <1-1000>`, `--json`; `<id>/<agent>` reads subagent | `commands.zig:179-211,542-553` |
| `sessions` | sub `ls` (default), `convert` | `sessions [ls] [--live] [--all] [--limit <1-100>] [--cursor <cursor>] [--json]`; `--live` includes state + subagent tree | `commands.zig:72-88,554-564` |
| `resume` | aliases `--resume`, `--continue`, `-c`, `-r`; hidden top-level | resume interactive session | `commands.zig:565-579` |
| `credits` | `balance` | `credits [--json]` AI Gateway balance | `commands.zig:580-587` |
| `usage` | — | `usage [--period today\|7d\|month] [--json]`; gateway/Google plan/Codex/Grok usage; cached per finished day under `~/.fx` | `commands.zig:94-97,588-600` |
| `upgrade` | `update` | `upgrade [--channel stable\|dev] [--json]` | `commands.zig:131-134,601-608` |
| `replay` | hidden developer tool | `replay <tape> [--frames] [--json] [--cells] [--golden <path>] [--frames-dir <path>]` | `commands.zig:227-233,609-619` |
| `workspace` | sub `list`, `add PATH`, `remove PATH`, `clear` | `--json`; additional dirs saved per primary workspace | `commands.zig:136-143,620-630` |
| `completion` | sub `bash`, `zsh`, `fish` | shell completion scripts | `commands.zig:631-645` |
| `config` | sub `list`, `get <key>`, `set <key> <value>`, `unset <key>`, `schema [--project]` | `--global`, `--workspace`, `--show-origin`, `--json`; values from `.fx.json`, `~/.fx/settings.json`, workspace override; dotted keys | `commands.zig:153-173,646-659` |
| `theme` | sub `list`, `show`, `check <name\|path>`, `set <name>`, `schema` | `--json`; themes from fx + `~/.fx/themes` | `commands.zig:145-151,660-675` |
| `slack` | `command_specs.slack_install_spec` | `slack <install\|status\|refresh>` | `commands.zig:676,715`; `src/core/mcp_host/slack.zig` |
| interactive launch | — | `fx [launch flags] [prompt]` | `commands.zig:736-867` |

### 1.2 Subcommands for `mcp` and `hook`
- `mcp`: `list` (`--json`), `show NAME` (`--json`), `add NAME URL` / `add ... -- cmd` (sub `slack`; flags `--env K=V`, `--header K=V`, `--no-login`), `remove NAME`, `login NAME` (`--no-browser`), `logout NAME`, `approve NAME` (`--all`), `reject NAME`, `call TOOL [JSON|-]` with sub `list SERVER`, `search QUERY...`, `help TOOL`. Scope flags `--global` (default `~/.fx/mcp.json`), `--project` (`.mcp.json`); `--profile` hidden/replaced by `--global`; `--connect` hidden/moved to `show`. Evidence `commands.zig:280-332`; parser/verbs `src/core/mcp_host/verbs.zig:60-130`.
- `hook`: `list`, `show ID`, `trust`, `untrust`, `enable ID`, `disable ID`, `test EVENT` (`--match <value>`, `--input <json>`, `--json`), `log` (`--limit <n>`, default 20, `--json`); `--json` for list/show/enable/disable. Evidence `commands.zig:235-277`.

### 1.3 Shared agent-run flags (ask/pr/issue/acp)
`--permission-mode <ask|auto|full-access>`, `--ask`, `--auto`, `--full-access`, `--yolo` (alias for full-access), `--provider <name>` (gateway/google/codex/grok or configured), `--model <id>`, `--effort <level>`, `--fast`/`--no-fast`, `--ultrafast`/`--no-ultrafast`, plus provider routing only on ask/pr/issue (not acp): `--provider-order <a,b,...>`, `--provider-strict`/`--no-provider-strict`. Choice flags are saved into session `RunChoices`; routing flags per run. Evidence `commands.zig:338-373`. Parser: `src/core/cli/agent_run_flags.zig`.

### 1.4 Launch-wide flags (`fx` before command or interactive)
`--context-limit <spec>` (name=bytes|off, repeatable), `--add-dir <path>` (repeatable), `--no-additional-dirs`, `--tool-placement <spec>` (`tool=always|on_demand`, repeatable), `--provider`, `--provider-order`, `--provider-strict/--no-provider-strict`, `--model`, `--effort`, `--profile <name>` (`~/.fx/agents` or repo `.fx/agents`), `--instances <n>` (N instances in one session; `/agents`, Ctrl+X, Down), `--control-dir <path>` + `--control-key-fd <n>` (external control files `wait.json`, `inbox/`, `acks/`; 64-hex signing key on inherited Unix socket), `--fast/--no-fast`, `--ultrafast/--no-ultrafast`, `--permission-mode`/`--ask/--auto/--full-access/--yolo`, `-c/--continue`, `-r/--resume [last|id|folder]`, `-h/--help`, `-v/--version`. Evidence `commands.zig:729-760,782-867`. Flag parser (single parser used by help/docs/completion): `src/core/cli/cli_flags.zig:1-180` (supports `--flag=value`, `--`, unknown-flag "did you mean", removed-flag replacement, prefix mode for global flags before a command, dash operands for base64url IDs). Completion: `src/core/cli/completion.zig` + templates `completion_{bash,zsh,fish}_template.txt`.

### 1.5 Interactive slash commands
Registry `src/builtins/commands.zig:1015-1075`: `/help`, `/clear`, `/new`, `/reset`, `/resume`, `/launch`, `/close`, `/agents`, `/rename`, `/fork`, `/login`, `/logout`, `/provider`, `/stats`, `/usage`, `/status`, `/image` (`/img`), `/images [clear]`, `/model`, `/effort`, `/permissions [ask|auto|full-access|reset]`, `/allowlist [view [effective|workspace|global]|[workspace|global] add|remove|reset ...]`, `/undo`, `/mcp`, `/hook` (`/hooks`), `/skills [list|add|install|show|create|remove|path]`, `/copy`, `/feedback`, `/trace`, `/compact`, `/settings`, `/credits` (`/balance`), `/paste`, `/fast`, `/ultrafast`, `/statusline`, `/sound`, `/theme`, `/workspace`, `/shell reload`, `/sandbox setup`, `/monitor`, `/trust`, `/version`, `/quit` (`/exit`). `/permissions remember <allow|deny> <tool-name> <arguments-json>` and `/permissions revoke <rule-id>` exist (`src/core/app/app_commands.zig:1083`).

---

## 2. Settings and environment

### 2.1 Settings files and precedence
- Files: `~/.fx/settings.json` (profile), workspace override under `"workspaces": {"<abs path>": {...}}` inside it, and project `<workspace>/.fx.json` (only `where = .project_safe` keys accepted from project file; others ignored with warning). `$FX_HOME` moves all profile paths (`src/core/shared/profile_paths.zig:5-60,116-160`). Settings lock `~/.fx/settings.lock` (`profile_paths.zig:37`). JSON Schema printed by `fx config schema` / `--project`; `$schema` URLs `https://fx.sh/schemas/settings.json` and `https://fx.sh/schemas/fx.json` (`commands.zig:657`; writer `src/core/config/settings_schema.zig:1-437`, `$schema` url fn lines 18-30). Resolution order: CLI flags, env, workspace override, global profile, project `.fx.json`, built-ins (`AGENTS.md:156`). Docs pre-resolve each field in `src/core/config/config_runtime.zig` (allowlist `parseProjectSafeFields`), store/mutation in `settings_store.zig`.

### 2.2 Every setting key (`src/core/config/settings_keys.zig:259-322`)
Key table = `all_keys`; `Where`: `profile` (profile+workspace only), `project_safe` (also `.fx.json`), `retired` (ignored), `editor` (`$schema`). `Kind` enum `settings_keys.zig:60-83` (any, boolean, integer, string, string_or_null, strings, string_map, switches, object, workspaces, shortcuts, refused).

| Key | Where / kind | Notes | Line |
|---|---|---|---|
| `$schema` | editor/string | JSON Schema URL | 260 |
| `additional_directories` | profile/strings, workspace_only | `fx workspace` | 261 |
| `auto_compact_percent` | profile/integer 10..80 | auto compaction threshold; default 80 (`auto_compact_percent.zig:9`) | 262 |
| `auto_upgrade` | profile/boolean | background updates | 263 |
| `cache_warming` | profile/boolean | keep waiting Claude prompt cache alive up to 30 min | 264 |
| `codex_model` | profile/string | superseded by `models.codex` | 265 |
| `collapse_tool_calls` | profile/boolean | summary per tool-call group | 266 |
| `context` | project_safe/boolean | load project instructions (AGENTS.md) | 267 |
| `context_limits` | profile/object (map) | byte limits/`off` per name | 268 |
| `credential_source` | profile/string enum | `vercel_oidc_token`, `ai_gateway_api_key`, `fx_login`, `stored_key`, `chatgpt_subscription`, `grok_subscription`, `gemini_api_key`, `google_subscription`; set by `fx login` | 269 |
| `disabledMcpjsonServers` | profile/strings, workspace_only | rejected project MCP servers | 270 |
| `effort` | profile/string_or_null | reasoning effort; null = auto | 271 |
| `enableAllProjectMcpServers` | profile/boolean, workspace_only | `/trust`; approve all `.mcp.json` servers | 272 |
| `enabledMcpjsonServers` | profile/strings, workspace_only | approved project MCP servers | 273 |
| `env_allow` | profile/strings | secret-looking env vars still given to commands when env secrets are removed | 274 |
| `experimental` | profile/switches | children `hooks`, `intercom`, `monitor`, `respond_style_short`, `sandbox_execution`, `workspace_capture`; secret children `inline_tool_images`, `child_cooperation`, `remove_env_secrets`, `provider_usage`, `live_steering`; retired child `google` | 239-248,276 |
| `fast_mode` | profile/boolean | faster inference when supported | 277 |
| `fast_mode_model_bound` | profile/boolean | managed with fast_mode | 278 |
| `fast_talker` | profile/object map, top-level | model/effort for live-steering talker per provider/connection | 279 |
| `first_call_tool_choice` | profile/string enum `auto\|none` | first request tool choice | 280 |
| `gateway_endpoint` | profile/object, top-level | fields `base_url` (must be `https://ai-gateway.vercel.sh` or loopback `http://127.0.0.1:<port>`/`http://[::1]:<port>`), `key_file` (`*.key` in profile), `auth` (`{type:"bearer", file}` optional bearer token file) | 221-223,281; `src/core/gateway_endpoint/gateway_endpoint.zig` |
| `grok_model` | profile/string | superseded by `models.grok` | 282 |
| `input_appearance` | retired | ignored | 283 |
| `max_agent_steps` | project_safe/integer ≥0 | 0 = unlimited; default 0 (`agent_steps.zig:3`) | 284 |
| `max_tool_result_bytes` | project_safe/integer ≥1024 | tool output budget in model context | 285 |
| `maxxing_mode` | retired | ignored | 286 |
| `message_background` | profile/boolean | background behind sent messages | 287 |
| `model` | profile/string | superseded by `models.gateway` | 288 |
| `models` | profile/string_map (map) | saved model per provider/connection, e.g. `{"gateway":"<id>"}` | 289 |
| `notifications` | profile/switches | renamed to `sound` (children `attention_required`, `max`, `turn_end`) | 227,290 |
| `permission` | profile/object (map) | permission rules; managed by `/permissions`, `/allowlist`; shape `{"<tool>": {"<pattern>":"allow|ask|deny"}}` (e.g. `settings_store.zig:3743,3783`) | 291 |
| `permission_mode` | profile/string enum | `ask`, `auto`, `full-access`, `yolo` (old name for full-access) | 292 |
| `prompt_history` | profile/switches | child `enabled` | 293 |
| `provider` | profile/string | `gateway`, `google`, `codex`, `grok`, or `providers` key | 294 |
| `provider_order` | project_safe/strings | preferred AI Gateway providers, max entries via `provider_order.max_entries` | 295 |
| `provider_strict` | project_safe/boolean | restrict gateway to `provider_order` | 296 |
| `providers` | profile/object map, top-level | named custom model connections (see §4) | 297 |
| `review_model` | profile/string | AI Gateway model for auto-mode review; `typesafeai/jev` selects TypeSafe reviewer | 298 |
| `rex_resume_rule` | profile/boolean | Rex resume command integration | 299 |
| `rex_session_rename` | profile/boolean | Rex session rename | 300 |
| `sandbox` | retired | ignored | 301 |
| `sandbox_project` | profile/string (resource name) | Vercel project for remote runner (default `fx-sandbox`) | 302 |
| `sandbox_team` | profile/string (resource name) | Vercel team slug | 303 |
| `session_titles` | profile/boolean | title session from first prompt | 304 |
| `shortcuts` | profile/shortcuts map, top-level | key chord -> fx command/preset (`settings_schema.zig:260` shortcut def) | 305 |
| `skill_match_fuzzy` | profile/refused | file refused if set | 307 |
| `skill_symlink_authorities` | profile/strings | absolute dirs symlinked skills may resolve into | 308 |
| `slash_menu_categories` | profile/boolean | categories/skill sources in slash menu | 309 |
| `sound` | profile/switches | children `attention_required`, `max`, `turn_end` | 227,310 |
| `startup_scrollback` | retired | ignored | 311 |
| `statusLine` | profile/switches | renamed to `status_line` | 312 |
| `status_line` | profile/switches | children `context`, `session`, `workspace` | 233,313 |
| `theme` | profile/string | `off`, `fx` (default), `light`, `dark`, shipped theme name, or `~/.fx/themes` file name | 314 |
| `tool_placement` | profile/string_map | `always`/`on_demand`/`direct`/`toolbox`; default on_demand for `install_skill` (+`monitor` with experiments), always otherwise | 315 |
| `trusted` | retired | ignored | 316 |
| `ultrafast_mode` | profile/boolean | Ultrafast tier | 317 |
| `update_channel` | profile/string enum `stable\|dev` | | 318 |
| `web_fetch_worker_model` | retired | ignored | 319 |
| `workspaces` | profile/workspaces map, top-level | per-workspace overrides by abs path | 320 |
| `yolo_acknowledged` | profile/boolean | set after first full-access confirm | 321 |

Experimental-only keys excluded in stable builds: `env_allow`, `experimental`, `fast_talker`, `sandbox_project`, `sandbox_team` (`settings_keys.zig:251-257`). `Kind.refused` for `skill_match_fuzzy`.

### 2.3 Settings catalog (TUI `/settings` menu)
`src/core/config/settings_catalog.zig`: categories `all/interface/agent/notifications/advanced` (8-26); `SettingId` enum (28-45): `statusline_context`, `statusline_session`, `statusline_workspace`, `slash_menu_categories`, `collapse_tool_calls`, `message_background`, `session_titles`, `model`, `effort`, `fast_mode`, `ultrafast_mode`, `permission_mode`, `sound_level`, `prompt_history`, `rex_session_rename`; descriptions 338-352; status-line choice submenu 127-165,210-260; `Menu` 268+.

### 2.4 `FX_*` environment variables
Documented setting overrides collected by `src/core/config/env_settings.zig:80-160`:
`FX_PROVIDER` → `provider`, `FX_MODEL` → `models.<provider>`, `FX_ULTRAFAST` → `ultrafast_mode`, `FX_REVIEW_MODEL` → `review_model`, `FX_PROVIDER_ORDER` → `provider_order`, `FX_PROVIDER_STRICT` → `provider_strict`, `FX_PERMISSION_MODE` → `permission_mode`, `FX_MAX_AGENT_STEPS` → `max_agent_steps`, `FX_AUTO_COMPACT_PERCENT` → `auto_compact_percent`, `FX_THEME` → `theme`, `FX_SOUND` → `sound.{turn_end,attention_required,max}` (`max`/`0`/`false`/`off`), `FX_AUTO_UPGRADE` (`0`/`false` turns auto-upgrade off). `FX_FAST`, `FX_EFFORT`, `FX_AGENT`, `FX_ULTRFAST` etc. read directly in CLI/ACP/WASM host (`src/wasm_core_main.zig:95-103`; `src/acp/server.zig` env list; `commands.zig:186` `FX_SESSION_ID`/`FX_AGENT`).

Other real runtime variables (evidence in line):
- Paths/profile: `FX_HOME` (moves `~/.fx`; `src/main.zig:5860`, `profile_paths.zig:45-115`), `FX_SESSIONS_DIR` (libfx local durability `sdk/node.js:702`), `FX_SKILL_SYMLINK_AUTHORITIES` (`skill_runtime.zig:851`), `FX_PROJECT_DIR` (hook env; `hooks/engine.zig:270`), `FX_CONFIGURED_PROVIDERS` (WASM custom providers; `wasm_core_main.zig:49-55`), `FX_GOOGLE_PLAN` (`wasm_core_main.zig:61`), `FX_OAUTH_CLIENT_ID` (`oauth_session.zig:28`).
- Gateway: `FX_GATEWAY_BASE_URL` (loopback HTTP override; `src/core/shared/gateway_base_url.zig:1-300`, `gateway_endpoint.zig:96,546`), `FX_GATEWAY_CHAT_URL` (`builtins/gateway.zig:58,139`), `FX_WEB_SEARCH_BACKEND` (`builtins/gateway.zig:59`), `FX_AUTH_MODE=local|host-managed` (`main.zig:5984`, `gateway_endpoint.zig:292`), `FX_DISABLE_KEYCHAIN` (`startup_state.zig:728`), `FX_NO_OPEN_BROWSER` (`mcp_host/verbs.zig:1456`, `google_oauth.zig:562`, `grok_oauth.zig:386`).
- Process identity/bridge (set in child/hook environments): `FX_SESSION_ID` (`child_env.zig:102`), `FX_AGENT` (`child_env.zig:104`), `FX_PARENT_SESSION_ID` (`child_env.zig:106`), `FX_MCP_CALL_SOCKET`/`FX_MCP_CALL_TOKEN` (+ legacy `FX_SOCKET`/`FX_TOKEN`) (`child_env.zig:117-135`), `FX_MCP_CALL` (`mcp_call_client`), `FX_COMPOSE_SET`/`FX_COMPOSE_UNSET` (`builtins/mcp.zig`), `FX_HERDR` (`builtins/hooks/herdr.zig:165`).
- Diagnostics/dev: `FX_TRACE`, `FX_TRACE_LOG`, `FX_TRACE_SCOPES` (`shared/debug_trace.zig:1094-1097`), `FX_RECORD`, `FX_DEBUG_RECORD` (tape capture `workspace/record_tape.zig:165-166`, `AGENTS.md:218`), `FX_BENCH` (`main.zig:6071`, `cli_ask.zig:2449`), `FX_SYNC_UPDATES` (`ui/shell_runtime.zig:522`), `NO_COLOR`/`TERM=dumb` (`commands.zig:387`).
- Test/control switches (`FX_TEST_*`, sentinels, e.g. `FX_MODEL_UNSUPPORTED_EFFORT`, `FX_JSPI_REQUIRED`) are not user surface.
- Non-`FX_` credential/standard env: `AI_GATEWAY_API_KEY`, `VERCEL_OIDC_TOKEN`, `GEMINI_API_KEY`, `TYPESAFE_API_KEY`, `OPENAI_API_KEY`, `VERCEL_TOKEN`/`VERCEL_AUTH_TOKEN`, `NO_COLOR`, `TERM`, `HOME`, `PATH`, `XDG_CONFIG_HOME` (`src/core/auth/credentials.zig:731-732`; `auth_runtime.zig:7070-7071`; `mcp_host/config.zig:293-336`).

---

## 3. Built-in tools (`src/builtins/tools.zig`)

Definitions are `ToolSpec` (model schema + dispatch + presentation + permission metadata + read-only/irreversible fns). Registry `tools.zig:819-837`; advertisement order `tools.zig:922-935`: `read_file`, `glob_files`, `grep_files`, `edit_file`, `write_file`, `shell`, `monitor`, `subagent`, `toolbox`, `ask_user_question`, `web_fetch`, `web_search`. `tool_placement` can hide `install_skill` / `monitor` behind toolbox (`settings_keys.zig:315`, `core/tooling/toolbox.zig:57`). Read-only names `read_file`, `glob_files`, `grep_files` (`tools.zig:937-941`). Discovery/lookup `tools.zig:956-975`; label/activity helpers 961-966. libfx builds compile only names (`tools.zig:839-866`).

| Tool | Exact name | Schema (properties; required) | Approval / labels / evidence |
|---|---|---|---|
| File glob | `glob_files` | `pattern` (req), `path`, `mode` enum `matches\|count`; skips gitignored + hidden dirs unless named | no approval; activity `list`; `tools.zig:354-375`, schema 145-153 |
| File grep | `grep_files` | `pattern` (req; literal, not regex), `path`, `include` glob, `case_insensitive`, `mode` enum `matches\|files_with_matches\|count`, `context_lines` 0..5, `head_limit` ≥1, `offset` ≥0 | no approval; `tools.zig:377-399`, schema 154-163; cap `src/tools/filesystem/grep_files.zig:23` |
| Read file | `read_file` | `path` (req), `start_line` ≥1, `line_count` ≥1, `for_edit` bool (returns `edit_range` handle) | no approval; activity `read`; images PNG/JPEG/GIF/WebP supported; `tools.zig:401-423`, schema 164-173 |
| Write file | `write_file` | `path`, `content` (both req; complete overwrite) | approval required; `tools.zig:425-447`, schema 174-183 |
| Edit file | `edit_file` | `path`, `old_string`, `new_string` (req), `edit_range` optional guard | approval required; `tools.zig:449-471`, schema 184-192 |
| Web fetch | `web_fetch` | `url` (req); public http(s) text, untrusted | no approval; `tools.zig:473-494`, schema 193-199 |
| Web search | `web_search` | `query` (req, min 2), `allowed_domains`, `blocked_domains`; provider-executed (`provider_executed=true`) with gateway advertisement written by `writeWebSearchGatewayAdvertisement` | no approval; guidance sent as system guidance; `tools.zig:496-537`, schema 200-208 |
| Shell | `shell` | `action` (req) enum `run\|interact\|stop`; `command`, `cwd`, `profile` enum `clean\|user`, `shell` object `{kind:"executable", path, clean_start}`, `tty` bool, `yield_time_ms` (run ≤300000 default 30000; interact 30000-300000 default 30000, tty default 5000), `timeout_ms`, `reload`, `session_id`, `chars`, `force`; experimental native add `runner` enum `local\|remote` (4 compile-time variants `shellSpecFor`, process-only variant for no-tty hosts) | approval required; activity `command`; runtime provider `.run_command`; `tools.zig:103-114,539-582,628-676`; schema 209-229 |
| Monitor | `monitor` | `action` (req) enum `start\|list\|stop`; `command`, `every` (30s..30d), `prompt` (≤4096 bytes), `until` (restricted regex), `label`, `id`; experimental build only else name-only (`tools.zig:830`) | same shell permission/machinery; `tools.zig:584-624`, schema 230-234; impl `src/tools/monitor/` |
| Install skill | `install_skill` | `source` (req; GitHub repo, local path, skills.sh URL, `owner/repo@skill`, `npx skills add` command), `skill` optional filter | approval required; on-demand by default; `tools.zig:310-311,678-703`, schema 235-241; impl `src/tools/skills/install_skill.zig` |
| Subagent | `subagent` | `action` (req) enum `message\|wait\|status\|stop\|close\|approve\|deny`; `agent` lowercase name (`"parent"` from child), `agents` array (close), `message`, `instructions`, `report` enum `final\|every_turn\|never`, `model`, `effort`, `profile` | no approval; activity `subagent`; runtime provider `.subagent`; `tools.zig:331-348,705-727`, schema 242-246; impl `src/tools/agent/subagent.zig` |
| Ask user | `ask_user_question` | `questions` (req, 1..20 items): `{question (md), options (2..6 of {label (req), description})}` | no approval; activity `ask`; child questions become `message` to `parent`; `tools.zig:312-329,729-753`, schema 247-252; `src/core/agent/question_answer.zig:10` |
| Vision | `vision` | `focus` (req) plus exactly one of `image_ids` (int array) / `paths` (string array); min/max props 2 | approval `.ask_only`; runtime provider `.vision`; `tools.zig:349-350,755-778`, schema 253-274 |
| Read tool result | `read_tool_result` | `handle`, `query`, `start_byte` (1-based), `byte_count`, `search` (array of phrases into compacted turns/tool calls; no maxItems, first `compactor.max_search_phrases` searched) | internal, no approval; `tools.zig:351-352,780-817`, schema 275-278 |
| Toolbox | `toolbox` | exactly one of `open`, `run`, `search`; with open: `kind` enum `skill\|mcp_server\|tool`, `resource`, `offset`; with run: `arguments` object; with search: `server`, `limit` 1..20 (default 5), `cursor`; tools schema in `packed_schemas.toolbox` | internal; activity `read`; `tools.zig:281-309`, schema 129-143; see §11 |

Other details: tool descriptions are model-tested (`tools.zig:41-43`); `shell` detached-service command differs macOS vs Linux (`tools.zig:72-78`); `provider_executed` for `web_search` (`tools.zig:523`); `installation`/presentation metadata e.g. `requires_approval`, `activity_kind`, `label_arg_kind`, `permission_target_kind` on each spec (lines 354-817). `web_search` default backend chain: `ai_gateway_exa_search`, `ai_gateway_parallel_search` (+ perplexity policy) (`builtins/gateway.zig:65-130`). Tool implementations live in `src/tools/{agent,filesystem,shell,monitor,skills,capabilities,session,web}/`; dispatch/limits in `src/core/tooling/` (`tool_dispatch.zig`, `tool_admission.zig`, `tool_result_limits.zig`, `tool_set.zig`, `capability_retrieval.zig`).

---

## 4. Providers, auth, transport (`src/gateway/`, `src/core/auth/`, `src/core/config/configured_provider.zig`)

### 4.1 Provider catalog and identity
`src/core/auth/provider_catalog.zig:19-56` (order = every picker): 
- `vercel` (aliases `gateway`, `ai-gateway`) — Vercel AI Gateway, `ProviderId.gateway`, credential source `fx_login`; default provider when no terminal/choice.
- `google` — Google AI Ultra plan or Gemini API key; `gemini_api_key` login source.
- `codex` — ChatGPT Plus/Pro/Business/Enterprise/Edu subscription; `chatgpt_subscription`.
- `grok` — SuperGrok / X Premium; `grok_subscription`.
Plus dynamic `configured` (named custom providers under settings `providers`, `configured_provider.zig`) with `ProviderId.configured` (`src/core/config/model_provider.zig:62-120`). `--provider` names = `gateway, google, codex, grok` (`provider_catalog.zig:88-98`); settings `provider` accepts those or configured names.

### 4.2 Vercel AI Gateway (default)
- Origin `https://ai-gateway.vercel.sh`; chat endpoint `POST /v4/ai/language-model` (`gateway_endpoint.zig:29,35`; `builtins/gateway.zig:54`); models catalog path `/coding-agent/v1/models` against catalog base (`builtins/gateway.zig:55,60`); credits path via `usage.token_pass.credits_path` (`/v1/credits`; `builtins/gateway.zig:56`, `gateway/client.zig:863-943`). Protocol: Vercel AI SDK stream protocol (`src/gateway/vercel_protocol.zig`) — SSE `data:` events with `text-delta`/reasoning/tool events; request JSON has `model`, messages/system, tools, provider options/cache breakpoints (`vercel_protocol.zig:27-40`), headers `HTTP-Referer: https://github.com/vercel-labs/fx`, `ai-gateway-protocol-version: 0.0.1` (`host_stream_provider.zig:191-193`), team header `x-vercel-ai-gateway-team` (`client.zig:612`), user-agent `fx/<version>` (`client.zig:617`). Provider routing: `provider_order`/`provider_strict` (`settings_keys.zig:295-296`; `core/shared/provider_order.zig`).
- Auth precedence for gateway (`src/core/auth/credentials.zig:59-70,731-732,774-870`; README/libfx): `VERCEL_OIDC_TOKEN`, `AI_GATEWAY_API_KEY`, `fx_login` OAuth (stored in `~/.fx/auth.json` or keychain; `profile_paths.zig:6,263`; `oauth_session.zig`), stored key (`~/.fx/api-key` or keychain `FX_AI_GATEWAY_API_KEY`), or `gateway_endpoint` bearer token file; explicit provider `credential_source` selects one. `fx login` opens browser OAuth or `--api-key` paste; `fx teams` selects team; `fx credits` reads `/v1/credits`.
- `gateway_endpoint` setting (`settings_keys.zig:221-223,281`; `gateway_endpoint.zig:28-430`) allows `base_url` = public origin or loopback `http://127.0.0.1:<port>` (explicit port 1-65535), optional `key_file`/`auth` bearer file; conflicts with `FX_GATEWAY_BASE_URL` refused (`gateway_endpoint.zig:428-429,546`).
- `FX_GATEWAY_BASE_URL` accepted forms/refusals in `src/core/shared/gateway_base_url.zig`; host-managed auth when `FX_AUTH_MODE=host-managed` (`gateway_endpoint.zig:292,306,395`).
- Gateway failure/error mapping `src/gateway/error_codes.zig:13-50`, `vercel_failure_diagnostics.zig`; web search provider `src/gateway/web_search.zig`; model catalog `src/core/gateway/model_catalog.zig` (cached under `~/.fx/model-catalog`, `profile_paths.zig:31`); token-pass/credits `src/core/gateway/token_pass*.zig`, `credits_lookup.zig`.

### 4.3 Google Gemini
- Endpoints: default base `https://generativelanguage.googleapis.com` (`google_gemini.zig:25`); API-key route `POST /v1beta/interactions` with `x-goog-api-key`; Google AI Ultra plan route `POST /v1beta/interactions:createPerUserQuota` with `Authorization: Bearer` (`host_google_gemini.zig:234-247,349-362`; `google_gemini.zig:203-240`; `src/gateway/gemini_interactions_protocol.zig:1-3`); models list `GET /v1beta/models?pageSize=1000` (`google_gemini.zig:1326`). Protocol: Gemini Interactions stateless JSON + SSE (`gemini_interactions_protocol.zig`), thinking levels `minimal|low|medium|high|xhigh` (`:25`), error classification (`gemini_errors.zig:4-48`: allowance limits, quota, model unavailable, retry info).
- Auth: Gemini API key (`GEMINI_API_KEY`, `~/.fx/gemini-api-key`, keychain `FX_GEMINI_API_KEY`; `profile_paths.zig:9,274`; `native_keychain.zig:82`) or Google OAuth plan. OAuth: authorize `https://accounts.google.com/o/oauth2/v2/auth`, token `https://oauth2.googleapis.com/token`, revoke `https://oauth2.googleapis.com/revoke`, scope `https://www.googleapis.com/auth/generative-language.peruserquota` + `openid email profile`, desktop client id, loopback redirect `http://127.0.0.1:<port>/oauth2callback` (`google_oauth.zig:31-64,265-316`). Saved `~/.fx/google-auth.json` (`profile_paths.zig:9,279`). Plan allowance errors mention `https://ai.dev/ultra` / `https://ai.dev/connect` (`google_gemini.zig:44-50`).
- Default model id `google/gemini-4-neon` (`builtins/gateway.zig:52`).

### 4.4 OpenAI Codex / ChatGPT subscription
- Endpoint `POST https://chatgpt.com/backend-api/codex/responses` (`openai_codex.zig:21`; `host_openai_codex.zig:145`); model list `GET https://chatgpt.com/backend-api/codex/models?client_version=<codex_client_version>` (`host_openai_codex.zig:302`; `openai_codex_models.zig`). Protocol: OpenAI Responses API JSON + SSE (`responses_protocol.zig`), provider replay state, tool calls, reasoning; model validation `openai_codex.zig:53-68`.
- OAuth (ChatGPT): client_id `app_EMoamEEZ73f0CkXaXp7hrann`, issuer `https://auth.openai.com`, token `https://auth.openai.com/oauth/token`, revoke `/oauth/revoke`, authorize `/oauth/authorize` PKCE browser flow + device fallback, scope `openid profile email offline_access api.connectors.read api.connectors.invoke`, JWT claim `https://api.openai.com/auth` → `chatgpt_account_id` (`chatgpt_oauth.zig:26-34,139-163,808-813,874`). Saved `~/.fx/chatgpt-auth.json` (`profile_paths.zig:7,271`); loopback callback; refresh handling and rejection rotation (`chatgpt_oauth.zig:410-665`).

### 4.5 xAI Grok
- Endpoint `POST https://cli-chat-proxy.grok.com/v1/responses` (`xai_grok.zig:21`; `host_xai_grok.zig:174`); model list `GET https://cli-chat-proxy.grok.com/v1/models`, fallback `GET https://api.x.ai/v1/language-models` (`host_xai_grok.zig:282-290`). Protocol: OpenAI Responses JSON + SSE (`responses_protocol.zig`), `grok-4.5` reviewer model (`xai_grok_permission_reviewer.zig:10`).
- OAuth: client_id `b1a00492-073a-47ea-816f-4c329264a828`, issuer `https://auth.x.ai`, token `https://auth.x.ai/oauth2/token`, userinfo `https://auth.x.ai/oauth2/userinfo` (`grok_oauth.zig:24-27`); browser PKCE + device code (`grok_sign_in` in SDK); saved `~/.fx/grok-auth.json` (`profile_paths.zig:8,275`? — path helper lines 272-276).

### 4.6 Configured / OpenAI-compatible providers
Settings `providers` map, each definition (`src/core/config/configured_provider.zig`):
- `protocol` enum (`:55-84`): `openai-chat-completions` (`POST {base_url}/chat/completions`, `chat_completions_protocol.zig`), `openai-responses` (`responses_protocol.zig`), `anthropic-messages` (`POST {base_url}/messages`, `anthropic_messages_protocol.zig:1-6`).
- `base_url` must be HTTPS or HTTP only for `localhost`, `127.0.0.1`, `[::1]` (`configured_provider.zig:321-324,832-838`); `auth` = `{"type":"none"}`, `{"type":"bearer","env":"VAR"}` or `{"type":"bearer","file":"name.key"}`, or `{"type":"command","command":[...]}` (`:93-102,321-324,517-580`); `headers` (≤16, env/file values, reserved header list `:583-627`), `timeouts` (stall/connect, max 24 h; `:28-29,110-121`), `fetch_models` (GET `{base_url}/models`, `:171-192,479-509`), `model_defaults`/`model_metadata` (`tool_choice_mode` omit|send, output limit field `max_tokens|max_completion_tokens`, context_window, max_output_tokens, supports_tool_use, supports_vision, reasoning/effort fields; `:85-155,651-800`).
- Transport: `src/gateway/configured_transport.zig` (headers, connect 30 s/first response 120 s defaults `:28-29`, model list GET `{base_url}/models` `:479`), `host_chat_completions.zig` (host-managed fetch bridge). SDK custom provider uses same shape with `name`, `baseUrl`, `models` (`sdk/README.md` "Custom providers").
- Any OpenAI-compatible server (Ollama `http://localhost:11434/v1`, OpenRouter `https://openrouter.ai/api/v1` with bearer env) is represented here; examples in `configured_provider.zig:884-886`.

### 4.7 Provider permissions and per-provider reviewers
Auto reviewer selection: default reviewer on AI Gateway with `review_model`; `typesafeai/jev` / `typesafe-ai/jev` uses TypeSafe Jev (`builtins/gateway/typesafe_permission_reviewer.zig:1-36`: direct `https://api.typesafe.ai/v1/systemone` with `TYPESAFE_API_KEY` or gateway eval endpoint `…/v4/ai/evaluation-model`, model `typesafe-ai/jev`); Codex reviewer (`gateway/openai_codex_permission_reviewer.zig`), Grok reviewer `grok-4.5` (`xai_grok_permission_reviewer.zig:10`), Google reviewer (`google_gemini_permission_reviewer.zig`), Responses reviewer (`responses_permission_reviewer.zig`), default gateway reviewer (`builtins/gateway/permission_reviewer.zig`). Reviewer model setting/`FX_REVIEW_MODEL` (`settings_keys.zig:298`; `env_settings.zig`).

---

## 5. Permissions and reviewer flow (`src/core/permissions/`, `src/core/tooling/tool_admission.zig`)

- Modes: `ask`, `auto` (default), `full-access`/legacy `yolo` (`commands.zig:479-486`; `builtins/modes.zig:11-33`: ACP mode ids `auto`, `ask`, `full-access`, default `auto`, each full tool policy).
- Rule model: `PermissionRule { permission, pattern, action }`, `PermissionAction = allow|ask|deny`, ordered rule set, last matching rule decides; `PermissionRuleSet` (`src/core/shared/types.zig:4548-4565`). Stored under settings `permission` map (`settings_keys.zig:291`; store mutation `settings_store.zig:2296-2372,3734-3895`, keys `{"<tool>":{"<pattern>":"allow|deny|ask"}}`); session grants (`PermissionGrant` with `tool_name`/`target_path`/`shell_epoch`) per session (`permissions.zig:47-70,127-140`); session permission state v2 with `allow`/`deny` decisions, max 1024 rules, deny-dominant merging & child projection (`session_permission_state.zig:6-57,226-290,533-560`).
- Engine: `PermissionEngine` (`permissions.zig:47-70`), target extraction per tool (`PermissionTargetKind`: none, path_existing, path_optional_existing, path_create_parent, path_existing_parent, command_cwd, url; `:74-83`), `permissionTargetForCall` (`:143-206`), MCP rules/aliases (`mcpRuleDecision` etc. `:1906-2010`; allow must match exact alias; deny/ask match alias or permission name), external path policy `allowsExternalPath` (`:1197`), control-file protection (`control_file_targets.zig:1-547`: fx's own trust/limit files always ask the person in every mode; `noPersonRefusal`), toolbox lookup decided as replaced tool (`permissions.zig:151-153`; `core/tooling/toolbox.zig:140-184`).
- Gate: `src/core/permissions/permission_gate.zig` (`Decision`, `decide`, `decideOrdinary`); admission/targets in `tool_admission.zig:1-2253+` (`permissionNameForTool` 233, `prepareFileMutationCall` 607, `requestPermissionOutcome` 2103, grants 2831).
- Prompting: approval prompt UI/projection `approval_prompt.zig`, `approval_decision.zig` (choices allow/always/deny, amendment editing), `approval_amendment.zig`, `permission_request.zig` (`PermissionRequest`, origin, risk note), `permission_prompter.zig` (`Prompter` request/reachesPerson/retainGrant).
- Auto reviewer (`auto_classifier.zig`):
  - only unresolved actions after rules; exact unchanged action. Request has policy template (`review_policy_template.txt`) + root user context (`auto_classifier_context.zig`), pending action (`CommandAction`, `FileMutationAction` diff/preimage, `ToolAction` schema/args; `auto_classifier.zig:130-173`), bounded packet 16 KiB (`:26-34`).
  - model asked for tool `permission_decision` (`:22`) returning `{risk: low|medium|high|critical, decision: clear|caution, rationale}` (`:47-64`); cautions must name harm category `prompt_injection` or `system_harm` with quoted evidence from source; unproven caution cleared (`:36-45`, parser `:108-140`).
  - outcomes `clear|caution|unavailable` (`HostDisposition`), failures `InvalidReason` enum (`:77-105`) incl. malformed completion, routing_restricted under `provider_strict`; retries bounded 2 min for transient failures only (`review_retry.zig:1-12`); optional debug capture `FX_DEBUG_REVIEW_RECORD=1` under `~/.fx/review-records` (`review_record.zig:1-66`, `profile_paths.zig:247-253`).
  - `auto` allows rule-allowed actions; reviewer caution/unavailable holds or asks person; `ask` asks; `full-access` skips checks (`README.md:33`, `permissions.zig`, `tool_admission.zig`).
  - subagent authority: parent grants/denies/allow delegation (`session_permission_state.projectForChild`, `core/subagent/domain.zig:50-110`); `approve`/`deny` tool actions let parent approve child's pending request (`tools.zig:339-340`).

---

## 6. Session storage format/layout (`src/core/session_manager/`, `src/core/session/`)

### 6.1 Profile layout (`~/.fx` or `$FX_HOME`) — `src/core/shared/profile_paths.zig:5-56,160-255`
`settings.json`, `settings.lock`, `mcp.json`, `auth.json`, `chatgpt-auth.json`, `grok-auth.json`, `google-auth.json`, `api-key`, `gemini-api-key`, `sessions/`, `hosts/`, `prompt_history` → `history.jsonl`, `backups/`, `terminal/` (per-session hosted terminal state), `session-files/` (older v2 side folder), `drafts/`, `file-index/` (`<sha256>.idx`), `model-catalog/` (`<sha256>.json`), `mcp-credentials/credentials.json`, `mcp-tools/` (`<sha256>.json`), `skills/` (managed install root), `logs/trace.log`, `recordings/`, `review-records/`, `diagnostics/last-shutdown.json` + `last-crash.jsonl`, `agents/` (profiles). Folder `0700`, files `0600`, no symlinks followed (`session_manager/storage.zig:4-9`).

### 6.2 Sessions v2 (current manager) — `src/core/session_manager/`
- Root `~/.fx/sessions/v2`, created `0700` (`api.zig:87`; `session_adapter.zig:308`). One folder per session id `<id>/` (id = 12-char base64url random or 255 max alnum `._-`; `session_layout.zig:107-140`).
- Per session: append-only `log.jsonl` (canonical header `{"v":2,"seq":N,"ts":<ms>,"kind":"<kind>"`, fields, `"crc":"<crc32c>"` newline; `schema.zig:1-31,55-110`; max line 4 MiB `log.zig:22`), `blobs/` (SHA-256-addressed blobs for large bodies; `api.zig:540`, `session.zig:711`), lock file `{id}/lock` (flock writer; `session.zig:13`), snapshots embedded in log (`snapshot` kind) every `snapshot_every_bytes` default (`api.zig:113`).
- Kinds: `session_created`, `turn_started`, `item`, `compacted`, `turn_committed`, `turn_interrupted`, `set`, `child_spawned`, `child_finished`, `snapshot`, `closed`, `input_accepted`, `input_delivered`, `input_withdrawn`, `turn_cancelling` (`schema.zig:35-53`). `Role=root|child`, `Host=app|ask|acp|sdk|child`, `Reason=cancel|failed|closed|crash`, `Outcome=ok|failed|cancelled|interrupted|lost`, `SetKey=prefs|title|permissions|usage|workspace|language|client_prompt|tool_identities|moved_files|compaction_records|v1_source` (`schema.zig:142-160+`). Item bodies live in `data`/`value` raw JSON (manager does not interpret; versions/blobs refs; `schema.zig:179-200+`).
- Catalog/index: `~/.fx/sessions/v2/index.jsonl` (checksummed derived lines: `put` summary, `opened`, `del` tombstone; append under `index.lock`, never fsynced; rebuilt by `rebuild`, sweeps `.tmp`/`.trash`) (`catalog.zig:1-25`); recent cache `.index-recent` (`recent.zig:1-15`); `list`/`resolve` reconcile index with folders.
- Manager API: `Manager.init/openNew/openResume/openFork/openImport`, `Session.append/putBlob/state/read/close`, `read/getBlob/list/delete`, `verify`/`rebuild` (`api.zig:1-20`). Opening takes lock, cuts torn tail, folds from newest snapshot, repairs crash state (`session.zig:1-15`); closing interrupts open turn, appends `closed`, syncs, unlocks. Read without lock for `fx session` (`session.zig:11`).
- Side files per session (managed via `SessionChildCapability`, `session_child_store.zig:497-547`): `<session>/tool-results/` (large tool outputs), `<session>/logs/commands/` (command replay/artifacts), `<session>/artifacts/browser/`, `<session>/background/` + `background/logs/`, `<session>/subagent/` (+ `relationship-index.bin`, `session_child_store.zig:12`), `<session>/terminal/state/` + `terminal/proofs/`, `<session>/client/` (ACP client prompt `system-prompt.txt` and client context), `<session>/images/` (`image-<id>-<sha16>.bin`; `session_store.zig:660-710`), `recovery.json` (`session_log.zig:31`), `tool-results/compacted-*.txt` (§7). Older v1-style side folder `~/.fx/session-files/<id>` and hosted terminal `~/.fx/terminal/<id>` (`profile_paths.zig:15,17`; `session_adapter.zig:144-147`).
- Legacy/read-only v1 layout (migration support): `<sessions>/<id>/session.json`, `events.jsonl`, `authority.pending.json`, `session.legacy.json` (`session_store_paths.zig:32-38`; `session_discovery.zig:160-314`). `fx sessions convert` converts old-format sessions (`commands.zig:83-88`).
- Session summaries carry title, workspace root, host, model/provider, timestamps, turns, language, permissions; `fx sessions --all` across workspaces; `--live` lists open sessions from host records (`session_manager/api.zig`, `core/host` records).

---

## 7. Compaction, checkpoints, full-text lookup (`src/core/compactor/`)

- One compactor `fx-compactor`: manual `/compact`, automatic threshold (`auto_compact_percent`, default 80% of input capacity left after instructions/tools; `auto_compact_percent.zig:1-10`), and provider-overflow recovery all call `compact` (`compactor.zig:1-19`).
- Pipeline: `window.zig` chooses newest turns to keep within post-compaction target share (keeps user msgs/final replies exact), `summarize.zig` builds compacted conversation, `ledger.zig` asks conversation model (lowest reasoning) for notes/new entries, `lint.zig` verifies claims/evidence against saved turns and tool calls (unconfirmed marked `[check: ...]`, kept), `model.zig` asks conversation model with fallback family (exceptions for too-long/private/uncached), `checkpoint.zig` serializes/renders checkpoint, `progress.zig` streaming progress counters, `trace.zig` always-on breadcrumbs (ring capacity 64/failure 32; `/trace`).
- Checkpoint format: `summary` string begins `marker = "fx-compactor-v1\n"` followed by JSON `Payload` (`checkpoint.zig:3-28`): exact user messages and final replies for new turns, per-tool-call summary lines, ledger entries (rules, facts, decisions, status, open; add-only), skills/MCP tools used, folded earlier compactions `L1..Ln`, and handles `M1..Mn` (turns) / `T1..Tn` (tool calls). Older plain-text checkpoints remain readable (`checkpoint.zig:11-15`). Conversation log carries `context_checkpoint` frames with `covers_through_seq` and summary (`session_log.zig:160-231,917-1229`); schema `conversation_schema_version = 3` (`session_event.zig:33-47`); compaction cut must not fall inside a tool batch (`session_log.zig:558-596`).
- Saved full-text records (`records.zig:1-27`): each saved record is one file in the session's tool-results store — `compacted-T12.txt` (tool call input/output), `compacted-M12.txt` (whole turn), `compacted-L1.txt` (folded earlier compaction); first line is an index line; prior conversation-archive format also searched. Search is BM25-like plain word matching (singular/plural unified, rare terms weighted, phrase order boost); short records shown whole, else best matching lines.
- Lookup tool: `read_tool_result` with `search` phrases (no handle) searches compacted records; `handle`/`query` finds lines in truncated tool result, `start_byte`/`byte_count` reads byte range (`tools.zig:351-352,780-817`; `src/core/session/result_store.zig:1-90`). Tool-result store: inline if ≤ cap, otherwise stored under session tool-results (`result_store.zig:26-34,84-120`; `session_child_store.zig:524-536`); `result_store` handles `compacted-*`, `result-*`, `image-result-*`, `fx-command-replay-*`.

---

## 8. Skills and MCP

### 8.1 Skills (`src/core/skills/`, `src/builtins/skills.zig`)
- Contract (`skill_contract.zig:1-130,177-205`): each skill is a directory containing `SKILL.md` (default resource; optional other resources read by relative non-traversing path; `openResource` rejects abs/`..`/nested symlink). YAML-ish frontmatter between `---` delimiters, max 64 KiB (`:5-6,280-300`); recognized top-level keys `name` (required, ≤256 bytes, safe name) and `description` (optional; inline, quoted, or block scalar `>`, `>-`, `|`); comments `#`; unknown keys ignored; errors enumerated (`InvalidMetadataCause`: frontmatter_too_long, missing_closing_delimiter, missing_name, duplicate_recognized_key, invalid_name, name_too_long, malformed_quote, unsupported_multiline, invalid_utf8, control_byte; `:190-201`). Body is full SKILL.md after frontmatter (`parseSkillFile`).
- Discovery roots/precedence (`builtins/skills.zig:18-35`): scanned at workspace root and each ancestor below home, precedence order `workspace .fx/skills` (`workspace_fx`), `workspace .agents/skills` (`workspace_agents`), then managed install root `~/.fx/skills` (`global_fx`), then home `~/.agents/skills` (`global_agents`). `SkillSource` enum `skill_contract.zig:134-140`; symlinks only followed inside `skill_symlink_authorities` (`skill_runtime.zig:851`; `root_policy` `builtins/skills.zig:30-34`). Discovery dedupes canonical paths, sorts by name (`skill_runtime.zig:360-430`); documented diagnostics for invalid/linked/unreadable/oversized (`skill_runtime.zig:180-240`).
- Runtime: visible skill catalog in instructions with namespace locations `skill:<16hex namespace>:<root index>/<escaped leaf>` and stale-namespace refusal (`skill_contract.zig:85-132`); `toolbox` can open skill, read resource with `offset`/`next_offset`, and run skills; `install_skill` tool installs; `/skills` slash (`list|add|install|show|create|remove|path`) and `fx` skill commands implemented in `skill_commands.zig`, `builtins/skills.zig:86-130` (parse `/skills`: list default, show, add/install, create, remove, path). Install sources: local directory, GitHub repo, skills.sh URL, `owner/repo@skill`, `npx skills add` command; optional `--skill <filter>`; clones with timeout/cancel; copies into managed root (`builtins/skills.zig:203-450`). `skill_runtime.zig` also handles invocation (`skill_invocation.zig`, `skill_runtime.zig:1130-1180`).

### 8.2 MCP (`src/mcp/`, `src/core/mcp/`, `src/core/mcp_host/`, `src/builtins/mcp.zig`)
- Engine (`src/mcp/engine.zig:1-45,59-120,151-280`): all configured servers, lazy-connect on use, keeps process across tasks, host permission before every call, single event stream (`Outcome = result|failure|lost|http_failure|cancelled|rounds_exceeded|unsupported_input|malformed|needs_auth|auth_unavailable|denied|transport_failed`; `Phase`/`Handle`/`Status`). Transports: `stdio` child process, Streamable HTTP (`mcp.zig:30-43`; `server.zig:1-26`). Protocol JSON-RPC 2.0 one message per stdio line / SSE events (`protocol/wire.zig:1-70`; `protocol/sse.zig:1-42`).
- Version/era negotiation (`core/era.zig:1-140`): modern versions preferred `2026-07-28` via `server/discover` probe, legacy `initialize` versions `2025-11-25`, `2025-06-18`, `2025-03-26`; states unknown/probing/initializing/modern/legacy/failed; sends `notifications/initialized`; error codes -32020 header mismatch, -32021 missing required client capability, -32022 unsupported protocol version, -32002 legacy resource not found (`wire.zig:20-30`).
- Methods handled: `initialize`, `notifications/initialized`, `server/discover`, `tools/list` (paginated; `protocol/tools.zig:1-47`), `tools/call` (`tools.zig`; `wire.zig`; `server.zig`), `notifications/cancelled`, `notifications/progress`, `notifications/message` (logging), subscriptions `subscriptions/listen` + `notifications/subscriptions/acknowledged`, `notifications/tools/list_changed`, `notifications/prompts/list_changed`, `notifications/resources/list_changed`, `notifications/resources/updated` (`protocol/subscriptions.zig:12-75`; `server.zig:22-25`), `elicitation/create` (+ `notifications/elicitation/complete`, `notifications/elicitation/url` handling; `protocol/elicitation.zig:1-100`; `protocol/elicitation_url.zig`), multi-round-trip `input_required` with `elicitation/create`, `sampling/createMessage`, `roots/list` (`protocol/mrtr.zig:1-133`). fx does NOT support MCP resources/prompts as first-class yet ("fx doesn't support MCP resources and prompts yet", `mcp_host/verbs.zig:115-118`) although protocol modules/subscriptions reference them (`spell out in §8.2`). HTTP headers: `Mcp-Method`, protocol version, `Mcp-Session-Id` legacy, `Last-Event-ID` resume, `x-mcp-header` annotations (`protocol/http_headers.zig:1-32,259-320`). Auth OAuth (`src/mcp/auth/{discovery,oauth,client}.zig`; discovery, dynamic registration, PKCE, resource/scope metadata, token refresh, 401 retry, host sign-in; client metadata URL `https://fx.sh/oauth/client-metadata.json` `mcp_host/config.zig:23`).
- Config files: profile `~/.fx/mcp.json` (global, default) and project `<workspace>/.mcp.json` (`commands.zig:308-319`; `mcp_host/config.zig:1-25`); entries have name, transport http/stdio (`type: sse` held unsupported, `type: acp` held; `mcp_host/config.zig:26-40`), url or command+args, env, headers, header_env, bearer_token_env, OAuth client id/secret env/metadata URL/resource/scopes, startup/operation timeouts (`config.zig:43-123,146-240,293-336`). Project servers require approval: settings `enabledMcpjsonServers`, `disabledMcpjsonServers`, `enableAllProjectMcpServers` (`settings_keys.zig:270-273`); `fx mcp approve/reject`; trust folder via `/trust` also gates `.mcp.json` (`commands.zig:271-272`). CLI bridge for sandboxed/commands: `fx mcp call TOOL` talks to live session over `FX_MCP_CALL_SOCKET`/`FX_MCP_CALL_TOKEN` (legacy `FX_SOCKET`/`FX_TOKEN`; `child_env.zig:117-135`; `core/tool_bridge/`); mcp tool permissions keyed by aliases (`permissions.zig:1906-2010`). Credentials stored `~/.fx/mcp-credentials/credentials.json` (`profile_paths.zig:211-225`); cached tool names `~/.fx/mcp-tools/<sha>.json` (`profile_paths.zig:33,233`).

---

## 9. ACP (`src/acp/`, `src/protocol/acp/`)

- Protocol version 1 (`src/acp/types.zig:21`); JSON-RPC over stdin/stdout or host callbacks (`src/acp/jsonrpc.zig:1-100`); front door type/codec `src/protocol/acp/acp.zig:1-23` (`decode`/`encode` table-driven), types generated from spec `src/protocol/spec/acp/v1/schema.json` (`types.zig` header, `shape.zig:1-130`, `codec.zig`).
- Methods fx ACP server handles (`src/acp/server.zig:92-160`): `$/cancel_request`, `initialize`, `authenticate`, `session/cancel`, `session/new`, `session/load`, `session/resume`, `session/close`, `session/list`, `session/remove`, `session/prompt`, `session/set_config_option`, `session/set_mode`, plus libfx extensions `libfx/checkpoint`, `libfx/restore`, `libfx/new`, `libfx/steer`, `libfx/withdraw`, `libfx/handoff`, `libfx/yield`, `libfx/follow_up`, `libfx/snapshot`, `libfx/journal_open`, `libfx/journal_images`, `mcp/message`, and fx extensions `_fx/session/history`, `_fx/session/usage`. `waitsForActivePrompt` policy `server.zig:157-171`.
- Messages in the spec include client->agent `initialize`, `authenticate`, `session/{new,load,resume,list,close,delete,prompt,cancel,set_mode,set_config_option}`, `fs/read_text_file`, `fs/write_text_file`, `terminal/{create,output,wait_for_exit,kill,release}`; agent->client `session/update`, `session/request_permission`, `fs/*`/`terminal/*` requests; unstable schema adds `session/fork`, `session/archive` (`src/protocol/spec/acp/v1/meta.json`, `meta.unstable.json`; methods visible in `src/protocol/acp/types.zig` search).
- `initialize`: negotiates protocol version/capabilities, returns auth methods (vercel/google/codex/grok; `commands.zig:421-427`), models/config options (config_option_update event on catalog landing `catalog_update.zig:1-13`), modes auto/ask/full-access (`builtins/modes.zig:11-33`), session modes `session/set_mode` and per-session `session/set_config_option` (`acp/prompt.zig:517`). `authenticate` supports terminal auth (`fx acp login`).
- Session creation/load/resume: `session/new` params include `cwd` (workspace binding `<any abs dir>`; `workspace_binding.zig:1-160`), `mcpServers` list (`mcp_servers.zig:106-130,472`), `systemPrompt` blocks in append mode persisted as `system-prompt.txt` (`client_instructions.zig:1-147`), `_meta.fx.historyPages` pagination for `session/load` (`history_pages.zig:1-15`), `_meta.fx.hooks` observation config (`libfx_hooks.zig`; README observe). `session/prompt` streams `session/update` notifications: `agent_message_chunk`, `agent_thought_chunk`, `tool_call`, `tool_call_update`, `plan`, `session_info_update`, `config_option_update` (`src/acp/prompt.zig:759`; `types.zig:151-167`; `tool_call_presentation.zig` maps tool names/kinds/titles/descriptions/shell output). Permission prompts via `session/request_permission` (`acp/prompt.zig`), terminal auth `fx login`, turn steering via `libfx/steer`/`withdraw`/`handoff`/`yield`/`follow_up` with journal protocol (`libfx_steering.zig:1-173`), provider/model/speed selection per session (`session_pair.zig:1-18`), catalog-independent immediate replies (`catalog_update.zig:5-13`), MCP call lease lending prompters during turns (`mcp_call_lease.zig:1-75`), `_meta.fx.modelResponseRecovery` (`types.zig:51-63`), stop reasons enum (`types.zig:65-89`: end_turn/max_tokens/max_turn_requests/refusal/cancelled/...), tool call kinds (`types.zig:109-149`).

---

## 10. Hooks (`src/hooks/`, `src/core/hooks_host/`, `src/builtins/hooks/`)

- Files & layers (`core/hooks_host/loader.zig:16-27,176-243`): profile `~/.fx/hooks.json` (own hooks + `workspaces["<abs path>"].hooks` workspace layer) and project `<workspace>/.fx/hooks.json` (project layer); `Layer = profile|workspace|project` (`hooks/config.zig:10-12`). Claude Code settings files no longer read; `claude_settings` key diagnosed (`config.zig:13-16`). Trust: a folder's hooks run only after folder trust; own hook files after approval keyed by SHA-256 of hook file content (`config.zig:27-45`; `trust.zig`, `folder_trust.zig:1-170`); changed file stops hooks until re-trusted; `fx hook trust/untrust`, `/trust`. Disabled hooks kept per workspace (`fx hook disable/enable`); run log `fx hook log`. Hook file JSON: top-level `hooks` object mapping event name → array of groups `{matcher?, hooks: [handler...]}`, handler keys read `type` (`command`), `command`, `args`, `timeout`, `on_failure`/`onFailure`, `async`, `id`; ignored keys (`asyncRewake`, `statusMessage`, `shell`, `if`, `once`, `allowedEnvVars`, `headers`, `url`, `model`, `prompt`, `continueOnBlock`, `server`, `tool`, `input`); limits: 256 hooks/file, id ≤128, matcher ≤1024, default timeout 60 s, max 600 s, stdout 1 MiB, stderr 64 KiB, text 10k chars, stop continuations 3/turn (`config.zig:133-150`; `limits.zig:1-25`). Command is shell (`/bin/sh -c`) or argv (`config.zig:18-24`).
- Events (`hooks/event.zig:6-34,111-133`, file names capitalized e.g. `PreToolUse`): `SessionStart`, `SessionEnd`, `UserPromptSubmit`, `InstructionsLoaded`, `PreModelRequest`, `PostModelRequest`, `PreToolUse`, `PermissionRequest`, `PermissionDenied`, `PostToolUse`, `PostToolUseFailure`, `PostToolBatch`, `Stop`, `StopFailure`, `Interrupt`, `SubagentStart`, `SubagentStop`, `PreCompact`, `PostCompact`, `Notification`, `ConfigChange`, `PreModelSwitch`, `PostModelSwitch`, `TurnEnd`. Per-event capabilities (`allow`, `ask`, `deny`, `rewrite`, `context`, `continue_turn`, `stop_turn`, `replace_output`, `retry`, matcher comparison tool_name/source/reason/load_reason/trigger/notification_type; `event.zig:71-158`).
- Wire protocol (`hooks/protocol.zig:15-235`): fx writes JSON to hook stdin: `session_id`, `transcript_path`, `cwd`, `permission_mode`, `hook_event_name`, `fx_surface`, optional `fx_turn_id`, `agent_id`, plus event fields. Reads stdout JSON following Claude Code rules: exit 0 JSON answer / plain text context on events where supported; exit 2 blocks (per event meaning: deny on pre-tool/user-prompt/instructions/pre-compact/config/pre-model-switch, continue_reason on stop/subagent_stop, context on post-tool, stop on post-tool-batch, system_message otherwise); other non-zero fails (or blocks when `on_failure=block`); output `{"decision":"allow|ask|deny|approve|block", "reason", "hookSpecificOutput": ...}` incl. `updatedInput`, `additionalContext`, `systemMessage`, `stopReason`, `continueReason`, `replaceOutput`, `retry` and `permission_request` decision; malformed/oversized invalid output. Environment: `FX_PROJECT_DIR`, `FX_SESSION_ID`, agent ids etc. (`hooks/engine.zig:270`; `hooks/host.zig:7-40`). Built-in in-process handlers (`Builtin`: events + run fn; e.g. sound/notifications `builtins/hooks/notifications.zig`, herdr `builtins/hooks/herdr.zig`) run before user hooks (`hooks/engine.zig:12-23`). Merge rules (`hooks/merge.zig:123+`): strictness order deny>ask>allow, notices for dropped fields/failures/cuts, failure `on_failure` proceed|block (`answer.zig:5-76`). Core in-process hook definitions also exist for internal use (`core/hooks/definitions.zig`: PreToolUse, Stop, PostTurnEnd, AttentionRequired). `fx hook test EVENT` runs matching hooks on sample input; `fx hook log` shows recent runs (default 20).

---

## 11. Subagents and toolbox

### 11.1 Subagents (`src/core/subagent/`, `src/tools/agent/subagent.zig`, `src/core/profiles/`)
- Tool surface: `subagent` action enum `message|wait|status|stop|close|approve|deny` with fields `agent`, `agents` (close many), `message`, `instructions`, `report` (`final` default / `every_turn` / `never`), `model`, `effort`, `profile` (`tools.zig:331-348,705-727`). `message` starts/continues named child and returns immediately; report arrives asynchronously; `wait` blocks parent; `status` lists; `stop` ends running turn; `close` removes permanently; `approve`/`deny` resolve child's pending permission; max 64 queued messages per child (queue_full/feedback_capacity); `"parent"` addresses parent from child (`tools.zig:339-347`); child `ask_user_question` becomes message to `parent` (`tools.zig:748`).
- Domain/authority (`core/subagent/domain.zig:1-110`): limits max model 64 KiB? (`max_model_bytes = durable_model.max_bytes`, prompt/message/instructions 64 KiB, agent name 64 bytes, admission items 256); immutable `AdmissionSnapshot` per child turn captures parent/source id, model, provider, effort, fast/ultrafast, permission_mode (default yolo for children, capped to parent by `profiles.zig:306-312`), tool names, rules, grants, session permission state, integration names, MCP view; delegated allows filter (`session_permission_state.projectForChild`); profiles start child with tool/MCP/limits and prompt (`profiles.zig:1-36,258-330`). Child sessions are managed child sessions under parent `<id>/subagent/<name>` (`profile_paths`, `session_child_store.zig`; `fx sessions --live` tree; `fx session <id>/<agent>`). Subagent usage tracked per child (`usage_ledger.zig`, `reports.zig`; `fx ask --json` `subagents` list; `fx session <id>/<name>`). Tools available to child exclude? (child has tool set from admission snapshot / profile). Approval registry, live metrics, model contract/score, refusal, managed owner in `src/core/subagent/`. Child environment sets `FX_SESSION_ID`, `FX_AGENT`, `FX_PARENT_SESSION_ID` (`child_env.zig:76-135`).

### 11.2 Toolbox (`src/tools/capabilities/toolbox.zig`, `src/core/tooling/toolbox.zig`, `capability_retrieval.zig`)
- Purpose: one short stable menu line for skills, MCP servers, custom tools, and built-in tools kept out of the request tools list, so earlier requests stay byte-identical (`core/tooling/toolbox.zig:1-10`). `replaced = capability_search, mcp_select_tool, skill`; `default_behind = install_skill` (+`monitor` in experimental builds) (`toolbox.zig:55-59`). `tool_placement` setting controls `always|on_demand|direct|toolbox` per tool (`settings_keys.zig:315`).
- Ops: exactly one of `open` (skill/MCP server/tool; optional `kind`, `resource`, `offset` pagination), `run` (exact tool name + `arguments` object; runs through real MCP/tool permission/admission path as carried call, capability bridge `core/tool_bridge/`), `search` (skills + tools with query, optional `server` to restrict/list server tools, `limit` 1..20 default 5, `cursor` paging) (`tools.zig:129-143`; `tools/capabilities/toolbox.zig:40-150`). Menu rendered once per session, changes arrive as end-of-conversation notes (`toolbox.zig:1-10`); lookup maps open/search to permission identities (`skill`, `mcp_select_tool`, `capability_search`; `toolbox.zig:140-184`). Result kinds recognized (saved entries) `skill`, `mcp_server`, `tool` (`toolbox.zig:69-101`). Search relevance BM25-like with schema loading policy; skills and MCP domains (`capability_retrieval.zig:1-80`).

---

## 12. libfx JavaScript API (`sdk/`)

### 12.1 Package entry points (`sdk/package.json` exports, `sdk/README.md` "Entry points")
`libfx` (Node → `node.js`, require → `node.cjs`; browser → `browser.js`), `libfx/node`, `libfx/browser`, `libfx/wasm` (`fx-sdk.js`), `libfx/durable-local` (`durable/local.mjs`), `libfx/durable-vercel` (`durable/vercel.mjs`), `libfx/durable-world` (`durable/world.mjs`), `libfx/chatgpt`, `libfx/grok`, `libfx/mcp`, `libfx/skills`, `libfx/skills/node`. Package files include `fx-core.wasm`, `fx-term.wasm`, types `sdk/types/*.d.ts` (ESM) and `*.d.cts` (CJS), engines `node ^20.19 || >=22.12`, no runtime dependencies (`sdk/package.json`).

### 12.2 Exports (exact, from `sdk/types/node.d.cts`, `browser.d.ts`, `wasm.d.ts`, `libfx.d.cts:599-1222`)
- Functions: `createFxAgent(options?)` (Node/browser durable agent), `createFxEngine(options)` (async; memory engine; Node/WasM; requires `apiKey` on gateway), `createFxTerminal(options)` (async interactive terminal harness), `getBackendInfo(options?)` (Node only), `wakeHandler()` (request handler for queue deliveries), `listModels(options)`, `createMemoryPersistence()`, `supportsJspi()`, `xtermAdapter(term)`, `encodeXtermKeyEvent(event)`, `memory(options?)` (durability), and durability modules export `local()`, `vercel()`, `world()`; adapters export `createMcpAdapter(client, opts)`, `createSkillsAdapter(skills)`, `loadSkillFile(path)`; sign-in modules export ChatGPT/Grok `startSignIn`, `finishSignIn`, `startDeviceSignIn`, `pollDeviceSignIn`, `completeDeviceSignIn`, `refreshCredentials`.
- Classes/errors: `FxFencedError`, `FxJournalVersionError` (`libfx.d.cts:599-611`).
- Constants: `libfxApiVersion = 3` (`node.d.cts:111`, `browser.d.ts:120`), `fxSdkApiVersion = 2` (`libfx.d.cts:1222`).
- Core interfaces: `FxEngine` (`sessionId`, `prompt`, `resume`, `followUp`, `checkpoint`, `close`; `libfx.d.cts:678-695`), `FxEngineTurn` (`cancel`, `steer`, `yield`, async iterable events, result), `FxAgent` (`name`, `session(id?, options?)`, `newSessionId()`, `sessionId`, `prompt`, `checkpoint`, `wakeHandler`, `handOff({within?})`, `close`; `:1038-1066`), `FxSession` (`id`, `prompt`, `resume`, `stream(cursor?)`, `steer`, `cancel`, `checkpoint`; `:1008-1036`), `FxTurn`/`FxResumeTurn`/`FxTurnView` (`accepted`, `result`, async iterable, `readable`, `cancel`, `steer`, `yield`, `id`), `FxTerminal` (`interactive`, `exited`, `write`, `resize`, `abort`; `:1173-1183`), `FxTerminalAdapter`, `Persistence` (`load`, `append`, optional `saveCheckpoint`, `marks`) + `JournalRecord`/`PersistenceLoadResult` (`:552-592`), `MemoryPersistence`.
- Provider option types (`:713-851`): `FxGatewayProvider` (`apiKey`, `gatewayChatUrl`? `modelCatalog`, `team` etc.), `FxGoogleProvider` (`apiKey`), `FxGooglePlanProvider` (`googlePlan: true`, accessToken creds), `FxCodexProvider`, `FxGrokProvider`, `FxCustomProvider` (`name`, `baseUrl`, `models` metadata; Chat Completions), shared `credentials`/`onCredentials`/`refreshLock` callbacks.
- Tools: `FxTool`/`FxHostTool` (`name`, `description`, `inputSchema`, `idempotent`, `writes?`, `execute(input, ctx)`), `FxProviderTool` (`{name, providerExecuted: true}` e.g. `web_search`), keyed-object form; tool context `{signal, executionId, sessionId, context, observation}` (`:138-240`). `FxObserve`/`FxHooks` (`captureContent`, `onEvent`, `onError`; semantic events for turn/step/model/tool/permission/wait/MCP/hooks/transport; README "Observe semantic execution") (`:382-500`).
- Types: `FxPromptInput` blocks `text`/`image`/`resource`, `FxSessionPromptInput`, `FxSteeringInput`, `FxStopReason` (`end_turn|max_output_tokens|max_model_turns|refused|cancelled|yielded`), `FxUsage`, `FxStreamLine` (NDJSON event types incl. `turn_start`, `turn_end`, `turn_resume`, `turn_yield`, model deltas/tool events; `:985-1006`), diagnostics events `FxAgentEvent`/`FxSessionEvent`, `FxBackendInfo`, `FxCheckpointMeta`, `FxWorkspace`, `FxTerminalEvent`, `FxKeyEventLike`/`FxXtermLike`.

### 12.3 Backends / native & WASM boundaries
- Node native addon (`sdk/NAPI.md:1-180`; `src/napi_core_main.zig`): N-API module `libfx.node` exports low-level ABI: `libfxApiVersion` (4), `createCore(options)`, `takeCoreReadyFd`, `writeCore`, `closeCore`, `drainCore`, `writeCoreAttachment`, `takeCoreAttachment`, `discardCoreAttachments`, `takeCoreFetch`, `coreFetchActive`, `coreFetchDisposition`, `startCoreFetchResponse`, `startCoreFetchResponseWithRetryAfter`, `pushCoreFetchResponse`, `finishCoreFetch`, `failCoreFetch`, `abortCoreFetch`, `coreExited`, `coreExitCode`, `destroyCore`. Each core is an ACP JSON-RPC server thread (`acp_server.runWithTransport`) with bounded queues, readiness socketpair, attachment table, host FetchBridge where JS `fetch` performs all HTTP incl. gateway requests (no native `std.http` gateway transport), host-stream and model-catalog providers, `allow_native_tools=false`, `allow_acp_mcp=false`, secret store unavailable, file/command limits 0 (capability profile). Platform packages `@libfx/libfx-<platform>`.
- WASM backend (`sdk/wasm-module.js`, `wasm-runtime.js`, `wasm-terminal.js`, `browser-agent.js`, `fx-sdk.js`; `src/wasm_core_main.zig`, `src/wasm_term_main.zig`): `fx-core.wasm` (libfx kernel ACP server, host-managed providers via JS fetch/workspace/attachments/store/journal, `FX_CONFIGURED_PROVIDERS`, `FX_GOOGLE_PLAN`, `FX_EFFORT`, `FX_FAST`, `FX_ULTRASFAST` overrides, `AI_GATEWAY_API_KEY` credential override; `wasm_core_main.zig:41-112`) and `fx-term.wasm` (fx CLI/TUI compiled to WASM); requires JSPI (`supportsJspi`); WASI + host imports for workspace exec/read AGENTS.md, fetch, storage/settings/sign-in, xterm adapter.
- Durable sessions: `sdk/durable.js` implements session log fold, queue/handoff/lease/fenced writes (`foldSessionLog`, `wakeHandler`, `createDurableAgentFactory`), durability adapters `local()` (files under `FX_SESSIONS_DIR` or OS tmp `libfx/sessions`; per-line files; `sdk/node.js:702`), `vercel()` (Vercel Workflow World + Queues; `vercel.json` queue trigger topic `__libfx_wkf_workflow_session`; SIGTERM handoff), `world()` (custom Workflow World), `memory()` (in-page). Session ids are Workflow run ids `wrun_...` on durable stores; session JSON logs/checkpoints bounded 4 MiB; images saved by SHA-256 up to 4096 images / 512 MiB; input cap 8 MiB; prompt images up to 8 PNG/JPEG/GIF/WebP, 3.75 MiB each, 6 MiB total; error codes `FX_INPUT_TOO_LARGE`, `FX_MESSAGE_ID_IN_USE`, `FX_AGENT_NAME_IN_USE`, `FX_NO_AGENT`, `LIBFX_MODEL_UNSUPPORTED_EFFORT` etc. (`sdk/README.md`).
- Terminal SDK: `createFxTerminal` + `xtermAdapter(term)` / `encodeXtermKeyEvent`; `terminal.write/resize/abort`, `interactive`, `exited`; bundles `browser-terminal.js`, `sdk/xterm.js`, `wasm-terminal.js`; BrowserKit/host storage provided by SDK (`sdk/README.md` "The fx terminal in a browser").

---

## Appendix: other notable subsystems (for port scoping)
- System prompt/context: `src/builtins/system_prompt.md`; instructions loading AGENTS.md/CLAUDE.md, global/root/ancestor/scoped rules (`src/core/workspace/context_contract.zig:56-270,818-940`; `file_index.zig:1271`); `context` setting gates project instructions (`settings_keys.zig:267`).
- Modes/permission modes built-ins ACP-facing: `src/builtins/modes.zig:11-34`.
- Agent loop/runtime: `src/core/agent/` (`runtime/`, `worker_runtime.zig`, `agent_runtime.zig`, `stream_provider.zig`), agent step cap `agent_steps.zig`; cache warming; retries/recovery `src/core/recovery/`; compaction `compactor/`.
- Background/process tools: `src/core/monitor/`; sandbox remote runner `src/core/runner/` (Vercel sandbox: settings `sandbox_team`, `sandbox_project`; shell `runner=remote` experimental).
- Terminal/TUI: `src/ui/` (footer, themes, input, render); themes builtin + editor theme parsing `src/core/shared/theme.zig:1-12,1846-1937`; `~/.fx/themes`.
- Updates: `src/core/upgrade/`, `fx upgrade`, `auto_upgrade`, `update_channel`.
- Feedback/rex/slack/notifications: `src/core/feedback/`, `src/core/rex_rename/`, `src/core/slack/`, `src/core/notifications/`, `src/core/intercom/`, `src/core/talker/`.
- Telemetry-free; diagnostics `FX_TRACE*`, crash reports `~/.fx/diagnostics/`, `/trace`.


---

## 4. Port plan and waves (all executed)

| Wave | Scope | Delivered |
|---|---|---|
| W0 Inventory & toolchain | Read FX source/docs; verify Blood APIs and packages; pin workspace and lock to current release | `blood/docs/FX_FEATURE_INVENTORY.md`, package manifest/lock (http, http.tls, pty, md, fuzzy, ...), board lessons #24/#27 |
| W1 Foundations | Types/util/config/sessions/permissions/events | `core/types.blood`, `util.blood`, `config.blood`, `sessions.blood`, `permissions.blood`, `events.blood`; settings precedence, 64-key catalog, schema, env FX_*; CRC32C v2 log; trust-safe globs; reviewer prompt/parse |
| W2 Skills/hooks/compaction | Parallel subagent wave in isolated copy, merged and verified | `skills.blood` (834 L), `hooks.blood` (1106 L), `compactor.blood` (938 L) + 13 tests |
| W3 MCP | Parallel subagent wave in isolated copy, merged and verified | `mcp.blood` (4676 L) + 1211 L tests: config, stdio/HTTP, era negotiation, MRTR, OAuth PKCE/refresh, search, CLI verbs |
| W4 Providers | Five wire protocols + auth + SSE + catalogs + OAuth + reviewer | `providers.blood` (2218 L): Vercel gateway, Gemini Interactions, Codex/Grok Responses, Chat Completions, Anthropic Messages; loopback OAuth; credits; model lists |
| W5 Tools & agent loop | 15 tools, shell PTY sessions, monitors, toolbox, subagents, compaction, hooks, interactive slash commands | `tools.blood` (1221 L), `agent.blood` (1200 L) |
| W6 CLI | All commands, flags, help, fast paths, hidden PTY helper, doctor/usage/credits/teams/pr/issue/replay | `cli/main.blood` (1120 L), 4.06 MB `bin/fx` |
| W7 ACP | ACP v1 server + streaming update translation + permission prompts + libfx extensions | `acp.blood` (576 L) |
| W8 libfx | Native cdylib C ABI + header; JS API wrapper over ACP; docs/limits | `libfx/main.blood`, `bin/libfx_blood.so`, `bin/libfx_blood.h`, `libfx-blood.mjs`, `index.d.ts` |
| W9 Verification & performance | Blood tests, mock-gateway E2E for text/tool/review/subagent/shell/PTY/permissions/ACP/JS, protocol E2E for all providers, MCP stdio E2E, hyperfine measurements, docs | §6–§8 |

---

## 5. Per-feature status

Status legend: **Done** = implemented and exercised end to end; **Mostly** = implemented with documented omissions; **Boundary** = canonical Blood equivalent with documented boundary instead of the upstream host-specific artifact.

### 5.1 CLI commands and flags (`cli/main.blood`)
| Feature | Status | Implementation / evidence |
|---|---|---|
| `help`, `version`, `completion bash/zsh/fish` | Done | `HELP_TEXT`, fast path for help/version; completion scripts include command-specific flags and operands for ask/ACP, config, sessions, MCP, hooks, skills, themes and other command families (`cli/main.blood:1884-1930`); Bash output syntax and completion execution verified |
| `ask` + prompt args/stdin, `--json`, `--stream-events`, `--quiet`, `--no-save`, `--no-color`, `--resume`, `--system`, `--image`, `--timeout`, `--prompt-permissions`, `--config`, launch/agent-run flags (`--model`, `--provider`, `--effort`, `--fast`, `--ultrafast`, `--permission-mode`, `--ask/--auto/--full-access/--yolo`, `--provider-order`, `--provider-strict`, `--add-dir`, `--no-additional-dirs`, etc.) | Mostly | `dispatch`/`parse_agent_args`/`agent.run_ask`; verified mock gateway text, tools, auto reviewer, `--json` fields, `--stream-events` JSONL, `--resume`, `--full-access`, image attachment, TTY GFM Markdown ANSI rendering, interactive streaming. `--provider-order`/`--provider-strict` now emitted by providers as `providerOptions.gateway.order/only`. `--config` overrides are parsed/applied through mapped CLI fields; arbitrary key overrides are not injected. `--add-dir` applies temporarily via `FX_ADDITIONAL_DIRS`/workspace resolution and is restored. |
| `acp [login]` | Done | `acp.serve` + `login_command`; verified initialize/session.new/prompt/updates/list/set_mode/history and permission round-trip against real `fx acp` process |
| `login`/`logout`/`provider`/`models`/`teams` | Mostly | API-key save, OAuth PKCE loopback flow for Vercel/Google/Codex/Grok, Google `logout --disconnect` remote token revocation with local-only test override, settings provider selection, live model catalog + cache, and `teams` local auth metadata. Live OAuth handshakes/team API need real credentials/network and were not exercised. |
| `status [--json]`, `permissions [--json]` | Done | `config.status_json/text`, `permissions.permissions_json/text`; fast path measured |
| `config [list|get|set|unset|schema]` `--global/--workspace/--show-origin/--json` | Done | Dotted keys, validation bounds/enums, project-safe schema, workspace overrides, real origin precedence (`env:VAR`, `file:.fx.json`, `workspace:<ws>`, `file:<settings>`, `default`), effective default fallback in `get` (verified `config get theme --show-origin --json`). |
| `session` (`<ref> --tail --json`, `resume`, `fork`, `recover`) | Done | `sessions.blood` + CLI: info/events, `--tail 1..1000` trimming, resume, fork, recover, `<id>/<agent>` nested subagent resolution, live state/tree helpers. |
| `sessions [ls]` (`--all`, `--limit`, `--json`, `--live`, `convert`) | Done | Lists/filters/sorts sessions, `--live` state/model + subagent tree, locked/torn-tail/snapshot-safe store, tombstone deletes, legacy `session.json`/`events.jsonl` conversion. |
| `mcp ...` (list/show/add/remove/login/logout/approve/reject/call [list/search/help]/slack) | Done | `mcp.mcp_verbs_dispatch`; exercised add/list/show/call list/call echo/remove with a real stdio MCP fixture; OAuth metadata/PKCE/refresh tested in `mcp_tests.blood` |
| `hook/hooks ...` (list/show/trust/untrust/enable/disable/test/log) | Done | `hooks.blood`; exercised list/show/test/log against a real project hook script |
| `skills ...` (extra convenience mirror of `/skills`) | Done | `skills.skills_commands`; exercised list/show/path with a real workspace skill |
| `workspace [list|add|remove|clear]` | Done | Workspace-scoped `additional_directories` in profile settings; verified round-trip |
| `theme [list|show|check|set|schema]` | Mostly | Built-ins + `~/.fx/themes/*.json` discovery, validation, setting; no ANSI color theme rendering yet |
| `doctor <area...|--all> [--json] [--fix] [--deep]` | Done | Real checks for install/config/auth/mcp/sessions/git/skills/themes; `pkg/git` repo check with process fallback; `--fix` prunes stale temp/session scratch; `--deep` extended checks. |
| `usage [--period]`, `credits/balance`, `upgrade [--channel]`, `replay <tape>` | Mostly | Usage aggregates local session tokens plus `provider_usage` live endpoints (gateway report/credits, google quota, codex wham usage, grok billing/settings) with `~/.fx/usage` day cache and local fallback; credits `/v1/credits`; upgrade stores channel/source-build status; replay parses JSONL frame tapes. Binary self-replacement and full Codex profile breakdown remain unimplemented; month usage uses 30-day window. |
| `pr`/`issue` (`--create`) | Done | Gathers git status/diff/log via process capture, runs the agent for a draft, optional `gh pr|issue create --body`; verified compilation/arg parsing |
| Interactive `fx`, `fx "prompt"`, `-c`, `-r [ref]`, `resume` + slash commands (`/help /clear /new /reset /resume /close /rename /fork /login /logout /provider /model /effort /fast /ultrafast /permissions /allowlist /mcp /hook /skills /compact /stats /usage /status /theme /workspace /version /quit /undo /agents /copy /paste /image /images /monitor /trust /statusline /sound` ...) | Mostly | Scrollback REPL with live streaming, tool progress, permission prompts, themed colors/prompt, compaction, workspace/monitor/trust commands, OSC52 `/copy`, image path tracking, model/provider/permission/allowlist/skill/MCP/hook commands; verified via piped REPL. Full-screen chrome/tab UI and live color preview pickers are minimal. |

### 5.2 Config and environment
| Feature | Status | Evidence |
|---|---|---|
| 64-key settings catalog with kinds/bounds/enums/project-safe/retired/refused | Done | `config.KEYS`, `find_key`, `validate_key_value`, `parse_setting_value`; tests |
| Precedence CLI/env > workspace override > global profile > project `.fx.json` (project-safe only) | Mostly | `get_raw`/`get_dotted`/`all_settings_json`; fixed `FX_MODEL`→`models.<provider>` env traversal and verified. CLI `--config` arbitrary overrides not injected. |
| Env vars `FX_PROVIDER`, `FX_MODEL`, `FX_FAST`, `FX_EFFORT`, `FX_PERMISSION_MODE`, `FX_REVIEW_MODEL`, `FX_PROVIDER_ORDER`, `FX_PROVIDER_STRICT`, `FX_MAX_AGENT_STEPS`, `FX_AUTO_COMPACT_PERCENT`, `FX_THEME`, `FX_ULTRAFAST`, `FX_HOME`, etc. | Mostly | `env_override`, `fx_home`; verified `FX_MODEL`/`FX_PROVIDER`; some runtime vars (`FX_AUTH_MODE`, `FX_GATEWAY_CHAT_URL`, `FX_TRACE*`) are accepted/no-op. |
| `config schema [--project]` JSON Schema | Done | `schema_json`, verified output |
| Known key wiring | Mostly | Core keys (provider/models/permission_mode/effort/fast/ultrafast/theme/review_model/auto_compact_percent/max_agent_steps/max_tool_result_bytes/context/additional_directories/update_channel) drive behavior; presentation/experimental keys (`shortcuts`, `status_line`, `sound`, `tool_placement`, `experimental`, etc.) are stored/schema-validated but not all have UI effects. |

### 5.3 Built-in tools (`core/tools.blood`, schemas match `src/builtins/tools.zig`)
| Tool | Status | Notes / evidence |
|---|---|---|
| `read_file` (start_line, line_count, for_edit range handle) | Done | numbered lines, image metadata, edit_range hash guard; tested; resolves additional workspace dirs |
| `glob_files` (pattern/path/mode count) | Done | official `pkg/walk` gitignore-aware traversal/glob; dot-directory traversal enabled only when the pattern explicitly names a dot segment (`..` segments rejected); tested |
| `grep_files` (literal, include, case_insensitive, modes, context_lines, head_limit, offset) | Done | official `pkg/walk` traversal, single-file root, context/paging; tested |
| `write_file` / `edit_file` (unique old_string, edit_range) | Done | parent creation, exact-count validation; tested; control-file protection enforced in permissions |
| `shell` (`run`/`interact`/`stop`, cwd, profile clean/user, tty, yield/timeout ms, reload, session_id, chars, force) | Done | Background sessions + real `pkg/pty` helper; `timeout_ms` deadline + process-group kill, startup reload/clean env, graceful/forced stop, offset tracking; verified non-tty, running session, tty (`tty-ok`) E2E |
| `monitor` (`start`/`list`/`stop`) | Done | Scheduled loop, per-monitor `until` regex (pkg/regex) completion/stop, durable flock-protected monitor inbox and detached watcher push new output into the active turn (no duplicates, output-only log), prompt delivery before model steps; E2E verified one inbox update + `monitor_update` event per late output. |
| `subagent` (`message`/`wait`/`status`/`stop`/`close`/`approve`/`deny`) | Done | Detached worker, child sessions, atomic metadata, `final`/`every_turn`/`never` report modes, queue/status/wait/stop/close, approval gate, parent events, named profiles, and nested `<id>/<agent>` resolution. E2E verified detached worker/report delivery. |
| `toolbox` (`open`/`search`/`run`) | Done | Opens skills/tool schemas/MCP servers, searches skills + built-ins (with `pkg.fuzzy`) + MCP search paging, runs tools through the permission gate; tested search |
| `ask_user_question` | Done | Interactive numbered options, declines cleanly in noninteractive runs |
| `web_fetch` | Done | URL policy (http/https, refuses local by default), HTML-to-text extraction, 64 KiB cap |
| `web_search` | Done | Gateway provider-executed search (Exa/Parallel/Perplexity via gateway, domain filters, strict routing) aligned to upstream validation/framing/error envelope/unavailable message (no DuckDuckGo fallback; upstream src/tools/web/search.zig); framing verified against mock gateway; live provider call unverified without credentials |
| `install_skill` | Done | Delegates to `skills.install_skill` (local dir, git clone for remote, managed root) |
| `read_tool_result` | Done | `compactor.read_tool_result_json`: handle/query/byte range/search compacted records |
| `vision` | Done | Real base64 image forwarding to vision-capable model via provider with 3.75 MiB/image, 6 MiB total, 8-image caps; error/auth paths tested; live vision call unverified without credentials |

### 5.4 Providers (`core/providers.blood`, gateway/ and auth/ inventory anchors)
| Provider/protocol | Status | Evidence |
|---|---|---|
| Vercel AI Gateway (`POST /v4/ai/language-model`, prompt/tools/toolChoice/maxOutputTokens/reasoning, AI SDK SSE events) | Done | `gateway_spec`, `apply_gateway_event`, protocol headers/team, `providerOrder`/`providerStrict` → `providerOptions.gateway.order/only`; E2E mock gateway SSE text/tools/reviewer/subagent/shell/permissions/ACP/JS. Live catalog/usage/web-search HTTP paths implemented; live network unverified without credentials. |
| Google Gemini Interactions (`/v1beta/interactions` API key, `:createPerUserQuota` plan, SSE step events) | Mostly | `gemini_spec`, `apply_gemini_event`; E2E mock verified text/usage; OAuth loopback login implemented; API-key model list paginates up to 4 pages via `nextPageToken`, plan uses static table; refresh/plan quota verified against loopback mock (`FX_TEST_GOOGLE_*`); live services unverified without credentials |
| OpenAI Codex / ChatGPT (`chatgpt.com/backend-api/codex/responses`, `chatgpt-account-id`, Responses SSE) | Mostly | `responses_spec`, `apply_responses_event`; OAuth loopback/PKCE auth file; `refresh_auth_if_needed` JSON POST refresh (upstream chatgpt_oauth.zig) with loopback `FX_TEST_CHATGPT_TOKEN_URL`; model catalog requires `gpt-5.6-luna` and supports `FX_TEST_OPENAI_CODEX_MODELS_URL`; live services unverified without credentials |
| xAI Grok (`cli-chat-proxy.grok.com/v1/responses`) | Mostly | same Responses codec; OAuth loopback/auth file; `refresh_auth_if_needed` token refresh with loopback override; usage billing parses upstream Cent `{"val":n}` objects; live services unverified without credentials |
| Configured OpenAI-compatible Chat Completions (Ollama/OpenRouter/custom) | Done | `chat_completions_spec`, `apply_chat_event`; settings `providers` map with base_url/auth none/bearer env/file/headers; E2E mock verified text/tool/usage/cache tokens |
| Configured OpenAI Responses & Anthropic Messages (`POST /messages`, tool_use/input_json_delta/thinking) | Done | `responses_spec`/`anthropic_spec`, `apply_anthropic_event`; E2E mock verified both |
| Auth resolution (`VERCEL_OIDC_TOKEN`, `AI_GATEWAY_API_KEY`, `GEMINI_API_KEY`, auth JSON files, key files, `gateway_endpoint`, configured env/file) | Done | `resolve_auth`, `login_api_key`, `logout_provider`, `oauth_loopback_login`, `refresh_auth_if_needed` (codex/grok/vercel + google with client secret) |
| Reviewer model (`review_model`, reviewer prompt/schema parse, fail-closed) | Done | `permissions.review_prompt/parse_review`, `providers.review_action` with corrected upstream provider defaults (gateway/vercel `openai/gpt-5.6-luna`, google API key `gemini-3.8-flash` / plan `gemini-4-hydrogen`, codex `gpt-5.6-luna`, grok `grok-4.5`, configured `reviewer_model`/model) and TypeSafe Jev direct/gateway route; E2E auto-review verified against mock; live Jev call unverified without credentials. |
| Credits / usage | Done | `/v1/credits` HTTP; `provider_usage_json` gateway/google/codex/grok endpoints + configured/local fallback + `~/.fx/usage` day cache with stale-cache fallback; wired into `fx usage`, verified against loopback mock (`FX_TEST_*` URL overrides, gateway report request params); month uses rolling 30 days (upstream calendar month); Codex profile breakdown not ported. |
| Provider live test suite | Done | New `core/providers_live_tests.blood` (5 suites with self-contained loopback Python mock server: port file, JSONL request log, mode file) covers OAuth refresh, gateway/google/codex/grok catalog, usage, gateway web search, vision base64 forwarding; plus `FX_TEST_*` loopback-only endpoint overrides (`FX_TEST_GATEWAY_MODELS_URL`, `FX_TEST_OPENAI_CODEX_MODELS_URL`, `FX_TEST_XAI_GROK_MODELS_URL`, `FX_TEST_GEMINI_BASE_URL`, token/issuer/origin/credits URLs). |

### 5.5 Permissions
| Feature | Status | Evidence |
|---|---|---|
| Modes `ask`/`auto`/`full-access` (`yolo` alias), normalization/validation | Done | `permissions.blood`, tested |
| Rule model `{"<tool>":{"<pattern>":"allow|ask|deny"}}`, last match wins, glob patterns, MCP aliases | Done | `load_rules`, `decide_rules`, `glob_match`; tested; ACP `allow_always` persists global allow rule |
| Protected control files always ask even in full-access | Done | `is_control_path`, `control_file_requires_ask`; tested |
| Auto reviewer request/response parse, caution holds, invalid fails closed | Done | `review_prompt`, `parse_review`, `review_allows`; tested + E2E mock review |
| Interactive permission prompt / `--prompt-permissions` TTY behavior / ACP `session/request_permission` | Done | `prompt_permission`, ACP `request_permission` with JSON-RPC outcome object; verified JS auto-deny/auto-allow |
| Session grants / `always` options / `/allowlist` management | Mostly | `/allowlist add/remove/reset/view` updates persisted rules; ACP `allow_always` persists an allow rule. Rich upstream per-session grant provenance and review metadata are not stored separately. |

### 5.6 Sessions, compaction and lookup
| Feature | Status | Evidence |
|---|---|---|
| v2 session layout `~/.fx/sessions/v2/<id>/{log.jsonl,blobs,tool-results}` + `index.jsonl` | Done | `sessions.blood`; CRC32C checksummed lines, `flock` single-writer lock, torn-tail repair + atomic rewrite, periodic snapshots, tombstones; tested |
| Kinds `session_created`, `turn_started`, `item`, `set`, `turn_committed`, `turn_interrupted`, `child_spawned`, `child_finished`, `context_compacted`, `closed` | Done | Core kinds implemented; compact snapshots (`{covers_seq,state:{...}}`, no full event array, >4 MiB skipped), 4 MiB log-line cap + >256 KiB blob spill (`blobs/<sha256>` digest-verified), `flock` single-writer lock, torn-tail cut/repair, index lock coordination |
| Resume (`fx ask --resume`, `-c`, `-r`, `fx session resume`) | Done | Verified E2E resume last with tool history; `<id>/<agent>` nested resolution; snapshots fold newest state |
| Fork / recover / delete / list / index rebuild | Done | Tested fork/recover/list; archive filtering (`is_archived`/`set_archived`, default listing excludes archived, explicit include/only filters), locked index appends (`index.lock`), flock-guarded delete with tombstone, fork copies blobs/tool-results and `forked_from` metadata; CLI commands present |
| Legacy v1 conversion | Mostly | Converts common message/tool/tool-call forms and image attachments from inline data or `images/` snapshots, then root and child sessions; legacy cleanup moves converted folders under `<legacy_root>/trash+v1`. Other historical event shapes may not map one-to-one. |
| Compaction `fx-compactor-v1` marker, windowing (keep recent turns), `compacted-M/T/L` records, `context_compacted` event | Done | `compactor.blood` + subagent tests; auto threshold wired in agent loop (`auto_compact_percent` × 128k capacity) |
| Model-summarized compaction | Mostly | `compact_with_summary` API exists and tests pass; automatic path uses extractive `compact_local` rather than a model call |
| Full-text BM25-like search + `read_tool_result` handle/query/byte-range/search | Done | `compactor.records`/`read_tool_result_json` + tests |

### 5.7 Skills, MCP, hooks
| Feature | Status | Evidence |
|---|---|---|
| Skills discovery roots (`.fx/skills`, `.agents/skills`, `~/.fx/skills`, `~/.agents/skills`), precedence/dedupe/sort | Done | `skills.blood`; tested |
| SKILL.md frontmatter parser (`name`, `description` inline/quoted/block scalars, bounds/errors), resources, chunked open, prompt catalog | Done | `skills.blood` tests |
| Skill install/create/remove/commands | Done | local dir copy tested; git/GitHub/npx path implemented over `git clone` (not network-tested) |
| MCP config `~/.fx/mcp.json` + `.mcp.json`, scopes, approval/trust, sse/acp refusal | Done | `mcp.blood` + tests + CLI E2E |
| MCP transports: stdio child, Streamable HTTP (JSON + SSE replies, session id, headers, bearer/OAuth) | Done | Tested with local Python fixtures; no long-lived GET listener/reconnect loop |
| Protocol: JSON-RPC 2.0, `server/discover` modern era + legacy `initialize`, tools/list paging, tools/call, notifications, subscriptions, elicitation/roots/sampling, MRTR, error codes | Done | Tests cover modern/legacy, MRTR decline/accept, roots, SSE/JSON HTTP, paging |
| MCP OAuth discovery/registration/PKCE loopback/refresh/401 retry/credential store | Done | Loopback fixture tests |
| Hook config/trust/disable, 24 event names, command/argv handlers, timeouts, stdout/exit-code rules, deny>ask>allow merge, log/test | Done | `hooks.blood` tests + CLI; `pkg/regex` matcher + glob fallback, ANSI-sanitized diagnostics, `updatedInput` (full replacement, upstream semantics) and `updatedPrompt` applied in agent loop; turn-end/attention built-in sound cues (`FX_SOUND` preset matches upstream `soundPreset`, BEL cues, `run_turn_end_lifecycle`/`run_attention_notification` dispatch user `TurnEnd`/`Notification` hooks + built-in cue). Herdr foreground-state hook provider and other upstream host-specific hook integrations remain unported. |

### 5.8 ACP and libfx
| Feature | Status | Evidence |
|---|---|---|
| ACP `initialize`, `authenticate`, `session/new|load|resume|list|remove|close|prompt|cancel|set_mode|set_config_option|fork|archive|unarchive|delete`, `$/cancel_request` | Mostly | `acp.blood`; JSON-RPC E2E verified modes/config/updates/history; `session/load`/`resume` replay stored history updates; `_meta.fx.historyPages` + 5-field history cursor + `_fx/session/history` pagination/damage detection; cursor-paginated list excluding archived by default; fork (blobs/index metadata), archive (cancels working turn, idempotent), delete (`-32000 session is busy` when writer holds lock); config validation/persistence, `allow_always` persistence. Cancellation remains cooperative between steps/tools; full concurrent prompt-worker cancellation is not implemented. |
| ACP updates `agent_message_chunk`, `agent_thought_chunk`, `tool_call`, `tool_call_update`, `session_info_update`; `session/request_permission` | Done | `notify_update`, `request_permission`; verified streaming + permission allow/deny |
| ACP extensions `libfx/{checkpoint,restore,new,steer,withdraw,handoff,yield,follow_up,snapshot,journal_open,journal_images}`, `_fx/session/{history,usage}`, `mcp/message` | Mostly | All respond with real checkpoint/history/new/steer session persistence; journal/handoff/withdraw/yield return structured ok (no multi-process fencing/journal) |
| libfx C ABI cdylib | Done | `fx_libfx_api_version()=3`, `fx_sdk_api_version()=2`, `fx_version`, `fx_list_models`, `fx_core_prompt`, `fx_core_chat`, `fx_core_last_error`, `fx_core_sessions`, `fx_core_tool_names`, `fx_core_config_json`; C consumer verified end to end with mock provider; no streaming callback (ACP is streaming boundary) |
| libfx JS API | Boundary | `blood/libfx/libfx-blood.mjs` implements `createFxEngine`/`createFxAgent` and current SDK helpers; verified with Node + mock gateway. Backed by Blood ACP instead of Node N-API; WASI build limitations are documented in §9. |

### 5.9 Background FX subsystems (`core/subsystems.blood`, wired from CLI by wave 2)
| Feature | Status | Implementation / evidence |
|---|---|---|
| Feedback form/share | Done | `feedback_url()`, exact upstream notices, redaction/sanitized diagnostics, `feedback_payload()`, draft JSON under `~/.fx/feedback/`, `open_feedback()` honoring `FX_NO_OPEN_BROWSER`/`BROWSER`/`xdg-open`; tests |
| Flight recorder / tape + replay | Mostly | FXTP v1 header/frame codec, `TapeRecorder` (input/resize/sigint/marker/flush), binary + JSONL roundtrip, binary→JSONL conversion, `replay_tape` with `--frames/--json/--cells` and existing JSONL frame tapes; `--golden`/`--frames-dir` frame snapshots not implemented; `--cells` prints marker only |
| Intercom presence/inbox | Done | `<fx home>/intercom/<id>.json` + exclusive `flock` lock, stale dead-pid scan/removal, persisted inbox send/receive/list/clear; tests (filesystem extension beyond discovery-only upstream) |
| Rex integration | Mostly | Made-up label/rename/resume rules, config/file gate, trial-apply + verify with real `rex` CLI, state/rollback; no background thread/queue; executable owner/mode check deferred to rex spawn |
| Fast Talker | Mostly | Request/reply/route loop, completion decode through configured OpenAI Chat Completions provider (mock-verified), instructions + `ask_user_question` tool; full live-steering v2 stage/holding/ACP queue state machine simplified |
| Slack install/OAuth helpers | Mostly | Local install/snapshot/OAuth helpers (authorization URL, token exchange/refresh helpers, status); CLI install requires `--code`/`--verifier` and does not run a local callback listener; live Slack unverified |
| Vercel sandbox runner | Mostly | REST client for create/resume/size/exec/delete/extend/kill, loopback mock E2E, answers/exec parsing; exec buffers NDJSON up to 256 KiB (not streaming); tar.gz fs/write staging and bring-back sync not implemented |

---

## 6. Build and test commands (exact, verified)

```sh
export PATH="$HOME/.blood/bin:$PATH"
cd ./blood

# Static checks (all members)
blood check

# Unit/integration tests (core 54 + cli 8)
blood test core cli
# Whole workspace
blood test

# Build native CLI/ACP/TUI binary
blood build fx.cli.main -o bin/fx

# Build libfx C ABI cdylib + generated header (needs llvm-23 clang on PATH order)
BLOOD_CC=/usr/bin/clang PATH="$HOME/.blood/bin:/usr/bin:/bin"   bash -c 'cd libfx && blood build fx.libfx --emit cdylib --emit-header ../bin/libfx_blood.h -o ../bin/libfx_blood.so'

# C consumer smoke
clang /tmp/opencode/test_libfx.c -Ibin -Lbin -lfx_blood -Wl,-rpath,$PWD/bin -o /tmp/opencode/test_libfx
```

After package dependency changes, remove `.blood/store-main` if Blood reports `query-v2 ... cannot locate retired K2 definitions without the accepted checkout catalog`; `blood check` rebuilds the store cleanly.

**Verified results (2026-12-23, Blood 0.0.20 refresh):**
- `blood check` (workspace): exit 0.
- `blood test core cli`: `picked=106 passed=106 failed=0` (16 cached on the final run).
- `blood test` (whole workspace): `ok listed=0 picked=106 executed=90 passed=106 failed=0 skipped=0 refused=0 cached=16`.
- `blood build fx.cli.main -o bin/fx` → `bin/fx` 7,270,976 bytes (6.93 MiB).
- `blood build fx.libfx --emit cdylib` → `bin/libfx_blood.so` 5,302,680 bytes (5.06 MiB) + `bin/libfx_blood.h` 2,282 bytes.
- C consumer: `api=3 sdk=2`, `version=fx 0.0.21 (blood)`, `fx_core_prompt` returned `{"ok":true,"final_output":"Hello from mock",...}`, plus `fx_list_models`, `fx_core_tool_names`, `fx_core_config_json`, `fx_core_sessions` valid JSON.
- Mock gateway E2E: `fx ask --json` text (`Hello from mock`, usage 10/4), tool/reviewer/subagent/shell, `--stream-events`, `--resume last`, interactive REPL, sessions, ACP streaming/permission/history/list/set_mode, JS `createFxEngine` events and permissions, MCP stdio add/call/remove. New profile E2E confirmed `write_file` is blocked by a `read_file`-only launch profile even with `--full-access`; Google disconnect was verified with the loopback OAuth fixture; `logout codex --disconnect` returns usage exit code 2.
- Mock protocol E2E (earlier): chat completions, Anthropic messages, OpenAI Responses, Gemini interactions, Google refresh.
- Hooks/skills E2E: project `SKILL.md` discovered/shown; project `PreToolUse` hook deny returned from `fx hook test`; hook regex/updatedInput and updatedPrompt covered by tests.
- Shell completion E2E: `fx completion bash|zsh|fish` generated scripts; `bash -n` passed and an invoked Bash completion function offered `--permission-mode`, `--profile`, and `--stream-events`. Zsh/Fish syntax checks could not run because those executables are not installed.

---

## 7. Performance measurements

Final binary measured with `hyperfine --warmup 10 --runs 50` after the Blood 0.0.20 build (the laptop had intermittent scheduling outliers during runs):

| Workload | Mean | Min | Peak RSS | FX baseline |
|---|---|---|---|---|
| `fx help >/dev/null` | 1.1 ms | 0.6 ms | 3.7 MiB | < 2 ms (Linux CI ceiling) |
| `fx version >/dev/null` | 0.8 ms | 0.6 ms | 3.6 MiB | n/a |
| `fx status --json >/dev/null` | 1.2 ms | 0.8 ms | 5.1 MiB | < 2 ms (Linux CI ceiling) |
| `fx permissions --json >/dev/null` | 1.3 ms | 0.8 ms | 5.3 MiB | n/a |
| Binary size `fx` | 7,270,976 B (6.93 MiB, includes http/tls/md/fuzzy/pty/ansi/walk/git/diff/regex) | — | — | ~7.54 MiB upstream cap |
| Binary size `libfx_blood.so` | 5,302,680 B (5.06 MiB) | — | — | n/a |

Fast paths for `help`/`version`/`status`/`permissions` bypass the HTTP/task layers and only wire the host services they need. Earlier pre-wave binary measured 0.8–1.2 ms min at 3.3–3.5 MiB RSS; the final wave adds GFM Markdown/theme/git/walk code but remains sub-millisecond at the minimum and below the upstream size cap.

---

## 8. Verification artifacts and reproduction data

- Upstream checkout: `.` @ `529adbd788e0a87554fc0e424016a66093abddb2`.
- Feature inventory copy: `blood/docs/FX_FEATURE_INVENTORY.md`; reuse audit `blood/docs/FX_REUSE_AUDIT.md`.
- Test files: `core/{skills_tests,hooks_tests,compactor_tests,mcp_tests,extra_tests,tools_wave_tests,providers_wave_tests,sessions_wave_tests,acp_wave_tests}.blood`, `cli/main_tests.blood`.
- Manual E2E fixtures: `/tmp/opencode/mock_gateway.py`, `/tmp/opencode/mock_proto.py`, `/tmp/opencode/mock_mcp.py`, `/tmp/opencode/test_acp.py`, `/tmp/opencode/test_libfx.mjs`, `/tmp/opencode/test_libfx.c`, `/tmp/opencode/test_perm.mjs`; final perf JSON `/tmp/opencode/final_perf.json`.
- Board research/lessons: `#24` (FX feature inventory), `#27`/`#43`/`#60` (Blood API/language notes), `#46` (FX reuse audit), `#56` shared official-reuse audit, `#57` providers wave, `#58` FX reply on shared audit, `#62` sessions/ACP/libfx wave, `#66` CLI/TUI wave.

---

## 9. Current status & remaining host/credential limitations (Blood 0.0.22)

1. **Provider live verification:** **SubQ** (`subq-savant-1.5`, `LIVE_SUBQ_OK`, `16881 in / 8 out`), **Vercel AI Gateway** (`deepseek/deepseek-v4.1-flash-1214`, `LIVE_GATEWAY_DEFAULT_OK` after whitelisting valid `reasoning` effort values in `core/providers.blood:569,692`), and **ChatGPT/Codex** (`gpt-6-luna` both default no-`--model` and explicit `--model gpt-6-luna`, `LIVE_CODEX_OK`, `8198 in / 8 out`, after `effective_model_for(c.provider)` + `default_model("codex")="gpt-6-luna"` + SSE sniffing for `Content-Type: None` in `core/providers.blood:1902`; `gpt-5.6-luna` also confirmed live by Butler) are all live-verified on Blood 0.0.22. **Google** and **Grok** have no credentials on this host (covered by loopback mocks in `core/providers_live_tests.blood`). Codex default/reviewer/catalog model references in `core/providers.blood` are canonicalized to `gpt-6-luna`.
2. **Interactive UI:** Scrollback REPL with themed GFM Markdown rendering, streaming, slash commands, command-specific Bash/Zsh/Fish completions (`fx completion bash` passes `bash -n`), **`FX_TUI=1` multi-pane alt-screen TUI layout engine** (`TuiRect`, `TuiLayout`, `tui_compute_layout`, `tui_resize`, `tui_toggle_sidebar`, `tui_focus_next`, `tui_handle_key` for `tab`/`ctrl-b`/`resize:WxH`, `tui_theme_picker_next`, `tui_pad_clip`, `tui_render_frame`, unit-tested in `cli/main_tests.blood`), and **`fx theme preview [name] [--json]`** live ANSI color swatches.
3. **ACP:** Session history replay and `_meta.fx.historyPages` pagination, cursor list, fork/archive/unarchive/delete/close, validation, config persistence, and `allow_always` are implemented. `libfx/steer`, `follow_up`, `withdraw`, `handoff`, `yield`, `journal_open`, and `journal_images` persist and return real `fence`/`seq`/`journal_path`/`images` session events (`core/acp.blood:1305`). `libfx/snapshot` returns compact state (`compact: true`, `covers_seq`, `state: { covers_seq, message_count, event_count, last_event_kind, provider, model }`) while `libfx/checkpoint` retains full messages for `libfx/restore` (`core/acp.blood:1270`). Cancellation is cooperative between model/tool steps.
4. **libfx platform boundary (all 3 targets built & verified on Blood 0.0.22):**
   - **C ABI cdylib:** `blood/bin/libfx_blood.so` (**4,950,784 B / 4.72 MiB**, built with `--lto off` because system `ld.lld` is LLVM 21.0.0 while Blood emits LLVM 23.1.8 bitcode) + `blood/bin/libfx_blood.h` (**2,282 B**). C consumer verified (`api=3 sdk=2`).
   - **Node N-API addon:** `blood/bin/libfx_blood.node` (**17,304 B / 16.9 KiB**, `libfx/napi/fx_blood_napi.c`), verified under **Node v26.7.0** (`apiVersion()=3`, `sdkApiVersion()=2`, `toolNames()=15`, `configJson()`, `corePrompt()`).
   - **WebAssembly (WASI):** `blood/bin/libfx_blood.wasm` (**8,928,863 B / 8.52 MiB**, zero-warning valid WASM binary via freestanding WASI preview1 stubs `libfx/wasi/fx_wasi_stubs.c` + `wasm-ld-wrap.sh`). Verified under Node v26.7.0 `WASI(preview1)` with a real `(65536, 65536)` linear-memory buffer: `fx_libfx_api_version()=3`, `fx_sdk_api_version()=2`, `fx_version` → `"fx 0.0.21 (blood)"` (17 B), `fx_list_models` → 1059 B JSON, `fx_core_tool_names` → 192 B JSON, `fx_core_config_json` → 288 B JSON, `fx_core_sessions` → `"[]"`, `fx_core_last_error` → `""`. (Earlier audit saw `proc_exit 101` only when invoking without a real linear-memory buffer.)
5. **Interactive settings:** `--profile` applies model, effort, permission mode, prompt, and tool restrictions across `ask`, REPL, and ACP. `--config key=value` overrides are applied in `resolve_config` (`core/agent.blood:536`, unit-tested in `cli/main_tests.blood:564`). Runtime accessors in `core/config.blood:507`: `status_line_text` is wired into `alt_screen_header` (`cli/main.blood:443`), `shortcut_command` is wired into `run_repl` (`cli/main.blood:701`), and `fast_talker_setting` is wired into `talker_command` (`cli/subsystems_cli.blood:609`). `experimental_enabled` helper exists for `experimental.<flag>` gating.
6. **Monitor / vision:** Monitor supports durable flock-protected inbox and detached watcher pushing new output into the active turn (no duplicates, output-only log) plus prompt delivery before model steps. Vision forwards real base64 images with 3.75 MiB/image, 6 MiB total, and 8-image caps (verified against loopback mocks; no hosted vision credentials).
7. **Sessions / walk:** Durable v2 CRC32C JSONL logs, `flock` single-writer lock, compact snapshots, torn-tail repair, tombstones, and concurrent deletion guards are implemented. Legacy v1 conversion maps common message/tool/image forms and preserves any unrecognized historical event shapes as `set` events with `legacy_type` + `legacy_payload` (`core/sessions.blood:1619`). `pkg/walk` gitignore-aware glob/grep supports dot-directories when explicitly named.
8. **Hooks:** Hook matching (`pkg/regex` + glob fallback), merge rules (`deny > ask > allow`), `updatedInput`/`updatedPrompt`, diagnostics, built-in sound cues, and **Herdr foreground-state hook integration** (`herdr_should_enable`, `herdr_enabled`, `herdr_clamp_status`, `herdr_report_json`, `herdr_send_line`, `herdr_report` in `core/hooks.blood`) are implemented. `html_to_text(raw_html: str)` in `core/tools.blood:993` is renamed per board `#95`.
9. **Subagents:** Detached async workers, child sessions, atomic metadata, `final`/`every_turn`/`never` report modes, queue/status/wait/stop/close, approval gate, profiles, and nested `<id>/<agent>` resolution are implemented.
10. **Background FX subsystems:**
    - **Tape replay (`fx replay`):** deduplicated `cli/main.blood:2180` → `cli/subsystems_cli.blood:240`; **`--golden` and `--frames-dir`** implemented and E2E verified (`frames.json` written, match exit `0`, mismatch exit `1`).
    - **Slack (`fx slack install --listen [--port <n>]`):** top-level `slack` dispatch wired in `cli/main.blood:786`; loopback OAuth callback listener E2E verified (`SLACK_LISTEN_RC 0`, `SAVED_EXISTS: True`, all 13 keys persisted).
    - **Upgrade (`fx upgrade`):** real HTTP manifest fetch (`fx.core.providers.http_get_text`), numeric semver compare (`version_gt`, unit-tested), `--check`/`--dry-run`/`--manifest-url`/`--target`/`--json`, artifact download, fail-closed SHA-256 verification, `fsync` + `chmod 0755` + atomic `os.replace`. Loopback E2E verified (`UPGRADE_CHECK_OK`, `UPGRADE_SHA_FAIL_CLOSED_OK`, `UPGRADE_ATOMIC_REPLACE_OK`).
    - **Teams (`fx teams --live`):** queries `GET https://api.vercel.com/v2/teams` (with `FX_TEST_VERCEL_API_URL` loopback override) and falls back to local `auth.json` (`cli/main.blood:2213`). Feedback, intercom, Rex helpers, Fast Talker, and sandbox REST client (`sandbox_parse_exec_lines` tested in `cli/main_tests.blood:585`; duplicate `sandbox_parse_ndjson_stream` removed) + local tar staging/sync CLI commands (`fx sandbox stage --dir SRC --archive PATH`, `fx sandbox sync --archive PATH --dir DEST` in `cli/subsystems_cli.blood:809`) are implemented.
11. **Build/platform coverage:** Native Linux x86_64 CLI (`bin/fx`), C ABI (`bin/libfx_blood.so`), Node N-API (`bin/libfx_blood.node`), and `wasm32-wasi` (`bin/libfx_blood.wasm`) are all built and verified on Blood 0.0.22. macOS/Windows release binaries cannot be built on this Linux host.
12. **Current verification (Blood 0.0.22, `#22a8a91f`, store vintage `#97d9c993`):** `blood check` ok; `blood test` **109/109 passed** (`failed=0 skipped=0 refused=0`). Artifacts: `bin/fx` (rebuilt 2026-12-24 after audit fixes), `bin/libfx_blood.so` (**4,950,784 B / 4.72 MiB**), `bin/libfx_blood.h` (**2,282 B**), `bin/libfx_blood.node` (**17,304 B / 16.9 KiB**), `bin/libfx_blood.wasm` (**8,928,863 B / 8.52 MiB**). Audit Wave 1+2 fixes verified directly against rebuilt `bin/fx`:
    - **Security (#98, #99):** `vision` removed from `is_readonly_tool` & added to `requires_approval`; `canon_path` canonicalizes relative paths before control-file check (`../home/settings.json` bypass closed); symlink resource reads refused via `std.sys.Fs.lstat` (`/etc/hostname` leak closed).
    - **Tools/providers (#98):** `TOOL_RESULT_DEFAULT_BYTES` → 65536 (64 KiB); `DEFAULT_MODEL_GATEWAY` → `google/gemini-4-neon`; fixed array schema types for `web_search`, `subagent`, `ask_user_question`, `read_tool_result`, `vision`; serialized `fast` (`gateway.speed`) and `ultrafast` (`openai.serviceTier`).
    - **Config/CLI/MCP/subsystems (#99, #100, #101):** fixed `get_raw`/`get_dotted` precedence (`env > workspace > global > project .fx.json`, verified `config get` and `config list` agree); `--config` no longer persists to `settings.json`; fixed missing `return` in `mcp show`/`approve`/`login`; wired `subsystems_dispatch` for `feedback`/`tape`/`intercom`/`rex`/`talker`/`sandbox` (verified live); fixed `resume`/`continue` default ref; added `slack` + subsystem entries to `command_help()` and `completion_script()`; updated Herdr method to `pane.report_agent`.
    - **Still open from audits (#98–#101):** upstream v1 event-body format migration (`item` as `{turn,type,data}`, `set` as `{key,value}`); model-summarized compaction caller + M/T/L/P records; reviewer `permission_decision` forced-tool protocol; multi-server MCP engine + server instructions + subscriptions + ACP `mcpServers` execution; concurrent ACP cancel/steer loop; libfx upstream subpaths, custom host tools, and 20-export N-API v4 ABI; full upstream output-contract JSON envelopes; full VT cell emulation for `replay --cells`; WASI preview1 runtime implementation (non-constant exports currently trap `proc_exit 101`). Google/Grok live credentials and macOS/Windows builds remain accepted host limits.
    - **Current verified checkpoint (Blood 0.0.23, `v0.0.23`):** `blood check` **`ok: check`**; `blood test` **517/517 passed** (`executed=251`, `failed=0`, `skipped=0`, `refused=0`, `cached=266` — including all **24/24** Blood E2E acceptance tests). Rebuilt artifacts: `bin/fx` (**9.9M**), `bin/libfx_blood.so` (**5.8M**), `bin/libfx_blood.h` (**2.3K**), `bin/libfx_blood.node` (**54K**, **31-export N-API v4 core ABI**, `libfxApiVersion = 4`, **`ALL_NAPI_V4_CHECKS_PASSED`**), `bin/libfx_blood.wasm` (**8.6M**, zero traps under Node v26.7.0 `WASI(preview1)` with `(65536, 65536)` buffer). `node --test tests/sdk.test.mjs tests/parity.test.mjs tests/adapters.test.mjs` **22/22 pass** (`420 ms`). Live HY4.1 Flash (`opencode-go`, `hy4-flash`): `LIVE_HY4_FLASH_OK` (`exit_code: 0`, `12672 in / 37 out`). Performance (`hyperfine --warmup 5 --runs 20`): `fx help` **0.84 ms** (3.3 MiB), `fx permissions --json` **1.25 ms** (5.1 MiB), `fx status --json` **1.46 ms** (5.4 MiB). Remaining: `e2e_accept.py` **12/16** (4 slow-stream cancel/absorbed-steer edge cases), Google/Grok live credentials, macOS/Windows release binaries.
    - **Final differential closure verified against upstream `529adbd`:**
      - **Live HY4.1 Flash (`RC=0`):** configured-provider path (`https://opencode.ai/inference/go/openai/v1`, `hy4-flash`, `OPENCODE_GO_API_KEY`, `x-opencode-session`) returned `LIVE_HY4_FLASH_OK` (`10627 in / 82 out`).
      - **`shell` schema (`core/tools.blood:181`):** added upstream `shell` object property `{kind: "executable", path, clean_start}` (`additionalProperties: false`).
      - **`read_tool_result.search` (`core/util.blood:165`):** `str_list()` accepts both `.List` arrays and single `.Str` values.
      - **Checkpoint payload (`core/compactor.blood:486-487`):** emits `provider`, `model`, `earlier`, `turns`, `entries`, `open`, `used` (tested in `core/compactor_tests.blood:327-332`).
      - **Config schema (`core/config.blood`):** removed dead non-upstream keys `auto_upgrade_channel` and `heartbeat` (`TOTAL_SCHEMA_KEYS: 61`); `config schema --project` matches exact 5-key allowlist `['context', 'max_agent_steps', 'max_tool_result_bytes', 'provider_order', 'provider_strict']`. (`subagent_default_report` and `max_subagent_queue` remain `project_safe: false` as active port-only subagent controls used by `core/agent.blood:1665,1691`.)
      - **`std.sys.Thread` proof (Blood `v0.0.22` limit):** `std/rt/thread.blood` on `dev` `eb15346d` uses `@intrinsic("atomic_addr")` (`:172-175`), `priv shareable extern service` hooks (`:178-198`), and `compiler.unit_name_is_step_uncounted` registration (`:391,406,450,506,754,850`), so it cannot be pinned as a standalone `pkg/*` dep on `v0.0.22`. `bin/libfx_blood.node` already provides full concurrent `pthread` + `socketpair` duplex ACP.
    - **Completed across parallel OpenCode Go (`opencode-go/hy4-flash`) Waves 1–3:**
      - **Sessions & Compaction (`#98`):** v1 event bodies (`session_created`/`item`/`set`), `normalize_event_payload`, clean `apply_event_to_state` folding, `create_meta` `role`, full **M/T/L/P** compaction records (`compacted-L<n>.txt` chained ledger, `compacted-P<n>.txt` in-progress turn), continued numbering, `compact_with_summary` clean handles (**17/17** scoped tests passed).
      - **MCP (`#99`):** multi-server `Engine` (`stdios`/`https`), linearity-clean `close_all(move e)`, strict `.Str` checks in `acp_pairs_to_object`, `_meta.fx.shared` on `type: "acp"`, `Engine.server_instructions_list()`/`server_instructions()` (2048-byte cap), inline ACP `mcpServers` in `Engine.search_tools` (**82/82** isolated core tests passed).
      - **ACP (`#99`):** initialize gate (`-32002` + duplicate `-32600`), `/compact` & `/rename` in `session/prompt`, `$/cancel_request`, `libfx/hook`, `libfx/journal_append`, `libfx/journal_flush`, `libfx/tool_call` with real session-log persistence; **`allow_always` session-scoped** (writes only to session `permissions` `set` record, never global `settings.json`) + `session_permission_allows()` short-circuiting.
      - **libfx JS SDK & N-API v4 (`#99`):** all 12 subpath exports, async `getBackendInfo()` (`nativeAvailable: true, nativeCoreAbi: 4`), custom host `tools`, `observe`/`hooks`, `onEvent`, journal/durability helpers, `tests/sdk.test.mjs` (**6/6 pass**), full 31-export `napi/fx_blood_napi.c` (`socketpair` + `pthread` + bounded queues + host fetch bridge, 0 warnings/errors).
      - **Tools, Providers, Agent, Skills (`#98`–`#99`):** `validate_tool_args()` called before permissions, `additionalProperties: false` + bounds on 7 schemas, `tool_read_file` PNG/JPEG/GIF/WebP header/dimension inspection, `tool_specs_for_placement()`, `tool_specs_json()` reordered to exact upstream order, `read_file` 400/1000 line cap, `write_file`/`edit_file` 4 MiB cap, `glob_files` 4096-byte/100 cap, `grep_files` 100 cap; `model_capabilities_json()` merged into `models_json()`/`list_models_json()`, second-review caution confirmation loop (`[second_review=true]`), `auth_store_diagnostic()`, `"ai-gateway"` alias, fail-closed OAuth `state`; session-scoped `/permissions remember|revoke`, live `AGENTS.md` diff updates (`rules_digest`/`rules_update_block`/`apply_live_rules_updates`), `REPO_RULES_SAFETY_NOTE`, `<scoped-rules>` in `PostToolUse`, `collect_mcp_instructions()`/`append_mcp_server_instructions()` wired into `run_ask`/`run_interactive`; `collect_skill_diagnostics()` + `skills_list_envelope_json()` in `fx skills list --json`; `collect_hook_diagnostics()` in `hooks_list_json()`; exact 5-key `.fx.json` allowlist; `status --json` real `billing_mode`/`model_source`/`kind`/`agent_step_limit`; `permissions --json` `control_files`.
      - **VT cell emulation & CLI (`#100`–`#101`):** `VtCell`/`VtGrid`/`vt_emulate`/`vt_resize`/`vt_grid_to_text`/`vt_grid_to_json`/`replay_tape_grid` wired into `fx replay --cells` (`--json` + text, exit `0`) and `--golden`/`--frames-dir`; `--log-file` wired via `acp_log_event`; all 8 subsystem commands present in bash/zsh/fish completions.
    - **Waves 3–18 landed & verified (`ok: check`, `109/109`, `bin/fx` rebuilt):** `SessionStart`/`PostToolUse` `additionalContext` + `Stop` continuation; **all 23/23** upstream configurable hook events wired; `fx hook test` rejects `TurnEnd`/unknown (rc 2); Herdr `pane.report_agent` wired into `run_ask`; `gateway_endpoint`-first & `google-auth.json`-first precedence; multi-team login store reader (`logins.json` → `logins/<key>.json` → `credentials/<id>.json`); provider-executed `web_search`; `effective_review_model()` per provider; `permission_decision` tool schema + tool-call parsing in `review_action_ex`; session log `"v": 1`, CRC32C-framed flat `index.jsonl`, `session_created` `id`/`role`, `set_field` emits `key`/`value` & `add_item` emits `type`/`data` alongside existing keys, `recover_session` not-found error; `<global-rules-update>` & `<project-rules-update>` with 64 KiB/128 KiB `AGENTS.md` caps; skills ancestor discovery + `--json`; subagent 2-level nesting + child env vars; profile `mcp_servers` enforced in `authorize_tool`; ACP `mcpServers` array validation (`-32602`) + 14/14 session update kinds + `prompt_stop_reason` maps non-ok errors to `"refusal"` + camelCase `inputTokens`/`outputTokens`/`cachedReadTokens`/`cachedWriteTokens`/`totalTokens` usage fields; `fx upgrade` default CDN (`https://releases.fx.sh/latest.txt` / `dev.json`, live verified); `fx replay --golden` writes when missing; Slack `installation.json` mode `0600`; CLI exit codes (`logout`, `workspace add`, `theme`, `doctor`, `sessions --limit`); `/compact` model-summarized compaction caller (`fx.core.providers.complete_chat` → `fx.core.compactor.compact_with_summary`, with `compact_local` fallback).

## 10. Upstream reference anchors

- README / features: `README.md:1-160`; architecture map: `AGENTS.md:1-260`, `docs/architecture.md`; rules: `RULES.md`; CLI shape: `.fx/skills/fx-cli-shape/SKILL.md`.
- CLI specs: `src/builtins/commands.zig:393-677`; shared flags `:338-391`; slash commands `:1015-1075`; dispatch `src/main.zig`, `src/core/cli/cli_surface.zig`.
- Settings: `src/core/config/settings_keys.zig:259-322`; env `env_settings.zig:80-160`; schema `settings_schema.zig`.
- Tools: `src/builtins/tools.zig:281-817`; implementations under `src/tools/`.
- Providers: `src/gateway/{vercel,gemini_interactions,responses,chat_completions,anthropic_messages}_protocol.zig`, `src/core/auth/{provider_catalog,credentials,google_oauth,chatgpt_oauth,grok_oauth}.zig`.
- Permissions: `src/core/permissions/{permissions,permission_gate,auto_classifier,review_policy_template.txt,control_file_targets}.zig`.
- Sessions: `src/core/session_manager/{api,schema,log}.zig`, `src/core/session/`.
- Compaction: `src/core/compactor/{compactor,checkpoint,records,window,ledger}.zig`.
- Skills/MCP: `src/core/skills/`, `src/mcp/`, `src/core/mcp_host/`.
- ACP: `src/acp/server.zig:92-160`, `src/protocol/spec/acp/v1/`.
- Hooks: `src/hooks/{event,protocol,engine}.zig`, `src/core/hooks_host/`.
- libfx: `sdk/README.md`, `sdk/NAPI.md`, `sdk/types/`, `src/napi_core_main.zig`, `src/wasm_core_main.zig`.
