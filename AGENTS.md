# AGENTS.md

Every mod must work in Claude Desktop on Windows via WSL, not only in a terminal session. Desktop draws fewer render slots than the terminal; what each slot does there is in [`docs/desktop-slots.md`](docs/desktop-slots.md). Read it before placing anything in the UI.

Develop from the worktree. `CLAUDE_CODE_PLUGIN_DIRS` in `~/.claude/settings.json` is a colon-separated list that holds other mods too: set only this mod's entry to `<worktree>/mods/<mod>`, keep the rest, and start a session. When you create, split, merge or remove the mod's worktree, move its entry in the same piece of work (for a stack, to the top branch; once merged, remove it), then check the `Path` under `<mod>@inline` in `claude plugin list`. The engine writes `.claude-plugin/types/` there (gitignored), which `tsc` needs. A copy under `~/.claude/dev-mods/` drifts from the repo; edit the worktree only.

Before a PR run `scripts/check.sh`: validate, test, and tsc for every mod. CI runs the same script.
