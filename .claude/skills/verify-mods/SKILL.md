---
name: verify-mods
description: Runs a claude-mod-ity mod in a real, separate terminal Claude Code session, presses its buttons and keeps proof. Use after changing a mod here, before its PR, or when a mod draws nothing.
---

# Verify a claude-mod-ity mod

**Author: z0rd0n88.**

`scripts/check.sh` runs each mod against a fake engine. This skill runs it in the real one: an interactive `claude` in a tmux server of its own, with only the mods you name loaded.

It covers the **terminal**. Claude Desktop is a second surface this harness cannot see; what only Desktop shows is under [Desktop](#desktop).

All commands go through one helper. Run it from the repo root:

```bash
H=.claude/skills/verify-mods/scripts/mod-session.sh
```

`$H` with no arguments lists its commands. Needs `tmux`, `python3` and a signed-in `claude`. Each session makes a few small Haiku calls on the user's account, so ask the user before the first `launch` in a conversation.

After changing the helper, run its offline tests, which use a fake `claude`: `bash .claude/skills/verify-mods/scripts/tests/run.sh`.

## Launch

```bash
$H launch mods/next-action-hero
```

It prints `ready: run=… session=… evidence=…` once the prompt is up, about 5 seconds. Name several folders to load several mods. To test a branch, pass the mod folder of its worktree.

- `VERIFY_FULLSCREEN=1 $H launch …` starts the fullscreen interface. Mouse clicks work only there.
- `VERIFY_RUN=<name>` names the run. Two runs with different names can be up at once: each has its own tmux socket, session and evidence folder. Set it on every command of that run.
- The session gets only `HOME`, `PATH`, `USER`, `LANG`, `TERM`, `CLAUDE_CONFIG_DIR` if set, and `GH_TOKEN` only when the one mod loaded is this checkout's own `mods/github-panel` (run the helper from the same checkout as that mod). Its transcript records `entrypoint: cli`.
- It loads no user settings: no user hooks, installed plugins or permission rules, deny rules included.
- It runs in a private folder of its own under `$XDG_RUNTIME_DIR` (else `/tmp`), named in `<evidence>/work-dir`. `launch` refuses, before and after start, when a `CLAUDE.md`, `CLAUDE.local.md`, `.claude` or `.mcp.json` sits in a folder above it. If Claude asks whether to trust the folder, `launch` stops and says so. Answering that is the user's call.

## Doctor

```bash
$H doctor
```

Read-only. It exits 1 unless Claude is running with an empty prompt box and no sign-in error on screen. It prints the Claude version recorded at launch and each mod's name, version and folder, and saves that as `doctor.txt`. It also fails when the session was not started with a mod's folder, or a mod's files changed after launch. Run it first when anything looks off, and check that the version and folder are the ones you meant to test.

## Drive

Read the [feature map](features/README.md) for the baseline every recipe starts from, then follow the file for your mod:

- [next-action-hero](features/next-action-hero.md): choice buttons above the prompt
- [github-panel](features/github-panel.md): the issues pane
- [compact-courier](features/compact-courier.md): the Compact button
- [fraktur-footer](features/fraktur-footer.md): footer labels, mostly Desktop only

When you add or change something a user sees in a mod, update its file here in the same PR.

The commands:

| Command | What it does |
|---|---|
| `$H ask 'text'` | Types a prompt or a slash command into the empty prompt box and sends it |
| `$H wait 'regex' 30` | Waits until the screen matches; prints the screen and exits 1 if it never does or Claude exits |
| `$H key C-x Tab` | Presses keys. `C-x Tab` focuses the first button above the prompt, `Enter` presses it |
| `$H click '𝔊ℌ'` | Clicks text on screen (fullscreen only) |
| `$H screen` | Prints the screen |

To make a mod react to a certain reply, have Claude say it: `Reply with exactly this one line and nothing else, using no tools: …`. Haiku sometimes rewords the line. Read the screen before you call a missing button a bug.

**Never send keys blind.** Claude opens menus of its own between turns, one of which edits the user's auto-mode rules. `ask` types only into an empty prompt box, and presses Enter only when the box holds exactly its text. `key` has no such check: run `screen` before `key Enter`.

## Evidence

```bash
$H capture before      # the screen, as before.txt, and with colors as before.ansi
$H prompts             # each recorded prompt and who sent it, also kept as prompts.txt
```

Files go to `~/.local/state/claude-mod-ity-verify/<run>/` (under `XDG_STATE_HOME` when set, or `VERIFY_OUT`), and only you can read them. A new `launch` of the same run moves the last run's folder aside to `<run>.<time>`. A proof has three parts:

1. The screen before the action and the screen after it.
2. The side effect. For a button that sends a prompt, `prompts` shows `plugin:<mod> | <text>`. A typed prompt shows `human`, so typing the text does not count as a click. `prompts` names the session and transcript it read.
3. `doctor.txt`, which names the version tested.

Press the real button. Calling the mod's functions or the test kit is `check.sh`'s job, not proof of this kind.

## Cleanup

```bash
$H stop
```

It ends only this run's tmux server and keeps the evidence. Run it after a failed attempt too. The test session's transcript stays under `~/.claude/projects/`, like any session's; `prompts` prints its path.

## Desktop

Ask the user to look, or read what the mod leaves behind. Claude cannot be given control of the Claude app's window.

- Desktop reads `CLAUDE_CODE_PLUGIN_DIRS` only from the user's own `~/.claude/settings.json`; a project settings file is ignored.
- Only Desktop has the next-step box (`mcp__ccd_turn__wrap_up`), themes, and the footer labels `fraktur-footer` redraws.
- [`docs/desktop-slots.md`](../../../docs/desktop-slots.md) says which slots Desktop draws.

Report a Desktop-only behavior as not verified. A pass in the terminal says nothing about it.
