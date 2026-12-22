# github-panel

A pane beside the chat lists the open GitHub issues assigned to you, newest first. The `𝔊ℌ` mark in the footer and the `/github` command both toggle it.

## Sub-features

- `gh-mark` draws `𝔊ℌ` at the right end of the footer.
- `gh-toggle` opens and closes the pane.
- `gh-list` fills the pane with your open assigned issues.
- `gh-refresh` fetches the list again.

## How to get to it (user POV)

- Type `/github`.
- Click `𝔊ℌ` in the footer: Desktop, or the terminal in fullscreen.
- Click `Refresh` in the pane.

## Driving it with mod-session.sh

Preconditions: `gh auth status` passes, and `VERIFY_FULLSCREEN=1 $H launch mods/github-panel` for the clicks. `/github` needs no fullscreen.

- **Mark.** Run `$H wait '𝔊ℌ' 15`.
- **Open by click.** Run `$H click '𝔊ℌ'`, then `$H wait 'Issues assigned to me' 10`.
- **List.** Run `$H wait '│ *[0-9]+[a-z]+#[0-9]+|No open issues assigned to you' 60` and `$H capture pane-open`. Each row starts with an age and a number, such as `12d#1196`. Check that the pane shows no error line: when `gh` fails, the old rows stay beside a red error. Compare a few numbers with `gh search issues --assignee @me --state open`.
- **Refresh.** No recipe yet. Report `gh-refresh` as not verified.
- **Close by click.** Run `$H click '𝔊ℌ'` again. `$H screen` no longer shows `Issues assigned to me`.
- **Command.** Run `$H ask /github`. The pane opens, and the chat shows `github-panel: GitHub pane toggled.`

## Gotchas

- The pane shows `Loading...` first. The list took up to 30 seconds here.
- Captures hold the user's issue titles, private repos included. Keep them out of public PRs and comments.
- With no `gh` login the pane shows an error in place of the list. Check `gh auth status` before you report a bug.
