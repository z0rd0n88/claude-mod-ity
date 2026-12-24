# claude-mod-ity

Claude Code mods. They are commodities. Tested with Claude Code 2.1.316.

## mod-divider

Draws one dim line across the panel between the bands other mods show above the prompt, repeating a character you choose. With fewer than two mods showing there is nothing to divide, so it draws nothing.

Install, at the Claude Code prompt:

```
/plugin install mod-divider --marketplace z0rd0n88/claude-mod-ity
```

**It has to load before the mods it divides.** Mods wrap each other in load order, and this one only sees the mods that load after it. A link in `~/.claude/skills` loads last, so `/mod-divider` responds but no line appears. A `/plugin install` has not been tested and may have the same problem if your other mods come first.

To load it first, clone this repo and name the mod's folder in the `env` block of `~/.claude/settings.json`, separating several folders with `:`:

```json
"CLAUDE_CODE_PLUGIN_DIRS": "/path/to/claude-mod-ity/mods/mod-divider"
```

Start a new session afterwards. A value set in `settings.json` takes priority over the same variable set in your shell.

| Command | What it does |
|---|---|
| `/mod-divider` | Shows the current settings |
| `/mod-divider on` | Draws the line. This is the default |
| `/mod-divider off` | Stops drawing the line |
| `/mod-divider set <character>` | Repeats that character. The default is `-` |
| `/mod-divider set space` | Draws a blank line |
| `/mod-divider length <columns>` | Draws that many terminal columns instead of filling the panel |
| `/mod-divider length full` | Fills the panel again. This is the default |
| `/mod-divider align left`, `center` or `right` | Moves a shorter line within the panel. The default is `center` |

Your settings persist across sessions and apply in every project. Another session that is already open picks up a change when it restarts, or the next time it runs `/mod-divider` with no arguments or changes a setting.

### Length

A length is in terminal columns and must be under the panel's width. Most emojis take 2 columns, so `length 10` draws 5 🔥, and an odd length rounds down. The exception is `length 1` with a 2-column character, which still draws one.

- A value at or past the panel's width is shortened to one column under it, with a note. Before the first draw, or just after a reload, the panel's width is not known, so the length is checked against an estimate from the terminal's width, and the line may still be shortened at draw time.
- Zero, negative numbers, decimals and anything else that is not a whole number are rejected, with a message and no change to your settings.
- If the panel gets as narrow as your length or narrower, the line stops at the panel's edge and ends in `…`, as the full-width line does. A blank line just fills the panel. Your length comes back when the panel widens.

Character widths are estimated, as Claude Code has no helper for them. A wrong guess makes the line longer or shorter than you asked and can misplace `center` and `right`. If it reaches the panel's edge it is cut there with `…`, and it never draws past the edge.

### Alignment

Alignment moves only the divider, not other mods. A line with no spare columns, such as the default full width, stays as it is whatever the alignment. Center puts an odd spare column on the right. Anything other than exactly `left`, `center` or `right` is rejected, with a message and no change to your settings.

### Which characters work

Exactly one visible character, including emojis that are built from several code points: `-`, `=`, `─`, `é`, `語`, `🔥`, `👍🏽`, `🇺🇸`, `👨‍👩‍👧`.

Rejected, with a message and no change to your settings:

- More or less than one character, or over 32 UTF-16 units
- Control characters, newlines, tabs and every blank except the plain space
- Invisible characters and text-direction controls
- Lone combining marks, Hangul conjoining vowels and finals on their own, private-use characters and unassigned code points

An emoji newer than the Unicode version your Claude Code knows may be rejected too.

### Changes from band-divider

This mod was called `band-divider`. Its `pattern` setting, which allowed several characters, is gone, and `/mod-divider set` replaces it. Everyone starts at the default `-`.

## github-panel

Shows the GitHub issues assigned to you in a pane beside the chat, inside the terminal or Claude Desktop. A `𝔊ℌ` mark sits in the prompt footer, beside the model name on Desktop, and toggles the pane on click. `/github` toggles it too.

The pane lists your open issues, newest first, each a link to GitHub, with a Refresh button. Data comes from the GitHub CLI: `gh search issues --assignee @me --state open`. `gh` must be installed and logged in (`gh auth status`).

Install, at the Claude Code prompt:

```
/plugin install github-panel --marketplace z0rd0n88/claude-mod-ity
```

Or load it from a clone, in the `env` block of `~/.claude/settings.json`:

```json
"CLAUDE_CODE_PLUGIN_DIRS": "/path/to/claude-mod-ity/mods/github-panel"
```

The footer slot is the session-mode labels (`focus`, `memory paused`); the mod draws the mark first and keeps those labels after it. That slot draws no images on Desktop (an SVG comes out as an empty frame), so the mark is a glyph, not GitHub's favicon. Tracer bullet so far; planned: PRs tab, repo filter, search, opening an issue inside the pane.

## compact-courier

A `Compact` button in the prompt footer, beside the model name on Desktop. Clicking it has Haiku write a detailed summary of the session (your requests, decisions, files changed, commands and errors, current state and the next step), then sends `/compact <that summary>` as if you typed it. The mod answers that compaction with Haiku's summary itself, so your main model makes no call for it. The button is written in the same Fraktur letters as the GH mark, `ℭ𝔬𝔪𝔭𝔞𝔠𝔱`, and reads `ℭ𝔬𝔪𝔭𝔞𝔠𝔱𝔦𝔫𝔤…` while it works. A `/compact` you type yourself, and auto-compact, still use Claude Code's own summarizer.

Install, at the Claude Code prompt:

```
/plugin install compact-courier --marketplace z0rd0n88/claude-mod-ity
```

Or load it from a clone, in the `env` block of `~/.claude/settings.json`:

```json
"CLAUDE_CODE_PLUGIN_DIRS": "/path/to/claude-mod-ity/mods/compact-courier"
```

The command is queued like a typed one, so a click mid-turn compacts when the turn ends. Haiku reads the newest ~400,000 characters of the transcript (about 100k tokens); on a longer session the oldest part is left out of the summary. If Haiku returns nothing, no `/compact` is sent and a toast says why.

`github-panel` (0.1.1 and later) draws the same footer slot and passes it on with `next`, so both buttons draw in either load order (seen live in Desktop, 2026-11-20).

## next-action-hero

Claude's replies often end in a choice: "Should I push it?", "Merge now, or wait for review?", "Which one: A, B or C?". next-action-hero reads the reply and puts those choices above the prompt as buttons. A click sends that text as your prompt; the transcript marks it as sent by the plugin, and `@file` mentions in it are not expanded.

It works in the terminal and in the Claude Desktop Code tab. It reads the reply with plain pattern matching: no model call, no network, no cost. English only.

| The answer has | Buttons |
|---|---|
| A yes/no question: "Should I push it?", or a closing "Have you copied the code?" | Yes, No |
| A closing either/or: "Should I merge it now or wait for review?" | Merge it now, Wait for review |
| A closing "Should I use Redis, Postgres or SQLite?" | Use Redis, Postgres, SQLite |
| A pick: "Pick one: merge, rebase or squash." | merge, rebase, squash |
| A list under "Which one?", "How should I proceed?", "Options:", "Still open:" or "Reply with the number", or above "Which one would you like?" | One per item; a long item becomes "Start with #12" or "Option 2: Rewrite the lexer…" |
| Quoted replies: Say "push" and I'll push. Reply "keep" or "drop". | push; keep, drop |
| Next: a step Claude offers to do ("I'll…") | Go ahead |
| Next: a check ("check", "confirm", "try", "tell me if") | It worked, It didn't work |
| Next: any other task ("restart that session") | Done |

It guesses from wording, so a button can be wrong or missing. **Read a button before you click it:** if Claude quotes a file or a web page in plain prose, a button can hold that text.

It leaves out what it can recognize as not an offer:

- Code blocks, inline code, block quotes, tables, headings, and what follows "The page says:".
- A whole reply that holds raw HTML, or a code block with no clear end.
- A question Claude goes on to answer, and an "A or B" question that does not split into two clear replies.
- A Next: step that needs your own words ("paste the output", "give me the key") or that you should not take yet ("wait for CI", "don't merge").
- A whole set of options when one of them starts like a command (`/`, `!`, `@`, `&`), is over 160 characters, or does not fit in the 8 buttons.

Yes, No, Done, Go ahead and It worked appear only when the reply asks one thing.

The buttons clear when you send a prompt, and stay hidden while Claude works. Labels are drawn in Fraktur; the click sends the plain text. In the terminal, press ctrl+x tab to focus the buttons, then Enter. In Desktop, the buttons stay hidden when the app's own next-step box has some.

Install, at the Claude Code prompt:

```
/plugin install next-action-hero --marketplace z0rd0n88/claude-mod-ity
```

The `--marketplace` flag adds this repo as a marketplace the first time. Then start a new session: the buttons appear the next time a reply of Claude's ends in a choice. Nothing shows until then, and nothing shows after a reply that offers no choice.

### Using it

- **Terminal:** the buttons sit in a row above the prompt, with a dim `ctrl+x tab to pick` after them. Press ctrl+x then tab to focus the first button, then Enter to send it. In fullscreen mode you can also click a button.
- **Claude Desktop, Code tab:** click a button. When the app's own next-step box offers buttons for that reply, this band stays hidden so you get one set, not two.

A click sends the text at once, as if you had typed it and pressed Enter. There is no step where it waits for you to edit it, so read the button first.

### Turning it off

- For good, or until you turn it back on: `claude plugin disable next-action-hero@claude-mod-ity` in a shell, then start a new session. `claude plugin enable next-action-hero@claude-mod-ity` brings it back.
- To remove it: `claude plugin uninstall next-action-hero@claude-mod-ity`.
- To hide it for a moment: the [band-toggle](#band-toggle) mod's `👀` button hides every mod's band above the prompt, this one included, until you click it again.
- If you loaded it from a clone, take its folder out of `CLAUDE_CODE_PLUGIN_DIRS` (below) and start a new session.

### Updating

`claude plugin marketplace update claude-mod-ity`, then `claude plugin update next-action-hero@claude-mod-ity`, then restart your sessions.

To load it from a clone instead, set this in the `env` block of `~/.claude/settings.json`:

```json
"CLAUDE_CODE_PLUGIN_DIRS": "/path/to/claude-mod-ity/mods/next-action-hero"
```

### Claude Code versions

| Where | Claude Code | How it was checked |
|---|---|---|
| Terminal | 2.1.355 | Used live |
| Claude Desktop, Code tab | 2.1.332 | Used live |
| Automated tests | The latest release on npm at the time of each CI run | `scripts/check.sh` in [CI](.github/workflows/check.yml); the run does not record the version number |

Other versions have not been tried. Mods use an early-access plugin API that can change between Claude Code releases. The mod checks two things: that a finished reply has its text, and that the band has the parts it draws buttons with. If either is missing, or reading a reply or drawing the band fails, the mod draws no buttons for the rest of that session and adds a line to the transcript that starts `next-action-hero: off for this session` and says why. Your prompts and other mods' output still go through. Other changes are not caught: the buttons may stop showing, or show where they shouldn't, with no line. Updating the mod is the first thing to try; if the line comes back on the latest version, an [issue](https://github.com/z0rd0n88/claude-mod-ity/issues) with that line helps.

### Log

Off by default. To check later whether the buttons fit, run `/plugin configure next-action-hero@claude-mod-ity` and turn on **Log answers and clicks**. Each answer and each click then gets its own file:

```
~/.claude/logs/next-action-hero/<UTC day>/<HHMMSS.mmm>-<turn id>-turn.json
~/.claude/logs/next-action-hero/<UTC day>/<HHMMSS.mmm>-<turn id>-click.json
```

A `turn` file holds the **whole answer**, so it can contain anything a session showed. The mod sends the files nowhere, and nothing deletes them; if you sync or commit that folder, ignore `logs/`. `$CLAUDE_CONFIG_DIR` replaces `~/.claude` when it is set. To read a day:

```bash
jq -c '{at, kind, choices, picked}' ~/.claude/logs/next-action-hero/2026-12-10/*.json
```

## band-toggle

A `👀` button in the prompt footer, or `/band-toggle`, hides every mod panel above the prompt and brings them back. It covers other people's mods too, with no change to them. Hidden mods keep running. It hides every panel, one that is asking you something included, and the button looks the same either way: if you are waiting on a prompt that never appears, click `👀`. While Claude Code shows a survey above the prompt, the mod leaves the panels alone, so they all show. Each new session starts with the panels shown.

Install, at the Claude Code prompt:

```
/plugin install band-toggle --marketplace z0rd0n88/claude-mod-ity
```

Needs Claude Code v2.1.323 or later. Tried in the terminal on 2.1.352, and by hand in the Desktop app.

## Themes

A theme is a mod that sets how the Claude Desktop app looks, with `$.theme.set`: colors, a backdrop and the style of the conversation's rows. Themes live in `themes/`, apart from the mods in `mods/`, and install the same way. The terminal draws no theme.

Only one theme is active per session. Any mod's `$.theme.set` replaces the colors and backdrop an earlier call set, so load one theme mod at a time. Claude Code v2.1.324 or later is needed for colors, and v2.1.323 or later for the backdrop.

### erowid

A theme drawn after [erowid.org](https://erowid.org/psychoactives/psychoactives.shtml). The site has two faces and so does the theme: your Desktop app's mode picks one. Both share the maroon header.

| | Dark mode | Light mode |
|---|---|---|
| Taken from | the index pages | the vault pages |
| Page | black | gray-green `#e5e5e1` |
| Links and accents | periwinkle `#aaaaff` | navy `#110066` |
| Panels | `#111922` band, `#321929` header maroon | pale lavender-gray boxes |
| Text | `#ccccdd` | black |

What it copies from the site:

- Georgia-style serif for headings, in the gold of the site's section titles; bold sans-serif body text.
- Square boxes with a 2px border around your messages, and a flat bordered row for tool calls in the sage green of the site's link lists (`#88a171`). No rounded corners.
- The header as a vector backdrop: the textured strip, the sun, "The Vaults of Erowid", the row of maroon menu tabs, and three small medallions where the site has its header photos. It is anchored to the top left, so a narrow pane still shows the sun, the name and the first tabs. The app's own panels are see-through, with no blur, so the header shows behind its bars.
- Art in the margins: four mandalas at the far left and right, as on the Mind & Spirit pages. They are faint, and they show only when the window is wider than about 1100px, so they never sit under the text in a narrow pane.

Erowid's logo and art are images, which a backdrop can't hold, so the sun, the mandalas and the tabs are redrawn as shapes, and the tabs are not clickable.

Install, at the Claude Code prompt:

```
/plugin install erowid --marketplace z0rd0n88/claude-mod-ity
```

Or load it from a clone, in the `env` block of `~/.claude/settings.json`:

```json
"CLAUDE_CODE_PLUGIN_DIRS": "/path/to/claude-mod-ity/themes/erowid"
```

Start a new session in the Desktop app's Code tab. The mod sets the theme again at every session start. To take it off, disable the plugin, or in **Settings**, search `code appearance` and select **Remove colors**.

Checked with `claude plugin validate` and `claude plugin test` on Claude Code 2.1.326. A Claude Code build that doesn't take a message `style` still gets the colors and backdrop; the type and box styles need a build that does. Not yet looked at in the Desktop app: colors and spacing are taken from the site's own CSS, so judge the result there. Some of the design system's softer contrast lines fall under its own bar (borders on the black page), and Desktop still paints the theme.
