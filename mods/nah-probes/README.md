# nah-probes

**Temporary.** Four live checks that settle open questions in the next-action-hero build plan. It is not in the marketplace and will be deleted once the answers are in. Load it from a clone, run the checks, then remove it.

## Load it

1. In `~/.claude/settings.json`, add this folder to `CLAUDE_CODE_PLUGIN_DIRS` under `env`. It is a colon-separated list, so keep the entries already there:

   ```json
   { "env": { "CLAUDE_CODE_PLUGIN_DIRS": "<existing entries>:<clone>/mods/nah-probes" } }
   ```

   On Desktop via WSL, use the WSL path to the clone.
2. Start a new session: `claude` in a terminal, or a new chat in the Code tab of Claude Desktop.
3. Check it loaded: `claude plugin list` shows `nah-probes@inline`, and typing `/nah-probes` in the prompt offers the command.

Run every check below in the terminal **and** in Desktop, and note which surface gave which result.

## 1. Does a `$.ui.log` line show?

Type `/nah-probes log`.

- A line starting `nah-probes: if you can read this line in the transcript` shows in the transcript: `$.ui.log` works on that surface. The text in brackets is the surface the session start reported.
- The same text shows only as the command's answer, with no separate transcript line: commands can answer, but `$.ui.log` lines don't show there.
- Neither shows: the command didn't run. Check step 3 above.

## 2. Can a prompt hook rewrite the text, and can it tell typed from clicked?

1. Type exactly `nah-probe-rewrite` and send it.
2. Claude should receive `nah-probe-rewrite was rewritten by nah-probes (origin: {...})`. Ask Claude to repeat back the exact prompt it received if it's unclear.
3. With next-action-hero loaded too, get a button whose text is `nah-probe-rewrite` (for example, ask Claude to end its reply with `Pick one: nah-probe-rewrite, alpha or beta.`; a `Next:` line gives a Done button instead) and click it. Compare the origin with the typed one.

- The text came through rewritten: a `prompt.submit` hook can change the prompt on this surface.
- The two origins differ (for example `"kind":"composer"` against `"kind":"plugin"`): typed and clicked prompts can be told apart. If they are the same, they can't.
- Claude got plain `nah-probe-rewrite`: the rewrite didn't take. Any other prompt is never changed.

## 3. `$.store` key shapes and lost writes

Type `/nah-probes store`. It saves and reads back a plain key, a Linux path key, a Windows path key, a key holding a sha256 hex string, and a 4,000-character value, one line each:

- `ok`: the key round-tripped.
- `MISMATCH`: it saved but read back different. The line shows what came back.
- `FAILED`: the store refused it. The line shows the error.

For lost writes:

1. In one session, type `/nah-probes count reset`.
2. Open a second session (a second terminal, or a second Desktop chat) in the same folder.
3. Type `/nah-probes count` in both, as close together as you can. Each run does 50 read-pause-write increments, which takes about a second.
4. Once both answer, run `/nah-probes count` once more and subtract 50, or read the last `now` value from the slower of the two.

- 100 after both runs: no writes were lost.
- Under 100: two sessions writing the same key at once lose writes, so the build plan needs a different design for shared counters.

## 4. Can Claude run a plugin's slash command?

1. Type `/nah-probes who`. The transcript logs `nah-probes run #1 this session`, with every field of the event the command received.
2. In a normal prompt, ask Claude: `Please run the slash command /nah-probes who`.

- A second line, `run #2`, appears: Claude ran it. Compare its fields, especially `origin`, with run #1's to see how a Claude-started run is marked.
- No second line: Claude did not run the command from that prompt (it may say it can't, or run something else).

Every run of `/nah-probes` logs its event this way, so the other checks show the fields too.

## Remove it

Take the entry out of `CLAUDE_CODE_PLUGIN_DIRS` and start a new session. Its store keys (`plain`, `repo:…`, `long-value`, `count`) live only in this mod's own store.

The first time a session loads a mod from a clone, Claude Code may write a `tsconfig.json` into its folder, and `/doctor` can flag it until you restart. That's expected; delete the file or ignore it.
