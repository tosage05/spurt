# FX → Blood port

Complete Blood 0.0.19 port of [FX by Vercel Labs](https://github.com/vercel-labs/fx) (v0.0.21, commit `529adbd788e0a87554fc0e424016a66093abddb2`). See `../BLOOD_PORT.md` for the full sourced feature inventory, per-feature status, verification evidence and performance numbers.

## Layout
- `core/` (`fx.core`): settings, sessions, permissions, skills, hooks, compaction/search, MCP engine, providers, built-in tools, agent loop, subagents, interactive slash commands, ACP v1 server, and 35 Blood tests.
- `cli/` (`fx.cli`): the single native `fx` binary (CLI, interactive scrollback agent, ACP server, hidden PTY helper).
- `libfx/` (`fx.libfx`): C ABI cdylib (`fx_libfx_api_version`, `fx_core_prompt`, `fx_list_models`, ...), generated header, and a JavaScript API module over the Blood ACP core.
- `bin/`: built artifacts `fx`, `libfx_blood.so`, `libfx_blood.h`.

## Build
```sh
export PATH="$HOME/.blood/bin:$PATH"
cd ./blood
blood check
blood test core
blood build fx.cli.main -o bin/fx
BLOOD_CC=/usr/bin/clang PATH="$HOME/.blood/bin:/usr/bin:/bin" \
  bash -c 'cd libfx && blood build fx.libfx --emit cdylib --emit-header ../bin/libfx_blood.h -o ../bin/libfx_blood.so'
```

## Use
```sh
./bin/fx help
./bin/fx ask "summarize this repository"
./bin/fx ask --json "list the failing tests" | jq -r .final_output
./bin/fx acp
./bin/fx login vercel --api-key
./bin/fx config set provider google
./bin/fx doctor --all
```

JavaScript (canonical Blood boundary: drives `fx acp`):
```js
import { createFxEngine } from "./libfx/libfx-blood.mjs";
const eng = await createFxEngine({ workspace: process.cwd() });
const turn = eng.prompt("Explain this repo");
for await (const ev of turn) if (ev.type === "text_delta") process.stdout.write(ev.delta);
console.log(await turn.result);
await eng.close();
```

Packages reused (all active): `pkg/http` + `pkg/http.tls` (client/streaming/SSE/TLS), `pkg/pty` (real PTY shell sessions, CLI), `pkg/md` (GFM Markdown event bridge to themed ANSI), `pkg/fuzzy` (toolbox search), `pkg/walk` (gitignore-aware glob/grep), `pkg/git` + `pkg/diff` (read-only local Git summaries), `pkg/ansi` (terminal sanitization), `pkg/regex` (hook matcher/monitor until), plus `std` JSON/crypto/encoding/process/CLI/tasks. Unused `bsqlite`, `jsonrpc`, `tui` were removed after the reuse audit.
