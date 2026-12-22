# next-action-hero

When Claude's reply ends in a choice, the choices appear as buttons above the prompt. Pressing one sends that text as your prompt.

## Sub-features

- `nah-show` draws one button per choice after a reply that offers some.
- `nah-press` sends the button's plain text as the user's prompt.
- `nah-clear` removes the buttons when any prompt is sent.
- `nah-quiet` draws nothing after a reply that offers no choice.
- `nah-options` names both options of "Should I X or Y?", where 0.1.2 draws Yes and No (0.1.3 and later).
- `nah-log-off` writes no file under `~/.claude/logs/next-action-hero/` unless the `log` setting is on (0.1.3 and later).
- `nah-box` hides the buttons beside Desktop's next-step box (0.1.3 and later, Desktop only).

## How to get to it (user POV)

- Press `ctrl+x` then `tab` to focus the first button, then `enter`.
- Click a button: Desktop, or the terminal in fullscreen.

## Driving it with mod-session.sh

Preconditions: `$H launch mods/next-action-hero`, and `$H doctor` shows the version under test.

- **Show the buttons.** Run `$H ask 'Reply with exactly this one line and nothing else, using no tools: Should I push it?'`, then `$H wait '𝔜𝔢𝔰' 60` and `$H capture band`. The row above the prompt reads `[ 𝔜𝔢𝔰 ] [ 𝔑𝔬 ]`.
- **Press one.** Run `$H key C-x Tab`, then `$H capture focus`: `𝔜𝔢𝔰` is in reverse video in `focus.ansi`. Run `$H key Enter`, then `$H wait '^❯ Yes' 30` and `$H capture sent`.
- **Prove who sent it.** Run `$H prompts`. The last line is `plugin:next-action-hero | Yes`.
- **Cleared.** `sent.txt` has no `𝔜𝔢𝔰`.
- **Quiet.** Run `$H ask 'Reply with exactly this one line and nothing else, using no tools: All tests pass.'`, wait for the reply, and check that `$H screen` shows no `[ … ]` row above the prompt.
- **Options** (0.1.3). Ask for the line `Should I merge it now or wait for review?`. The buttons read `𝔐𝔢𝔯𝔤𝔢 𝔦𝔱 𝔫𝔬𝔴` and `𝔚𝔞𝔦𝔱 𝔣𝔬𝔯 𝔯𝔢𝔳𝔦𝔢𝔴`.
- **Log off** (0.1.3). List `~/.claude/logs/next-action-hero/` before and after the run. Nothing is added.

## Gotchas

- Answering `Yes` starts a real turn. With nothing to push, Claude asks what you mean, which can draw new buttons.
- Haiku may drop or reword part of the line. Compare the reply on screen with the line you asked for before blaming the mod.
- The user's own Claude may have an installed copy of this mod. This harness leaves it out, so `doctor`'s folder is the only copy running.
- `@path` in a prompt you type is expanded by Claude. In a prompt a button sends it is not.
