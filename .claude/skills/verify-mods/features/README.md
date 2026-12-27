# claude-mod-ity verification map

What each mod does for a user, and how to prove it in a real terminal session. Read this first, then the file for the mod you are testing.

## Baseline

- `$H` is `.claude/skills/verify-mods/scripts/mod-session.sh`, run from the repo root.
- Start each recipe with `$H launch <mod>` and `$H doctor`, and end it with `$H stop`.
- `doctor` must show the version and folder you meant to test. A worktree's mod and the one on `main` can carry the same version, so read the folder too.
- Recipes marked **fullscreen** need `VERIFY_FULLSCREEN=1` on `launch`.
- Never drive a session this harness did not start.

## Conventions

- Wait for a thing before you press it. A mod's buttons draw a moment after the prompt does.
- compact-courier's label is in Fraktur (`ℭ𝔬𝔪𝔭𝔞𝔠𝔱`), and so are next-action-hero's up to 0.1.3 (`𝔜𝔢𝔰`). From 0.1.4, next-action-hero's labels are plain text (`Yes`). The prompt a click sends is always plain. Match the label on screen and the plain text in `prompts`.
- `capture` before and after every press.

## Proof and skips

- State the mod, version, feature ID and entry point beside each piece of evidence.
- If an entry point cannot be reached, report the command you tried and what stopped it. Do not count it as proven through another one.
- A check that something is absent (Quiet, Log off) counts only after the same mod drew something in the same run. A mod that failed to load draws nothing either.

## Features

- [next-action-hero](next-action-hero.md): buttons for the choices in Claude's last reply.
- [compact-courier](compact-courier.md): a button that compacts the session with a detailed summary.
- [band-toggle](band-toggle.md): a button and command that hide the panels above the prompt.

## Not mapped

- `mod-divider` draws no line on Claude Code 2.1.323 and later ([#10](https://github.com/z0rd0n88/claude-mod-ity/issues/10)). `/mod-divider` still answers.
- The themes `erowid` and `y2chaos` draw only in Claude Desktop.
- `github-panel`: its steps come with the navigator ([#26](https://github.com/z0rd0n88/claude-mod-ity/pull/26)), which replaces the issues pane.
