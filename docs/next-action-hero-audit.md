# Next Action Hero: suggestion audit (2026-12-13)

This audits 0.1.2. The fixes are in [#30](https://github.com/z0rd0n88/claude-mod-ity/pull/30) (0.1.3).

**Headline:** when the band is the only row of buttons on screen in Desktop, people click it on **41% of answers that show it** (43 of 106). Two situations pull the total down:
- **Next to Desktop's next-step box**, when both show on the same answer, the box gets 103 clicks and the band 8.
- **In the terminal**, the band gets 2 clicks from 71 bands, but the same button text was typed by hand 11 times. People want those choices; the click path isn't working for them.

## Method

- **Corpus:** every main-agent answer in `~/.claude/projects/**/*.jsonl` that a human prompt follows, from 2026-11-23 15:21 UTC (0.1.2 installed) to 2026-12-13. Subagent files are skipped.
- **Buttons shown:** each answer is replayed through 0.1.2's `findChoices`, the code that ran then.
- **Click:** a prompt tagged `origin: {kind: "plugin", name: "next-action-hero"}`. The engine tags every button press this way, so no text matching is involved.
- **Dedupe:** on `promptId`, because resumed sessions copy earlier entries.
- **Dropped:** prompts with no human origin (37 compaction summaries and app notices).
- **Box:** Desktop's next-step box is a turn whose `wrap_up` call carried labelled `actions`. A box click is a prompt equal to one of those labels; the app doesn't tag these.
  - A `wrap_up` with only a recap draws no box. 51 bands appeared on recap-only turns and got 21 clicks, so they count as "band alone".
- **Scripts** (session scratchpad, not committed): `analyze.mjs` (surface table), `rules.mjs` (per-rule table and probes), `crosstab.mjs` (findings by surface), `samples.mjs` (examples). `node analyze.mjs [since-ISO]` rebuilds the data first.

**Caveat:** this is one user's sessions. Their rules make Claude end most replies with a `Next:` line and use the box, so the Done/Go ahead and `say "X"` rates depend on that setup. A stock Claude writes more "Want me to…?", "A, or B?" and numbered lists.

## Numbers

| surface | answers | band shown | band clicks | rate | typed button text instead |
|---|---|---|---|---|---|
| Desktop, band alone | 258 | 106 | 43 | **40.6%** | 1 |
| Desktop, box on the same answer | 261 | 149 | 8 (box: 103) | 5.4% | 2 |
| Terminal (CLI) | 104 | 71 | 2 | 2.8% | 11 |
| All | 623 | 326 | 53 | 16.3% | 14 |

Click rate by the rule that made the button (all surfaces):

| rule | answers | clicked | rate |
|---|---|---|---|
| quoted reply, `say "X"` | 63 | 15 | 23.8% |
| list sentence → `Start with …` | 20 | 4 | 20.0% |
| inline `pick A, B or C` | 6 | 1 | 16.7% |
| `Next:` line → Done / Go ahead | 99 | 13 | 13.1% |
| yes/no question → Yes / No | 158 | 19 | 12.0% |

**Demand:** 350 of 623 replies (56%) were four words or fewer, the kind a button could send.

## Findings, ranked by evidence

1. **The band competes with Desktop's next-step box and loses.** 149 answers showed both. The box got 103 clicks, the band 8.
   - The band's worst output also lives here. 113 of the 119 Yes/No bands on an "A, or B?" question were box turns, where "Yes" doesn't say which option you mean and the box's buttons name both.
   - **Fix:** don't draw the band on a turn whose `wrap_up` carried labelled actions. Not on every `wrap_up`: recap-only turns had 51 bands and 21 clicks.
   - **Untested:** whether a `tool.call` hook sees the app's `mcp__ccd_turn__wrap_up` and its `actions`. Probe that first.
2. **Terminal users want the choices but don't click.** 71 bands got 2 clicks, while the button text was typed by hand 11 times.
   - **Hypothesis, not established:** the band isn't obviously interactive in the TUI. The `AbovePrompt` type docs say a click or ctrl+x tab focuses it, and nothing on screen says so.
   - **Fix:** a short key hint on the terminal surface, or numbered buttons. Check it in a real terminal session.
3. **Questions that get no band, outside the box:** 23 answers ending in "?" got none (22 Desktop, 1 CLI). Another 8 got a pick-like reply ("yes", "go", "3") with no band. Shapes missed (probes below):
   - "Reply with the number" over a numbered list: the cue line doesn't end in `?`.
   - `reply "X"` / `type "X"`: `SAY` matches only `say`.
   - Plain yes/no questions: "Have you copied the code?", "Send this reply?".
4. **Buttons that answer the wrong thing.**
   - **Done on a reply.** A `Next:` line that asks for a reply gets Done: `Next: reply "keep", "redact" or "drop"` should give three buttons; `Next: reply with a colour name` should give none. Done on a `Next:` task is deliberate (test "a Next: line asking you to do something gets Done"). The gap is telling a task from a reply.
   - **`Start with item N`** says nothing without scrolling. 18 answers had one.
   - **Subject regex grabs prose.** "Run the full local gate (`scripts/gate.sh`, needs Docker)" becomes `Start with Run the full local gate (scripts/gate.sh,`.
   - **`PICK` splits prose.** "Next: pick one, and I'll write its brief" becomes `one` and `I'll write its brief`.
5. **Yes/No on "A, or B?" outside the box** is rare in this corpus (6 answers), but common in stock Claude replies.
   - Splitting into two clause buttons fit only 1 of the 6: the clauses run past 6 words.
   - **Fix:** show no buttons for "A, or B?" rather than Yes/No.

## Probes (current → wanted)

Synthetic inputs, one per shape above, checked against 0.1.2's `findChoices`. They're ready to use as failing tests in `tests/choices.test.tsx`.

| input | now | wanted |
|---|---|---|
| `Should I commit and push these fixes, or hold off for now?` | Yes, No | – |
| `Whose review is this? Reply with the number.` + `1. Ann` `2. Bo` | – | 1, 2 (or Ann, Bo) |
| `Next: reply "keep", "redact paths", or "drop the copy".` | Done | keep, redact paths, drop the copy |
| `Next: reply with a colour name, e.g. cyan.` | Done | – |
| `Have you copied the code?` | – | Yes, No |
| `Send this reply to support?` | – | Yes, No |
| `1. Run the full local gate (scripts/gate.sh, needs Docker).` under `Which one do you want?` | Start with Run the full local gate (scripts/gate.sh, | Start with item 1, or the first words |
| `Next: pick one, and I'll write its brief.` | Go ahead, one, I'll write its brief | – |

## Order of work

1. **Finding 1:** probe whether `tool.call` sees `wrap_up` (about 30 minutes). If it does, skip the band when the box has labelled actions.
2. **Findings 3–5:** parser fixes, with the probes as tests (about 2 hours, in `hooks/register.tsx` and `tests/choices.test.tsx`).
3. **Finding 2:** the terminal hint (about 30 minutes, plus a check in a real terminal session).
4. **Release:** bump `plugin.json`'s version, or `plugin update` skips the fix. After a week of use, rerun the scripts and compare.
