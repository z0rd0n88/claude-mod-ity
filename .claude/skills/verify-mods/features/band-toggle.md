# band-toggle

A `👀` button in the footer, and `/band-toggle`, hide every mod panel above the prompt and bring them back.

## Sub-features

- `bt-button` draws `👀` in the footer, the same shown or hidden.
- `bt-command` toggles the same state from `/band-toggle`.

## How to get to it (user POV)

- Click `👀` in the footer: Desktop, or the terminal in fullscreen. No key reaches it.
- Type `/band-toggle`.

## Driving it with mod-session.sh

Preconditions: `VERIFY_FULLSCREEN=1 $H launch mods/band-toggle <a mod that draws above the prompt>`. A new session writes `tsconfig.json` into each mod folder on first launch; if `doctor` says a mod changed, `stop` and launch again.

- **Hide.** `$H wait` for the other mod's row, `$H capture before`, `$H click '👀'`, `$H capture hidden`. The row is gone.
- **Show.** `$H ask '/band-toggle'`, then `$H capture shown`. The row is back.
