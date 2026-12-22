# fraktur-footer

Desktop's footer shows mode labels such as `focus` and `memory paused`. This mod redraws them in Fraktur: `𝔣𝔬𝔠𝔲𝔰`.

## Sub-features

- `ff-label` draws each active mode label once, in Fraktur.
- `ff-pass` leaves the other mods' footer buttons in place.

## How to get to it (user POV)

- Turn on a mode that has a footer label, in Claude Desktop.

## Driving it with mod-session.sh

Preconditions: `VERIFY_FULLSCREEN=1 $H launch mods/fraktur-footer mods/github-panel mods/compact-courier`.

- **Other buttons survive.** Run `$H wait '𝔊ℌ ℭ𝔬𝔪𝔭𝔞𝔠𝔱' 15` and `$H capture footer`. Both draw beside this mod. This proves `ff-pass`.
- **The label itself.** Not reachable here. On 2.1.352 the terminal footer shows no label even after `/focus` answers `Focus view enabled`. Ask the user to look in Desktop, and report `ff-label` as not verified.

## Gotchas

- `/focus` is remembered across sessions, the user's own included. If you turn it on, run it again and wait for `Focus view disabled`.
- With no mode on, the mod changes nothing you can see. That is correct.
