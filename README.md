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

A GitHub navigator in a pane beside the chat, inside the terminal or Claude Desktop: issues and pull requests across every repository your account can reach. A `𝔊ℌ` mark sits in the prompt footer, beside the model name on Desktop, and toggles the pane on click. `/github` toggles it too.

The pane has dropdowns for owner, repository, issues or pull requests, state, who is involved (assigned to me, created by me, mentions me, review requested from me) and sort order, plus a label field and a search field that take effect on Enter. Each row links to GitHub. **Details** shows the description as markdown with its author, dates, assignees and labels. **Show more** loads the next 30. **Hide**, beside a picked repository, leaves it out of the dropdowns and searches in this and later sessions; **Hidden (N)** lists the hidden ones, each with **Show** to bring it back.

Claude Desktop's pane draws the rows and buttons but not the dropdowns or the label and search fields. The first row of every view, **Open GitHub Navigator**, links to a full navigator page, a claude.ai artifact that reads GitHub from the github MCP server in the Claude desktop app on your computer. For now it is the author's private artifact, so the link opens only for its owner.

Data comes from the GitHub CLI: `gh api user/repos` for the repository list and `gh search issues` or `gh search prs` for the rows. `gh` must be installed and logged in (`gh auth status`).

### The Task button

**Task** on an open item starts an unattended job on it. It runs the bundled `scripts/task-launch` with the repository, `issue` or `pr`, and the number. The item's text never goes on a command line. The script finds the repository's local clone under `~/projects`, then starts a Claude Code session in a fresh worktree of it in tmux that is told to run the [`big-next-job`](https://github.com/z0rd0n88/my-skills) skill in Run mode on the item's URL. The pane shows the `tmux` command to watch it.

It needs `python3`, `tmux`, `git`, `gh` and the `big-next-job` skill. Each job runs in its own detached worktree at origin's default branch, fetched at the press, under `~/.cache/gh-task-launch/worktrees/`; your clone's branch and files are left alone, and two jobs in one repository can run side by side. Claude Code asks whether to trust each new worktree; the launcher answers yes, and only when the prompt names that exact worktree, since it holds your own repository at origin's default branch. A trust prompt for any other folder is not answered and the press is refused. Those worktrees are not removed for you: delete one with `git worktree remove <path>` once its job is done. The session and every child `run-job` starts run with `--permission-mode auto` (passed to the children through `CLAUDE_FLAGS`). Auto mode drops broad allow rules such as `Bash(*)` and sends other actions to its classifier, except reads, edits inside the working folder and matches of narrower allow rules, which it approves without one. The job gets an allowlisted environment (what `claude`, `gh`, `git` and `tmux` need, `GH_TOKEN` included); add names with `TASK_KEEP_ENV` (colon-separated). Each job gets its own tmux server, started with the environment of its press, so a change applies from the next press; the `attach` and `close` commands the pane shows name that server. Before starting, the script reads the item's title, description, comments and, on a pull request, reviews and review comments; the kind comes from GitHub, so a pull request found in the Issues view is checked as one. One press starts the job when everyone who wrote that text has write access to the repository (write, maintain or admin, looked up for each author; a read-only member counts as outside). Task runs only on repositories you can push to: the job trusts the `.claude` settings, hooks and MCP config on the default branch, which on anyone else's repository are theirs, so a press there is refused (`not_writable`). Text from anyone else takes a second press: the first names them and shows their text under the row, and Start anyway, pressed within ten minutes, accepts exactly that text and the head commit, so a change to that text, new text from anyone outside, or a new commit in between is refused again. Pressing Task again only reads the text afresh. HTML comments and zero-width characters, which GitHub does not show, are removed before the text is checked, shown and saved, so the job gets what you read. Edits by authors with write access are not re-checked. A pull request whose branch lives in a fork is refused outright, since the job would check out its code with that code's settings and hooks active. The text checked is saved to `~/.cache/gh-task-launch/<session>.md`, each part quoted so none can pose as another entry, and the job is told to work from that file instead of GitHub and to use only the head commit that was checked. That is an instruction to the job, not a wall: it can still reach GitHub. Nothing enforces the saved-file rule itself, and a `gh` read of the item would count as a read. A press on an item whose session is still open is refused. Clones are looked for under `~/projects`, three levels deep (set `TASK_ROOTS`, colon-separated, to search elsewhere). Two clones of one repository are refused until you pin one in `~/.config/gh-task-launch/checkouts.tsv` (`owner/repo<TAB>/abs/path`); a pin to a folder that is not a clone of that repository is refused too. The script's own tests: `mods/github-panel/scripts/tests/run.sh`.

Install, at the Claude Code prompt:

```
/plugin install github-panel --marketplace z0rd0n88/claude-mod-ity
```

Or load it from a clone, in the `env` block of `~/.claude/settings.json`:

```json
"CLAUDE_CODE_PLUGIN_DIRS": "/path/to/claude-mod-ity/mods/github-panel"
```

The footer slot is the session-mode labels (`focus`, `memory paused`); the mod draws the mark first and keeps those labels after it. That slot draws no images on Desktop (an SVG comes out as an empty frame), so the mark is a glyph, not GitHub's favicon. Tested with Claude Code 2.1.332 in the terminal. In Desktop the rows, buttons and navigator link were checked by hand on 2026-12-24; the details view is not yet checked there.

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

It works in the terminal and in the Claude Desktop Code tab. It reads the reply with plain pattern matching: no model call, no network, no cost. English only. An optional setting, off by default, has Haiku suggest a next step when a reply offers no choice (see [Suggestions](#suggestions)).

| The answer has | Buttons |
|---|---|
| A yes/no question: "Should I push it?", or a closing "Have you copied the code?" | Yes, No |
| A closing either/or: "Should I merge it now or wait for review?" | Merge it now, Wait for review |
| A closing "Should I use Redis, Postgres or SQLite?" | Use Redis, Postgres, SQLite |
| A pick: "Pick one: merge, rebase or squash." | merge, rebase, squash |
| A closing offer of two things: "I can either patch the parser or rewrite the lexer." | Patch the parser, Rewrite the lexer |
| A closing offer stated, not asked: "If you'd like, I can also add tests.", "Let me know if you want me to add a migration." | Go ahead |
| A list under "Which one?", "How should I proceed?", "Options:", "Still open:" or "Reply with the number", or above "Which one would you like?" | One per item; an item that opens with bold words ("**Patch the parser** – small change") is named by them, and a long one becomes "Start with #12" or "Option 2: Rewrite the lexer…" |
| Quoted replies: Say "push" and I'll push. Reply "keep" or "drop". | push; keep, drop |
| Next: a step Claude offers to do ("I'll…") | Go ahead |
| Next: a check ("check", "confirm", "try", "tell me if") | It worked, It didn't work |
| Next: any other task ("restart that session") | Done |

It guesses from wording, so a button can be wrong or missing. **Read a button before you click it:** if Claude quotes a file or a web page in plain prose, a button can hold that text.

It leaves out what it can recognize as not an offer:

- Code blocks, inline code, block quotes, tables, headings, and what follows "The page says:".
- A whole reply that holds raw HTML, or a code block with no clear end.
- A question Claude goes on to answer, and an "A or B" question that does not split into two clear replies.
- The half of an "or" question that you would do yourself: "Should I keep going, or would you like to take it from here?" gives only Keep going.
- In "I can either A or B", Claude's comment after a dash or in brackets, and a half that is not an action ("or not", "or Postgres for this").
- An offer of nothing in particular: "Let me know if you'd like any other changes", "if you have any questions".
- A Next: step that needs your own words ("paste the output", "give me the key") or that you should not take yet ("wait for CI", "don't merge").
- A whole set of options when one of them starts like a command (`/`, `!`, `@`, `&`), is over 160 characters, or does not fit in the 8 buttons (fewer if you set **Most buttons at once**).

Yes, No, Done, Go ahead and It worked appear only when the reply asks one thing.

The buttons clear when you send a prompt, and stay hidden while Claude works. A button's label is the exact text its click sends; in the terminal it leads with the button's number. In the terminal, type that number alone and press Enter, or press ctrl+x tab to focus the buttons, then Enter. In Desktop, when the app's own next-step box has buttons, the band shows only the choices the box leaves out, and no Yes, No, Done or other reply that names no choice, which the box already answers. A box whose buttons have no text the mod can read hides the band whole. **Beside Desktop's next-step box** in Settings below changes this.

While a button has the focus in the terminal, a dim line under the buttons says why it is there: the kind of choice it came from and the sentence of Claude's reply it was read from, for example `from a yes/no question: "Should I push it?"`, or `from an either/or offer Claude made: "I can either patch the parser or rewrite the lexer."`. Desktop does not show this line yet.

### Repo steps

When a reply offers no choices and does not end on a question, the band can still show one or two steps the turn left open, read from what the turn did and from the repo. No model call:

| The turn | Button |
|---|---|
| Ran a test command (`npm test`, `pytest`, `go test`, `cargo test`, `claude plugin test` and the like) whose last run failed | Fix the failing tests |
| Edited files with Edit or Write that `git status` still shows as changed | Commit these changes |
| Pushed a branch other than the default one, and `gh pr view` finds no pull request for it | Open a pull request |

Repo steps are the mod's own, not Claude's, so they are drawn with a leading `⎇ ` and a dim "from the repo"; a click sends the step without the mark. In the terminal, the why line for a focused step names the repo, not a sentence of Claude's: `from a step the repo left open: files this turn edited are not committed`. Failing tests come alone. The steps never replace choices Claude offered, and never show while Claude waits on your words: a closing question, a Next: step like "paste the output", "let me know which…" in the closing line, or a set of options that could not be drawn (one too long or starting like a command, or past **Most buttons at once**). They follow the same settings as Claude's buttons: **Where to show the buttons**, **Most buttons at once**, and **Beside Desktop's next-step box**: with fill or hide, no steps beside the box, even when the box covers every choice Claude offered, since the box is where Claude put what comes next; with show, the steps show beside it. A subagent's edits count, but not the tests it ran or what it pushed. The checks run after the turn ends and hold nothing up; if you send a prompt first, the steps are dropped. A test run counts as failed only when its command exits non-zero. A run piped into another command (`npm test | tail`, without `pipefail`) has no outcome of its own: it keeps an earlier failure, and otherwise rules out Commit. An edit that failed or was refused does not count. git runs only in the repo of the session's own folder, so a file edited in another repo is not checked; `git status` runs with no optional locks and with `core.fsmonitor` off. Files changed by a shell command are not seen.

The push check runs `gh`, which asks GitHub over the network; without `gh` it shows nothing. To turn repo steps off, run `/plugin configure next-action-hero@claude-mod-ity` and turn off **Suggest steps from the repo**.

### Installing

At the Claude Code prompt:

```
/plugin install next-action-hero --marketplace z0rd0n88/claude-mod-ity
```

The `--marketplace` flag adds this repo as a marketplace the first time. Then start a new session: the buttons appear the next time a reply of Claude's offers a choice, or, after a reply that offers none, when the turn left a step open in the repo (see [Repo steps](#repo-steps)). Otherwise nothing shows, unless you turn on [Suggestions](#suggestions).

### Using it

- **Terminal:** the buttons sit in a row above the prompt, numbered `[ 1 Yes ] [ 2 No ]`, with a dim `type 1-2 or ctrl+x tab` after them. Type a button's number as the whole prompt and press Enter to send that button's text, or press ctrl+x then tab to focus the buttons, then Enter to send the focused one. In fullscreen mode you can also click a button. While one has the focus, a dim line under the row says why it is there.
- **Number keys** (terminal only): the digit must be the only thing you type (spaces round it are fine), 1 to the number of buttons. Anything else, such as `1.`, `10` or `option 2`, is sent as you typed it. When the reply has a numbered list that did not become the buttons, with an item numbered within them, `2` likely means Claude's item 2; and when its question asks for a number ("How many workers?", "Which port?"), `2` is the answer. Then the buttons show no numbers, the hint reads `ctrl+x tab to pick`, and every digit is sent as typed. While [band-toggle](#band-toggle) hides the band, a digit is sent as typed too. The digit goes through like any typed prompt, so the transcript shows the button's text as your own words (not marked as sent by the plugin), and it is logged as a click with `key: true`. Desktop and other apps never rewrite a digit, and their labels carry no number.
- **Claude Desktop, Code tab:** click a button. When the app's own next-step box offers buttons for that reply, the band shows only the choices the box leaves out, so you don't get the same button twice. **Beside Desktop's next-step box** in [Settings](#settings) can hide the band there instead, or show everything.

Button labels are plain text. A step from the repo starts with `⎇ ` and a suggestion from Haiku with `✦ `, after the number in the terminal; the click, or its number, sends the text without either. A click sends the text at once as your prompt, with no step where you can edit it first, so read the button before you click it.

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

### Suggestions

Off by default. Run `/plugin configure next-action-hero@claude-mod-ity` and turn on **Suggest a next step when Claude offers none**. Then, when a reply offers no choice the mod can read, does not wait on your words, and the repo has no step to offer (see [Repo steps](#repo-steps)), Haiku reads that reply and suggests up to three prompts to send next, such as "Run the tests". They arrive a second or two after the reply, each drawn with a leading `✦ ` and a dim "suggested by Haiku"; a click sends the prompt without the mark, at once, like any other button, so **read a suggested button before you click it**. In the terminal, the why line for a focused suggestion reads `a suggestion from Haiku: it read the end of Claude's reply, which offered no choice`.

- Haiku sees only the text of Claude's last reply (its newest 8,000 characters). That includes anything Claude quoted in it, such as command output, file contents or a diff, but not the tool results themselves.
- No call is made when Claude offered choices, when the reply waits on your words (the same cases that hold back repo steps: a closing question, a Next: step like "paste the output", "let me know which…", or a set of options that could not be drawn), when the repo has a step to offer, beside Desktop's next-step box (with fill or hide; with show, the call is made), or for a subagent's reply.
- Each call uses your own Claude usage. **Suggestions per session** caps the calls; the default is 20, and 0 turns them off. A turn whose repo steps or own choices fill the band spends nothing. The count lives in the session's memory, so it starts again when Claude Code restarts.
- Suggestions follow **Where to show the buttons** and **Most buttons at once**, which can cut the three to two.
- A suggestion that would start like a command or a path (`/`, `!`, `@`, `&`, `# `, `.`, `~`) or runs over 160 characters is dropped, and so is Haiku's chatter ("Here are three prompts:"). So is any suggestion with a link, shell syntax (`|`, `;`, `&&`, `$(`, a backtick, `<`, `>`), or a step that is hard to undo or touches a secret (force push, `rm`, `reset --hard`, delete, drop, deploy, publish, `curl`, `sudo`, a key, token or password). If you send a prompt or a newer turn ends before Haiku answers, its suggestions are dropped too.

### Settings

Run `/plugin configure next-action-hero@claude-mod-ity`. Each setting starts at the mod's usual behaviour, so you only change what bothers you:

| Setting | Default | Choices |
|---|---|---|
| **Where to show the buttons** | everywhere | everywhere, terminal, desktop |
| **Most buttons at once** | 8 | 2 to 8. A set of options that would go past it is left out whole, never cut short. |
| **Beside Desktop's next-step box** | fill | fill: show only the choices the box lacks. hide: no buttons beside the box. show: every choice, the box's too. **Most buttons at once** counts the choices before the box's come out. |
| **Suggest steps from the repo** | on | on, off; see Repo steps above |
| **Suggest a next step when Claude offers none** | off | on, off; see Suggestions above |
| **Suggestions per session** | 20 | 0 or more; 0 makes no Haiku call |
| **Log answers and clicks** | off | see Log below |

If a change does not show at once, start a new session.

### Claude Code versions

| Where | Claude Code | How it was checked |
|---|---|---|
| Terminal | 2.1.355 | Used live |
| Claude Desktop, Code tab | 2.1.332 | Used live |
| Automated tests | The latest release on npm at the time of each CI run | `scripts/check.sh` in [CI](.github/workflows/check.yml); the run does not record the version number |

Other versions have not been tried. Mods use an early-access plugin API that can change between Claude Code releases. The mod checks two things: that a finished reply has its text, and that the band has the parts it draws buttons with. If either is missing, or the mod's own code fails while it reads a reply, notes a tool call or Desktop's next-step box, clears the band for a prompt, follows the focus, draws the band or sends a click, the mod draws no buttons for the rest of that session and adds one line to the transcript that starts `next-action-hero: off for this session` and says why. From then on it runs no git, gh or Haiku call and records nothing more for the session. Your prompts, tool calls, Desktop's next-step box and other mods' output still go through. A git, gh or Haiku call that throws, or a Haiku call that gets no answer, is not taken for such a change: it leaves its own line (`repo steps not read`, `suggestion failed`, `no suggestion`) and the mod stays on. Other changes are not caught: the buttons may stop showing, or show where they shouldn't, with no line. A new session turns the mod back on. Updating the mod is the first thing to try (see [Updating](#updating)); if the line comes back on the latest version, an [issue](https://github.com/z0rd0n88/claude-mod-ity/issues) with that line helps.

### Log

Off by default. To check later whether the buttons fit, run `/plugin configure next-action-hero@claude-mod-ity` and turn on **Log answers and clicks**. Each answer and each click then gets its own file:

```
~/.claude/logs/next-action-hero/<UTC day>/<HHMMSS.mmm>-<turn id>-turn.json
~/.claude/logs/next-action-hero/<UTC day>/<HHMMSS.mmm>-<turn id>-click.json
~/.claude/logs/next-action-hero/<UTC day>/<HHMMSS.mmm>-<turn id>-steps.json
~/.claude/logs/next-action-hero/<UTC day>/<HHMMSS.mmm>-<turn id>-suggest.json
```

A `steps` file names the repo steps shown for that turn, and a `suggest` file Haiku's suggestions shown for it. A click file names where its button came from: `"source"` is `claude`, `repo` or `haiku`.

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
