# next-action-hero

When Claude's reply ends in a choice, the choices appear as buttons above the prompt. Pressing one sends that text as your prompt.

## Sub-features

- `nah-show` draws one button per choice after a reply that offers some.
- `nah-press` sends the button's plain text as the user's prompt.
- `nah-clear` removes the buttons when any prompt is sent.
- `nah-quiet` with the `suggest` setting off (and repo steps with nothing to offer), draws nothing after a reply that offers no choice. From 0.3.1 `suggest` is on unless turned off.
- `nah-options` names both options of "Should I X or wait?", where 0.1.2 draws Yes and No (0.1.3 and later).
- `nah-quoted` draws nothing for a reply quoted from a file (0.1.3 and later).
- `nah-log-off` writes no file under `~/.claude/logs/next-action-hero/` unless the `log` setting is on (0.1.3 and later).
- `nah-box` beside Desktop's next-step box: up to 0.2.1 hides the buttons (and from 0.1.7 the `besideDesktopBox` setting's `show` draws them all). From 0.2.2 the default, `fill`, shows only the choices the box lacks, with no Yes, No or Done; `hide` and `show` still work as before. No repo step or Haiku suggestion beside the box unless `show`. Desktop only. Not yet seen live.
- `nah-repo` shows Fix the failing tests, Commit these changes or Open a pull request after a reply with no choices, from what the turn did, marked `⎇ ` (0.2.0 and later).
- `nah-haiku` with the `suggest` setting on, shows up to three Haiku suggestions marked `✦ ` after a reply with no choices, no wait on your words and no repo step; a click sends the text without the mark (0.2.1 and later). From 0.3.1 it is on with no setting changed, the first suggestion ever shown that way adds one transcript line starting `next-action-hero: Haiku now suggests a next step`, a saved `false` keeps it off, no suggestion runs over 60 characters, and a reply that is all code sends Haiku nothing. Not yet seen live.
- `nah-keys` in the terminal, each label leads with its number (`[ 1 Yes ] [ 2 No ]`) and the hint reads `type 1-N or ctrl+x tab`; a prompt that is a digit alone sends that button's text as your typed prompt, logged as a click with `key: true`. A click, any other text, a digit past the buttons, Desktop, or a reply whose own numbered list (not the buttons) has an item numbered within them sends what was typed; in that last case the labels have no numbers and the hint reads `ctrl+x tab to pick` (0.2.4 and later). Not yet seen live.
- `nah-off` when a finished turn has no answer text, the band has no Box, Button or Text, or the mod's own code throws in a hook, draws no buttons for the rest of the session and leaves one transcript line starting `next-action-hero: off for this session`; typed prompts, tool calls, Desktop's next-step box and other mods' band still go through (0.2.3 and later). Needs a changed plugin API to see live; `tests/api.test.tsx` covers it.

## How to get to it (user POV)

- Press `ctrl+x` then `tab` to focus the first button, then `enter`.
- Terminal: type a button's number alone, then `enter` (0.2.4 and later).
- Click a button: Desktop, or the terminal in fullscreen.

## Driving it with mod-session.sh

Preconditions: `$H launch mods/next-action-hero`, and `$H doctor` shows the version under test.

- **Show the buttons.** Run `$H ask 'Reply with exactly this one line and nothing else, using no tools: Should I push it?'`, then `$H wait '\[ (1 )?Yes \]' 60` and `$H capture band`. The row above the prompt reads `[ Yes ] [ No ]`, or from 0.2.4 `[ 1 Yes ] [ 2 No ]` with a dim `type 1-2 or ctrl+x tab`.
- **Press one.** Run `$H key C-x Tab`, then `$H capture focus`. Before you press Enter, check that `focus.ansi` holds `[ Yes ]` (from 0.2.4 `[ 1 Yes ]`) in bold reverse video (`\e[1;7m[ Yes`, from 0.2.4 `\e[1;7m[ 1 Yes`); if it does not, stop. Then run `$H key Enter`, `$H wait '^❯ Yes' 30` and `$H capture sent`.
- **Prove who sent it.** Run `$H prompts`. The last line is `plugin:next-action-hero | Yes`.
- **Cleared.** Not verified. The band is also hidden while Claude works and recomputed when the turn ends, so `sent.txt` has no `[ Yes ]` even when `nah-clear` is broken.
- **Quiet.** Run `$H ask 'Reply with exactly this one line and nothing else, using no tools: All tests pass.'`, then `$H wait '^● All tests pass' 60`, and check that `$H screen` shows no `[ … ]` row above the prompt.
- **Keys** (0.2.4). Show the buttons as above, then run `$H key 2 Enter`, `$H wait '^❯ No' 30` and `$H capture keyed`. The transcript shows `No` as the prompt. Run `$H prompts`: the last line is a typed prompt (not `plugin:next-action-hero`) with the text `No`, which shows the engine applied the rewrite. Then ask for `Done:` / `1. Fixed it` / `2. Added tests` / `Should I push it?` on four lines: the row reads `[ Yes ] [ No ]` with `ctrl+x tab to pick`, and `$H key 2 Enter` sends `2`. A digit typed while the buttons show in Desktop is sent as typed (by hand in Desktop).
- **Options** (0.1.3). Ask for the line `Should I merge it now or wait for review?`. The buttons read `Merge it now` and `Wait for review`.
- **Quoted** (0.1.3). Ask for the line `> Next: I'll wipe the bucket.`. No `[ … ]` row appears; 0.1.2 draws `Go ahead` (in Fraktur).
- **Repo** (0.2.0). In a scratch git repo, run `$H ask 'Create the file note.txt with the Write tool, holding the word hi. Do not commit it. Then reply with exactly: Wrote it.'`, then `$H wait '^● Wrote it' 90` and `$H capture repo`. The row above the prompt holds one button, `[ ⎇ Commit these changes ]` (from 0.2.4 `[ 1 ⎇ Commit these changes ]`), with a dim "from the repo" beside it; a click sends Commit these changes without the mark. With the focus ring on it, the terminal's why line reads `from a step the repo left open: files this turn edited are not committed`. The session must start in that scratch repo: a file in another repo is not checked. With a test that fails, `npm test` run by Claude gives Fix the failing tests alone. Not yet seen live: whether a failed Bash call reaches the hook with `isError` set.
- **Box** (0.2.2, Desktop only; `mod-session.sh` drives the terminal, which has no next-step box, so do this by hand in Claude Desktop with the worktree's mod loaded). Ask for the line `Pick one: merge, rebase or squash.` and for a next-step box whose buttons are Merge and Rebase. The band above the prompt holds one button, `squash`, and the box holds the other two; a click on `squash` sends squash. With `besideDesktopBox` on `hide` the band is empty; on `show` it reads `merge`, `rebase`, `squash`. With `log` on, the turn's entry lists `found` (all three) and `box` (the box's labels) beside `choices`.
- **Log off** (0.1.3). After the run, `find ~/.claude/logs/next-action-hero -newer "$OUT/session-id" -type f` prints nothing, where `$OUT` is the evidence folder `launch` printed. Another session with the log on also writes there.

## Gotchas

- Answering `Yes` starts a real turn. With nothing to push, Claude asks what you mean, which can draw new buttons.
- Haiku may drop or reword part of the line. Compare the reply on screen with the line you asked for before blaming the mod.
- The user's own Claude may have an installed copy of this mod. This harness leaves it out, so `doctor`'s folder is the only copy running.
- `@path` in a prompt you type is expanded by Claude. In a prompt a button sends it is not.
