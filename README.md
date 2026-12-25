# Spurt

Spurt is the [Blood](https://blood-lang.org) port of [FX](https://github.com/vercel-labs/fx) by Vercel Labs — a one-to-one port of the FX coding agent from Zig to Blood. It is FX in Blood, and a base to build on.

- Source: `blood/` (`core`, `cli`, `libfx`), pinned to the latest Blood toolchain in `blood/workspace.blood` and `blood/package.lock`.
- Port plan, feature inventory, parity status, and evidence: [BLOOD_PORT.md](BLOOD_PORT.md).
- Site: https://spurt.bloodpkgs.org
- Upstream: https://github.com/vercel-labs/fx (Apache-2.0)

## Build

```sh
cd blood
blood build fx.cli.main -o bin/fx
```

Released binaries and `libfx` artifacts are attached to the GitHub Releases of this repository.
