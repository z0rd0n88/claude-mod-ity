# compact-courier

A `ℭ𝔬𝔪𝔭𝔞𝔠𝔱` button in the footer has Haiku write a detailed summary of the session, then compacts the session with that summary.

## Sub-features

- `cc-button` draws `ℭ𝔬𝔪𝔭𝔞𝔠𝔱` at the right end of the footer.
- `cc-busy` shows `ℭ𝔬𝔪𝔭𝔞𝔠𝔱𝔦𝔫𝔤…` while the summary is written.
- `cc-compact` compacts with the mod's summary, not the engine's.

## How to get to it (user POV)

- Click `ℭ𝔬𝔪𝔭𝔞𝔠𝔱` in the footer: Desktop, or the terminal in fullscreen. No key reaches it.

## Driving it with mod-session.sh

Preconditions: `VERIFY_FULLSCREEN=1 $H launch mods/compact-courier`.

- **Give it something to summarize.** Run `$H ask 'Say only the word banana.'`, then `$H wait 'done [0-9]+:' 60`.
- **Click.** Run `$H wait 'ℭ𝔬𝔪𝔭𝔞𝔠𝔱' 15` and `$H click 'ℭ𝔬𝔪𝔭𝔞𝔠𝔱'`, then at once `$H wait '𝔠𝔱𝔦𝔫𝔤…' 10` and `$H capture busy`.
- **Compacted.** Run `$H wait '/compact 1\.' 60` and `$H capture compacted`. The screen shows `/compact` followed by a numbered summary.
- **Prove the source.** Run `$H prompts`. One line contains `This session was compacted. Model-written summary (Haiku)`, and its sender is `?`: Claude records no origin for a compact summary. A `human` sender fails the check. Look for `banana` in `compacted.txt`, not in `prompts`, whose first prompt line is your own `human | Say only the word banana.` and which cuts each prompt at 200 characters.

## Gotchas

- An empty session has nothing to compact. Send one prompt first.
- Text on screen is matched top to bottom, so once a summary contains the button's label, `click` may hit the chat instead. Click before you quote the label in a prompt.
