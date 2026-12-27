# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Commands

```bash
scripts/check.sh                                          # every mod and theme: validate, test, tsc, bundled script tests
claude plugin validate mods/<mod>                         # manifest, hooks, declared state
claude plugin test mods/<mod>                             # all of one mod's tests
npx -y -p typescript tsc -p mods/<mod>                    # types; run check.sh once first (below)
claude plugin test mods/<mod> 2>&1 | grep -A8 '^(fail)'   # only the failures
```

- The runner takes a mod folder, never a file, and has no name filter or `test.only`. To work on one test, read its line in the output.
- **CI does not type-check.** `check.sh` runs `tsc` only where `.claude-plugin/types/` exists. That folder is gitignored, so CI skips it and stays green on a type error. A new worktree has none either: load the mod in a session once, or copy the folder from another checkout of the same mod. Then run `check.sh`.
- **Every mod commits its `tsconfig.json`.** Claude Code writes one into a mod folder that lacks it the first time a session loads it, and the verify-mods harness's `doctor` reads that as the mod changing after launch. Give a new mod the same file (`{"extends": "./.claude-plugin/types/tsconfig.json"}`); `check.sh` fails without it.
- `check.sh` skips `mod-divider`, whose tests fail on Claude Code 2.1.323 and later ([#10](https://github.com/z0rd0n88/claude-mod-ity/issues/10)).

## Architecture

Each folder in `mods/` and `themes/` is a separate plugin with its own version, and `.claude-plugin/marketplace.json` lists them all. There is no build step, `package.json` or shared code. The engine loads the TypeScript in `hooks/` directly, and `claude-code` is a module the engine provides, not an npm package.

`hooks/hooks.json` names the module, `hooks/register.tsx`, which exports `register(on, options)`. Everything a mod does hangs off hooks there:

- **Hooks wrap each other.** A hook gets `($, e, next)`, and `next(e)` runs the mods below it and then the engine. In a render slot that several mods share (`AbovePrompt`, `SessionMode`), skipping `next` erases the other mods' output.
- **`$` reaches the outside**: `$.ui`, `$.prompt.submit`, `$.process.run`, `$.fs`, `$.env`. In tests, `on(...)` answers those calls in the engine's place, and an unanswered one fails.
- **State lives in atoms.** Every atom key must also be declared in the mod's `types/index.d.ts` under `PluginState`, or `validate` refuses the mod.
- **A theme is a mod** that calls `$.theme.set` at `session.start` and draws an SVG backdrop. Only Claude Desktop draws it, and only one theme can be active.

`make-colors.js` is copied into both themes on purpose, since plugins cannot import from each other. Change both copies together. It is generated: never edit it.

## Releasing

`claude plugin update` compares version numbers, so a merged fix reaches nobody until that mod's `.claude-plugin/plugin.json` version goes up. Bump it in the same PR. Commits and PR titles name the mod, and the version when it changes: `fix(y2chaos): … (0.9.1)`.
