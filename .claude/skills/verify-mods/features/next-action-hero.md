# next-action-hero

When Claude's reply ends in a choice, the choices appear as buttons above the prompt. Pressing Yes, No, Done, Go ahead, It worked or It didn't work sends it. Pressing any other puts its text in the prompt box (0.2.4 and later; before that every press sent).

## Sub-features

- `nah-show` draws one button per choice after a reply that offers some.
- `nah-press` sends the plain text of one of the mod's own replies (Yes, Done…) as the user's prompt.
- `nah-fill` puts the plain text of any other button in the prompt box, after a draft already there, and sends nothing (0.2.4 and later).
- `nah-clear` removes the buttons when any prompt is sent.
- `nah-quiet` draws nothing after a reply that offers no choice.
- `nah-options` names both options of "Should I X or wait?", where 0.1.2 draws Yes and No (0.1.3 and later).
- `nah-quoted` draws nothing for a reply quoted from a file (0.1.3 and later).
- `nah-log-off` writes no file under `~/.claude/logs/next-action-hero/` unless the `log` setting is on (0.1.3 and later).
- `nah-box` hides the buttons beside Desktop's next-step box (0.1.3 and later, Desktop only).

## How to get to it (user POV)

- Press `ctrl+x` then `tab` to focus the first button, then `enter`.
- Click a button: Desktop, or the terminal in fullscreen.

## Driving it with mod-session.sh

Preconditions: `$H launch mods/next-action-hero`, and `$H doctor` shows the version under test.

- **Show the buttons.** Run `$H ask 'Reply with exactly this one line and nothing else, using no tools: Should I push it?'`, then `$H wait '𝔜𝔢𝔰' 60` and `$H capture band`. The row above the prompt reads `[ 𝔜𝔢𝔰 ] [ 𝔑𝔬 ]`.
- **Press one.** Run `$H key C-x Tab`, then `$H capture focus`. Before you press Enter, check that `focus.ansi` holds `[ 𝔜𝔢𝔰 ]` in bold reverse video (`\e[1;7m[ 𝔜𝔢𝔰`); if it does not, stop. Then run `$H key Enter`, `$H wait '^❯ Yes' 30` and `$H capture sent`.
- **Prove who sent it.** Run `$H prompts`. The last line is `plugin:next-action-hero | Yes`.
- **Cleared.** Not verified. The band is also hidden while Claude works and recomputed when the turn ends, so `sent.txt` has no `𝔜𝔢𝔰` even when `nah-clear` is broken.
- **Quiet.** Run `$H ask 'Reply with exactly this one line and nothing else, using no tools: All tests pass.'`, then `$H wait '^● All tests pass' 60`, and check that `$H screen` shows no `[ … ]` row above the prompt.
- **Options** (0.1.3). Ask for the line `Should I merge it now or wait for review?`. The buttons read `𝔐𝔢𝔯𝔤𝔢 𝔦𝔱 𝔫𝔬𝔴` and `𝔚𝔞𝔦𝔱 𝔣𝔬𝔯 𝔯𝔢𝔳𝔦𝔢𝔴`.
- **Fill** (0.2.4). With those buttons up, run `$H key C-x Tab Enter`. `$H screen` shows `❯ Merge it now` in the prompt box, no `[ … ]` row, and `$H prompts` has no new line. Run `$H key Enter`: `$H prompts` ends with `human | Merge it now`. For the draft, type `$H key d r a f t` before pressing a button: the box holds `draft`, then the choice on the next line.
- **Quoted** (0.1.3). Ask for the line `> Next: I'll wipe the bucket.`. No `[ … ]` row appears; 0.1.2 draws `𝔊𝔬 𝔞𝔥𝔢𝔞𝔡`.
- **Log off** (0.1.3). After the run, `find ~/.claude/logs/next-action-hero -newer "$OUT/session-id" -type f` prints nothing, where `$OUT` is the evidence folder `launch` printed. Another session with the log on also writes there.

## Gotchas

- Answering `Yes` starts a real turn. With nothing to push, Claude asks what you mean, which can draw new buttons.
- Haiku may drop or reword part of the line. Compare the reply on screen with the line you asked for before blaming the mod.
- The user's own Claude may have an installed copy of this mod. This harness leaves it out, so `doctor`'s folder is the only copy running.
- `@path` in a prompt you type is expanded by Claude. In a prompt a button sends it is not.
