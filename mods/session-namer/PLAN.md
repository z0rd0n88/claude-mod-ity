# Plan: session-namer mod

**Goal:** every Claude Code session title **fits** `task[pr:#][issue:#][repo]`. A mod in each
session checks its own title every 4 minutes and renames it when it stops fitting.

**Home:** `claude-mod-ity`, as `mods/session-namer/`. This file moves there in step 1.

## Title format

`task[pr:#][issue:#][repo]`, written without spaces. A field with no value is left out.

| Field | Source |
|---|---|
| `task` | one `$.model.complete` call (Haiku) over the last 5 turns: kebab-case, at most 5 words, as short and descriptive as possible |
| `pr` | `gh pr view --json number,closingIssuesReferences` on the session's branch |
| `issue` | the first closing reference of that PR |
| `repo` | `$.session.repo()`; the folder name outside git |

Examples: `fix-login-timeout[pr:36][issue:12][vbe]`, `fix-login-timeout[pr:36][vbe]`,
`session-namer-plan[my-skills]`.

A title **fits** when it parses in this format, its bracket fields equal their sources, and
fewer than 5 turns have passed since its `task` was written. Each tick repairs the cheapest
part that fails:

- **Brackets stale:** rebuild the brackets and keep the `task` text. Costs no tokens.
- **Task missing or 5 turns old:** make the one model call, then rebuild the whole title.

A title the user typed is **theirs**; every other title is the app's. Rename the app's titles
at once. For theirs, offer Rename and Keep, and remember Keep for that title.

Every rename writes both names: the Claude Code session name (`/rename`) and the Desktop
sidebar title (the app's `set_session_title`), so Desktop and the terminal agree.

## Steps

1. **Tracer bullet.** Build only what fills the table below.
   - `plugin.json`, `hooks/hooks.json`, `hooks/register.ts`. `session.start` starts
     `$.clock.every(240_000, ...)`.
   - The first tick logs the title it read, `$.session.repo()` and `$.session.surface()`,
     then renames once to a fixed test title by both write paths.
   - **Done when** every cell holds pass, fail or n/a from a live run, and the repo logged
     in the worktree session is the repo's name:

     | Session | Logged title equals shown title | `/rename` changes the terminal name | `set_session_title` changes the sidebar title |
     |---|---|---|---|
     | Desktop, in a worktree | | | |
     | Terminal | | | |
     | Cloud | | | |

   - **Then stop:** show the user the filled table and wait for their go-ahead.
2. **Brackets.** A pure function builds the bracket part and tells whether a title's
   brackets are stale.
   - **Done when** `claude plugin test mods/session-namer` passes these six cases: each of
     the four field combinations, a wrong-repo title, a title with no brackets.
3. **Task text.** The model call, gated on the turn count kept in `$.store`.
   - **Done when** tests with a stubbed model pass these three cases: fewer than 5 new
     turns makes zero model calls; 5 new turns makes one; an answer that is not kebab-case
     leaves the title unchanged.
4. **Theirs or the app's.** In Desktop, `set_session_title` already asks the user before
   replacing a title they typed. In the terminal, a `command.run` hook on `rename` marks a
   person-typed title as theirs, and a row above the prompt offers Rename and Keep.
   - **Done when** tests pass for both paths, and in a live terminal session `/rename foo`
     is followed by the offer and `foo` stays until Rename is pressed.
5. **Ship.** Remove the test rename, run `scripts/check.sh`, add the mod's entry to
   `CLAUDE_CODE_PLUGIN_DIRS`, open the PR.
   - **Done when** `scripts/check.sh` exits 0 and `claude plugin list` shows
     `session-namer@inline` at the worktree path.

## Reference

### What step 1 is testing

| Surface | Write path | Known so far |
|---|---|---|
| Terminal | `$.command.run({ command: 'rename', args })` | the call exists in the mod API; never run with `rename` |
| Desktop | `set_session_title` with `session_id: "self"`, through `$.mcp.call` | the tool exists; a mod reaching it is unproven |
| Cloud | the same mod | whether a cloud session loads the mod is unproven |
| Claude chat | none | outside this plan: a mod is a Claude Code plugin, and no rename route for a chat was found |

### Found by running, 2026-12-28

- The Desktop title and the `claude agents --json` `name` are separate values: one session's
  title was cut at a different length in each. This is why every rename writes both.
- Desktop records who set a title: `list_sessions` labels each "auto-generated title" or
  "title set by an agent".
- `$.session` has no title field and no title setter (grep of the mod types for `title` and
  `rename`). The mod reads its title from `claude agents --json`, matched on `$.session.id()`.
- Classic `settings.json` hooks have no timer event in the part of the event list read
  (`ClassicResultFields`); the timer is the mod's `$.clock.every`.

### Step 1 results, 2026-12-28 and 2026-12-29

| Session | Logged title equals shown title | `/rename` changes the terminal name | `set_session_title` changes the sidebar title |
|---|---|---|---|
| Desktop, in a worktree | pass | pass | pass |
| Terminal | pass | pass | n/a |
| Cloud | fail | pass, for the container's name only | n/a for the app's tool; the cloud's own tool: not run |

A cell is n/a where the session has no `ccd_session_mgmt` server, so the call under test
cannot be made at all.

**The call that works in Desktop:** `$.mcp.call("ccd_session_mgmt", "set_session_title",
{ session_id: "self", title })`, plain, with no `asApp`. It answered `Renamed this session to
"namer-test-app[claude-mod-ity]" (was "namer-test[claude-mod-ity]").`

**The two writes are not equal in Desktop.** `set_session_title` changes both names.
`/rename` changes only the Claude Code name and leaves the sidebar title behind:

| After | `claude agents --json` | Sidebar (`get_session`) |
|---|---|---|
| `set_session_title` to `namer-test-app[claude-mod-ity]` | `namer-test-app[claude-mod-ity]` | `namer-test-app[claude-mod-ity]` |
| then `/rename` to `namer-test[claude-mod-ity]` | `namer-test[claude-mod-ity]` | `namer-test-app[claude-mod-ity]` |

The split is not lag: 13 minutes later the two names still differed. So in Desktop
`set_session_title` alone sets both names, and `/rename` adds nothing the app's call has
not already written. The two only disagree when they are given different titles.

Each `/rename` from the mod also ended a turn in the test session, and the app sent the
session that started it a "finished a turn ... Session renamed to" note, twice. No such
note came for `set_session_title`.

**Terminal** (Claude Code 2.1.357, the verify-mods harness, run `namer-term`; screens in
`~/.local/state/claude-mod-ity-verify/namer-term/`):

- Title: before the rename the mod logged `title read from claude agents --json:
  "Namer-test-go"`, and the terminal drew no name to compare it with. After the rename it
  logged `claude agents --json now "namer-test[claude-mod-ity]"`, the name on the prompt
  border.
- Desktop sidebar: the harness session is not one of the app's 60 newest sessions
  (`list_sessions`), so there was no sidebar title to compare.
- `/rename`: `$.command.run({ command: 'rename', args: 'namer-test[claude-mod-ity]' })`
  printed `Session renamed to: namer-test[claude-mod-ity]`. The prompt border and
  `claude agents --json` then showed that name.
- `set_session_title`: n/a. Both call shapes threw `HooksError: session-namer: $.mcp.call:
  no connected MCP tool "set_session_title" on a server named "ccd_session_mgmt"`.

**Desktop, in a worktree** (Claude Code 2.1.358, a session the user started for the test in
worktree `happy-mestorf-af676f`; the mod's lines are in
`~/.local/state/claude-mod-ity-verify/session-namer.log`):

- Title: before any rename `claude agents --json` and the app's `get_session` both gave
  `session-namer Desktop rename test`. At the start of the second run the mod logged
  `claude agents --json has "namer-test[claude-mod-ity]"; the sidebar has
  "\"namer-test[claude-mod-ity]\" (title set by an agent)..."`.
- `$.session.repo()` logged `{"root":"/home/alex/projects/claude-mod-ity","remote":
  "git@github.com:z0rd0n88/claude-mod-ity.git","internal":false,"name":null}`: `root` is
  the repo's main working tree, not the worktree folder, and `name` is null.
  `$.session.cwd()` and `$.session.root()` both gave the worktree folder.
- First run, both writes to one title: the sidebar and `claude agents --json` both showed
  `namer-test[claude-mod-ity]`. The same happened in the session that built the mod, which
  the user offered for the test by sending the marker there.
- Second run, a title per write: the table above.
- After the mod's `set_session_title` the app still labels the title "set by an agent".

**Cloud** (Claude Code 2.1.358, a cloud session the user started on the pushed branch):

- The mod loads: `The permission mode turned on mod hot-reloading for this session and the
  mods under /root/.claude/dev-mods/caf90778-... loaded`, with nobody asked.
- `/rename`: the transcript has `Session renamed to: namer-test[claude-mod-ity]` with
  `commandRun: {"command": "rename", ...}`, and `claude agents --json` in the container
  gave `"name": "namer-test[claude-mod-ity]"`.
- Title: fail. At the start of the second run the mod logged `claude agents --json has
  "claude-mod-ity-53"`, while the app lists the session as `session-namer cloud load test`.
  The mod reads the container's name, which is not the title the app shows.
- `/rename` reaches only the container. Eight minutes after the first run's rename the app
  still listed `session-namer cloud load test` (`ListAgents`), and 22 minutes after it
  still did. The container's name did not last either: its Claude process restarted
  between the runs (pid 372, then 13413) and the second run started from
  `claude-mod-ity-53`. The first run did not log its starting name, so "back to" is a guess.
- `set_session_title` on `ccd_session_mgmt`: n/a. Both call shapes threw `HooksError:
  session-namer: $.mcp.call: no connected MCP tool "set_session_title" on a server named
  "ccd_session_mgmt"`, the terminal's error.
- The cloud session has title tools of its own on another server:
  `mcp__claude-code-remote__set_session_title` (`{ session_id, title }`, the id starting
  `session_`) and `mcp__claude-code-remote__get_session` (no argument for the calling
  session), which answered `"title":"session-namer cloud load test"`. **Not run:** the
  test build was changed to try them, but it never acted again in the cloud session, in a
  rerun and after the marker was sent again by a message from this session. Two causes
  are open: that message is stored with `isMeta: true` and `origin.kind: "peer"` and may
  not come back from `$.session.messages`, or the third copy of the mod did not load. The
  user typing the marker in that session would tell them apart.
- The mod's `get_session` call on `ccd_session_mgmt` did not throw there and logged "no
  label". What answered it is unexplained.
- `$.session.repo()` logged `{"root":"/home/user/claude-mod-ity","remote":
  "https://github.com/z0rd0n88/claude-mod-ity","internal":false,"name":null}`.

**How the mod was loaded:**

- Desktop loads a mod from `CLAUDE_CODE_PLUGIN_DIRS` in `~/.claude/settings.json`, and a
  hook there refuses an edit on `main`: the entry needs a ClaudeConfig PR. A project's
  settings cannot carry it. Each test session copied the mod into its own session mods
  folder (`~/.claude/dev-mods/<session id>/`) instead, which loads it in that session only.
- The test build renames only a session whose prompt holds `namer-test-go` on a line of
  its own.

**What the run contradicts or adds:**

- "Every rename writes both names" was the user's decision, so it is theirs to revisit:
  in Desktop the app's call alone writes both, and the extra `/rename` costs a turn, a
  note to the parent session and a hidden message to the model.
- `$.session.repo()` answers an object or null, not a name: `{ root, remote, internal,
  name }`. `name` was null in the worktree session, so the `repo` field is the last part
  of `root` (the main working tree's, so a worktree gives the repo's name) or of `remote`.
  The terminal run was outside git and logged `null`.
- A mod can read the sidebar title: `$.mcp.call("ccd_session_mgmt", "get_session",
  { session_id: "self" })` answers the title and a label saying who set it. Step 4 can
  use that label in Desktop.
- A rename is not free. `/rename` resolved with `context: ["<system-reminder>The user named
  this session "namer-test[claude-mod-ity]". ...`, a hidden message the model reads on its
  next request. "Brackets stale ... costs no tokens" is wrong by that much, and the model is
  told the user chose the name.
- The transcript already records who named a session: an `ai-title` row for the app's name,
  a `custom-title` row after `/rename`. A mod's `/rename` writes `custom-title` too, so step
  4 must mark its own renames to tell them from the person's.
- `$.command.run` is queued until the session is idle: `/rename` ran after both
  `$.mcp.call` attempts had answered.
- A row of `claude agents --json` can have no `name`.
- The goal's "every session" is unproven for cloud sessions: the mod loads there, but
  `/rename` does not change the title the app shows, and the one tool that might,
  `claude-code-remote`'s `set_session_title`, is untested.
- `$.session.surface()` is deprecated. `$.session.surfaces()` gave `["terminal"]` in the
  terminal, `[]` in the Desktop session (`surface()` null) and `["desktop"]` in the cloud
  session. It does not tell which write path a session has; the `$.mcp.call` error does.
- The engine leads each `$.ui.log` line with the mod's name. The terminal keeps the lines
  in the transcript as `system` rows; Desktop and cloud sessions keep none, so a mod that
  must leave a record there writes a file.
- `claude plugin test` exits 1 for a mod with no tests, so `scripts/check.sh` fails on this
  branch until step 2 adds them.

### If step 1 fails

- **`/rename` from a mod is refused:** terminal names stay as they are; report it.
- **A mod cannot reach `set_session_title`:** Desktop cannot tell the user's titles from
  the app's. Put the choice to the user: suggest-only for those titles, or one watcher
  session that renames with the app's tool at one agent turn per tick.

### Cost and reach

- Sessions load the mod at start, so sessions already open pick it up on restart.
- Per tick and session: one `claude agents --json` and one `gh pr view`. With 14 sessions,
  28 short processes every 4 minutes.

### Assumptions to confirm with the user

- "Bob case", heard on the voice call, is read as kebab-case.
- A session with an issue and no PR shows no `issue` field.
- The interval is fixed at 4 minutes, inside the 3 to 5 asked for.
