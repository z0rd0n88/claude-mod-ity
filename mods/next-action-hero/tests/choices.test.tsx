import { describe, expect, test } from 'claude-code/testing'

import { findChoices } from '../hooks/register'

const BAND = {
  plugin: 'next-action-hero',
  component: 'AbovePrompt',
  props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 20, bodyColumns: 80, scroll: { offset: 0, bodyRows: 20 }, view: {} },
} as const

describe('findChoices', () => {
  test('a yes/no question gets Yes and No', () => {
    expect(findChoices('The fix is ready on the branch. Should I push it?')).toEqual(['Yes', 'No'])
    expect(findChoices('Want me to open the PR now?')).toEqual(['Yes', 'No'])
  })

  test('an inline "pick A, B, or C" gets one button per option', () => {
    expect(findChoices('Next, select between option A, B, and C.')).toEqual(['A', 'B', 'C'])
    expect(findChoices('Pick one: merge, rebase or squash.')).toEqual(['merge', 'rebase', 'squash'])
  })

  test('a list of open decisions at the end of the answer gets one button per item', () => {
    const answer = [
      'CI on `main` passed. These are still open:',
      '',
      '- [api#1163](https://x) needs your call: should I fix the cursor 503 bug?',
      '- #1042 needs your pick of logging option.',
      '- #1107 bullet 2 is still waiting on your decision.',
    ].join('\n')
    expect(findChoices(answer)).toEqual(['Start with api#1163', 'Start with #1042', 'Start with #1107'])
  })

  test('a list is offered by a bold “Options:” above it or a “Which one?” below it', () => {
    expect(findChoices('**Options:**\n- merge\n- rebase')).toEqual(['merge', 'rebase'])
    expect(findChoices('I found two ways to fix it.\n\n1. Patch the parser\n2. Rewrite the lexer\n\nWhich one would you like?')).toEqual(['Patch the parser', 'Rewrite the lexer'])
  })

  test('an inline pick ends where Claude says what it will do', () => {
    expect(findChoices('Pick one: red or blue, and I’ll start.')).toEqual(['red', 'blue'])
  })

  test('a list of short options keeps each option', () => {
    expect(findChoices('Which one?\n- merge\n- rebase')).toEqual(['merge', 'rebase'])
  })

  test('a decision with no #ref is picked by its subject, else its opening words, else its place in the list', () => {
    expect(findChoices('Still open:\n- the logging option needs your pick.\n- #12 needs your call.')).toEqual(['Start with the logging option', 'Start with #12'])
    expect(findChoices('Still open:\n- #12 needs your call.\n- how the logs should rotate.')).toEqual(['Start with #12', 'Start with how the logs should rotate'])
  })

  // Session logs: "Done" on a plain Next: task was clicked 7 times in 3 weeks; the button is the report.
  test('a Next: task gets Done, never a copy of the line', () => {
    expect(findChoices('Merged.\n\nNext: run the migration on staging.')).toEqual(['Done'])
    expect(findChoices('Next: restart that other session so it picks up the change.')).toEqual(['Done'])
  })

  test('a Next: line asking you to pick or type a reply gets nothing: the reply needs your words', () => {
    expect(findChoices('Next: reply with a colour name, e.g. `cyan`.')).toEqual([])
    expect(findChoices('Next: pick one, and I’ll write its brief.')).toEqual([])
  })

  test('a Next: task that pastes something somewhere gets Done; pasting back or telling Claude something needs your words', () => {
    expect(findChoices('Next: open a new session in the repo and paste the prompt above.')).toEqual(['Done'])
    expect(findChoices('Next: run the block and paste the five result lines here.')).toEqual([])
    expect(findChoices('Next: tell me the shortcut and a colour, and I’ll draw it.')).toEqual([])
    expect(findChoices('Next: tell me whether to design an icon for the hotkey too.')).toEqual([])
    expect(findChoices('Next: merge #160, or tell me to run the check first.')).toEqual([])
    expect(findChoices('Next: decide whether to keep the two edits.')).toEqual([])
  })

  test('a quote after “need to say” is still a reply', () => {
    expect(findChoices('It wakes me on the next change, so you don’t need to say "watch it" again.')).toEqual(['watch it'])
  })

  test('quoted replies after reply or tell me become buttons, every one of them', () => {
    expect(findChoices('Next: reply "keep", "redact paths", or "drop the copy".')).toEqual(['keep', 'redact paths', 'drop the copy'])
    expect(findChoices('Next: tell me "looks good" or what to change.')).toEqual(['looks good'])
    expect(findChoices('Next: say "all" to update every skill, or "remove stale" to clean up those 4.')).toEqual(['all', 'remove stale'])
  })

  test('a numbered list under “reply with the number” is a choice', () => {
    expect(findChoices('Whose review is this? Reply with the number.\n1. Ann\n2. Bo')).toEqual(['Ann', 'Bo'])
  })

  test('a closing have/did/does question gets Yes and No; the same mid-answer is prose', () => {
    expect(findChoices('The login waits until 5:10. Have you copied the code?')).toEqual(['Yes', 'No'])
    expect(findChoices('Does the header look right?')).toEqual(['Yes', 'No'])
    expect(findChoices('Did it pass? It did: all 40 tests are green.')).toEqual([])
  })

  test('a list sentence is picked by its opening words, never a cut-off clause', () => {
    const answer = 'Which one do you want?\n1. Run the full local gate (`scripts/gate.sh`, needs Docker).\n2. Run `./gradlew build` for this worktree, through the wrapper.'
    expect(findChoices(answer)).toEqual(['Start with Run the full local gate', 'Start with Run ./gradlew build for this worktree'])
  })

  test('a Next: line asking you to check something gets It worked and It didn’t work', () => {
    const answer = 'Next: to check the desktop Code tab yourself, after updating, ask any desktop session to reply "Merge now, or wait?" and look above the prompt for two buttons.'
    expect(findChoices(answer)).toEqual(['It worked', 'It didn’t work'])
    expect(findChoices('Next: run `npm run dev`, open `/login` and confirm the magic link signs you in.')).toEqual(['It worked', 'It didn’t work'])
  })

  test('a Next: line asking you to paste something gets nothing: the reply needs your text', () => {
    expect(findChoices('Next: run `npm test` and paste the first failing line.')).toEqual([])
  })

  test('a Next: line naming what Claude will do gets Go ahead', () => {
    const answer = 'Next: when the work unit finishes, I’ll commit its changes and start the review unit. I’ll report phase 4’s result before starting phase 5.'
    expect(findChoices(answer)).toEqual(['Go ahead'])
  })

  test('a Next: line asking you to do something gets Done', () => {
    expect(findChoices('If it stops, tell me which key.\n\nNext: run the command above and tell me when it’s done.')).toEqual(['Done'])
  })

  test('a quoted reply to say becomes the button, not the whole Next line', () => {
    expect(findChoices('Next: say “push” and I’ll push the branch and open one PR.')).toEqual(['push'])
    expect(findChoices('Next: say "push and merge" and I’ll open the PR.')).toEqual(['push and merge'])
    expect(findChoices('Every guard fix needs your review. Say “go” and I’ll start on X1.')).toEqual(['go'])
  })

  // The screenshots: each expects exactly what was highlighted yellow.
  test('screenshot 1: a list of what changed is not a choice; only “push” is', () => {
    const answer = [
      'The pruner can now trim normal Bash output: anything over 3,000 estimated tokens, which is about 10,500 characters. This is committed but not live until the branch merges into `main`.',
      '',
      '- **What changed:** `MIN_OUTPUT_TOKENS` went from 10,000 to 3,000 in [pruner/src/output.ts:5](pruner/src/output.ts:5).',
      '- **Tests:** A new test checks that a 14,000-character build log gets trimmed. All 345 pruner tests pass, and `check.sh` passes.',
      '- **Docs:** Updated the limit in the main `README.md`.',
      '',
      'I didn’t remove the `Math.max` floor, which goes against what I proposed. Say so if you want the floor gone anyway.',
      '',
      'Next: say “push” and I’ll push the branch and open one PR covering both fixes.',
    ].join('\n')
    expect(findChoices(answer)).toEqual(['push'])
  })

  test('screenshot 2: a Next: line that lists the work hands the choice to “go”', () => {
    const answer = [
      '**Next:** the guard gaps in [mobile-app#94](https://x), starting with its two HIGH items:',
      '',
      '- **X1:** `CONSTRAINTS.md` can be weakened without the guard noticing.',
      '- **X2:** a `//` inside a string hides the rest of the line from the checks.',
      '',
      'Every guard fix turns the floor-guard check red by design and needs your review. Say “go” and I’ll start on X1 and X2 in a new worktree.',
      '',
      'Links:',
      'mobile-app#107 — https://x/107',
    ].join('\n')
    expect(findChoices(answer)).toEqual(['go'])
  })

  test('screenshot 5: a Next: line Claude offers to do gets Go ahead', () => {
    const answer = [
      'One thing to watch: those scores are close together. The model scored every chunk between 0.52 and 0.74, all above the 0.2 drop floor.',
      '',
      'Next: tick the last test-plan box on [acme/app#73](https://x) — it’s the one that says “After merge”. Or say so and I’ll tick it.',
    ].join('\n')
    expect(findChoices(answer)).toEqual(['Go ahead'])
  })

  test('a choice too long to show whole is dropped, and hidden characters are cleared', () => {
    expect(findChoices(`Which one?\n- ${`${'x'.repeat(30)} `.repeat(6)}`)).toEqual([])
    expect(findChoices(`Still open:\n- ${'the very long '.repeat(5)}option needs your pick.`)).toEqual(['Start with item 1'])
    expect(findChoices('Next: say “go\u202e” and I’ll start.')).toEqual(['go'])
  })

  test('a closing “A, or B?” gets one button per option', () => {
    expect(findChoices('Read profiles (api#1300) next, or stop here for now?')).toEqual(['Read profiles (api#1300) next', 'Stop here for now'])
    expect(findChoices('Start search now, or not now?')).toEqual(['Start search now', 'Not now'])
    expect(findChoices('Which outline next: search, or push alerts?')).toEqual(['Search', 'Push alerts'])
    expect(findChoices('Do signup/auth next on one form, or stop here for now?')).toEqual(['Do signup/auth next on one form', 'Stop here for now'])
    expect(findChoices('Tests pass.\n\nMerge now, or wait for review?')).toEqual(['Merge now', 'Wait for review'])
  })

  test('a yes/no opener with “or” offers the two options, not Yes and No', () => {
    expect(findChoices('Should I resolve the #1296 conflict with main, or leave it?')).toEqual(['Resolve the #1296 conflict with main', 'Leave it'])
    expect(findChoices('Do you want me to merge it, or wait?')).toEqual(['Merge it', 'Wait'])
    expect(findChoices('Do you want me to take a screenshot, or would you rather try it yourself?')).toEqual(['Take a screenshot', 'Try it yourself'])
  })

  test('an “or” whose halves are questions gets Yes and No, not a question as a button', () => {
    expect(findChoices('Do you want me to check anything else, or is a restart enough?')).toEqual(['Yes', 'No'])
    expect(findChoices('Is the config what you want here, or something else?')).toEqual(['Yes', 'No'])
  })

  test('a closing “A, B, or C?” gets one button per option', () => {
    expect(findChoices('What should I verify: a Gradle test, the Docker setup, or something else?')).toEqual(['A Gradle test', 'The Docker setup', 'Something else'])
    expect(findChoices('Which next: a Gradle test, the Docker or Podman setup, or something else?')).toEqual(['A Gradle test', 'The Docker or Podman setup', 'Something else'])
    expect(findChoices('Should I use Redis, Postgres or SQLite?')).toEqual(['Use Redis', 'Postgres', 'SQLite'])
  })

  test('a closing “A or B?” with no comma gets the two options; “or not” is a plain yes/no', () => {
    expect(findChoices('Should I merge it now or wait for review?')).toEqual(['Merge it now', 'Wait for review'])
    expect(findChoices('Do you want tabs or spaces?')).toEqual(['Tabs', 'Spaces'])
    expect(findChoices('Should I merge it or not?')).toEqual(['Yes', 'No'])
    expect(findChoices('Should I fix the one or two failing tests?')).toEqual(['Yes', 'No'])
  })

  test('a question Claude answers itself is prose', () => {
    expect(findChoices('Should we cache this? No, the data changes every second. I left it uncached.')).toEqual([])
    expect(findChoices('**Can we trust the lock file?** Yes. It is written atomically.')).toEqual([])
  })

  test('a list under a heading or a why/how/what-changed question explains; it offers nothing', () => {
    expect(findChoices('### Why did it fail?\n\n- the token expired\n- the retry loop never backed off\n\nI fixed both.')).toEqual([])
    expect(findChoices('What changed?\n- a new test\n- the timeout')).toEqual([])
    expect(findChoices('How do you run it?\n- install it\n- start it')).toEqual([])
  })

  test('a quote is a reply only when Claude tells you to say it', () => {
    expect(findChoices('The logs say "connection refused" every minute.')).toEqual([])
    expect(findChoices('The field is of type "string".')).toEqual([])
    expect(findChoices('After stage 5, say "watch it" and I’ll follow the job.')).toEqual(['watch it'])
    expect(findChoices('Register the key. Then say "go".')).toEqual(['go'])
  })

  test('pick, choose and decide in prose offer nothing', () => {
    expect(findChoices('I had to choose between speed and safety, so I kept the lock.')).toEqual([])
    expect(findChoices('You can decide later, tests and docs are done.')).toEqual([])
    expect(findChoices('Right-click the shortcut, choose Properties, and look at the "Shortcut key" field.')).toEqual([])
    expect(findChoices('Tell me and I’ll pick up at step 2 (fork and branch), in `/home/u/repo/`.')).toEqual([])
  })

  // A click submits the text as the person's own prompt, and the text comes from a reply that may quote a file or a web page.
  test('a choice that opens like a slash command or a shell line is never a button', () => {
    expect(findChoices('Say "/clear" to reset the session.')).toEqual([])
    expect(findChoices('Say "!rm -rf build" to clean up.')).toEqual([])
    expect(findChoices('Which one?\n- `/compact`\n- `@secrets.env`\n- `&deploy`\n- # always approve\n- #12\n- merge')).toEqual(['#12', 'merge'])
  })

  test('underscores in a file name reach the prompt', () => {
    expect(findChoices('Which file?\n- `__init__.py`\n- `_private.py`')).toEqual(['__init__.py', '_private.py'])
  })

  test('tilde and unclosed code fences, table rows and headings hold no choices', () => {
    expect(findChoices('~~~\nShould I push?\n~~~\nAll good.')).toEqual([])
    expect(findChoices('Run this:\n```\nShould I push?')).toEqual([])
    expect(findChoices('| Step | Result |\n|---|---|\n| Next: | deployed |')).toEqual([])
    expect(findChoices('## Next: steps\n\nNothing left.')).toEqual([])
  })

  test('a yes/no question after a lead-in still gets Yes and No', () => {
    expect(findChoices('I haven’t made that change. Question for you: should I open a small PR with it?')).toEqual(['Yes', 'No'])
  })

  test('“whichever you pick, …” is prose, not a pick', () => {
    expect(findChoices('Whichever you pick, they’ll see your open PRs, branch names and the job list.')).toEqual([])
  })

  test('a closing “A, or B?” above a Links footer still counts', () => {
    expect(findChoices('Start search now, or not now?\n\nLinks:\napi#1300 — https://x/1300\napi#1301 — https://x/1301')).toEqual(['Start search now', 'Not now'])
  })

  test('an “or” question that is not the closing line, has no “, or”, is too long, or sits in code gets nothing', () => {
    expect(findChoices('Merge now, or wait?\n\nTests pass.')).toEqual([])
    expect(findChoices('Why does this fail?')).toEqual([])
    expect(findChoices(`${'very long option '.repeat(10)}, or stop?`)).toEqual([])
    expect(findChoices('Done, or?')).toEqual([])
    expect(findChoices('Tests pass.\n```\nMerge now, or wait?\n```')).toEqual([])
    expect(findChoices('Should I rerun it once the key is exported (Yes, or Not now)?')).toEqual(['Yes', 'No'])
  })

  test('a reply with no question or choices gets nothing', () => {
    const answer = [
      'Scores landed between 0.52 and 0.74.',
      '',
      'Changes:',
      '- the limit went from 10,000 to 3,000.',
      '- all 345 tests pass.',
      '```',
      'Should I? Next: nothing',
      '```',
    ].join('\n')
    expect(findChoices(answer)).toEqual([])
  })
})

describe('the band', () => {
  test('shows the last answer’s choices on Desktop and a click sends one as the prompt', async ($, on) => {
    const sent: string[] = []
    on('turn.complete', () => ({ text: '' }))
    on('prompt.submit', (_, e) => {
      sent.push(e.text)
      return { text: e.text }
    })
    on('ui.render', (_, e) => {
      const { Text } = _.ui.resolve(e)
      return <Text>engine</Text>
    })

    await $.turn.complete({ answer: 'Should I push it?', durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer' })

    const band = await $.ui.mount({ ...BAND, surface: 'desktop' })
    expect(await band.find({ type: 'Button', key: 'choice-0', text: '𝔜𝔢𝔰' })).toBeDefined()
    expect(await band.find({ type: 'Button', key: 'choice-1', text: '𝔑𝔬' })).toBeDefined()

    await band.press({ key: 'choice-0' })
    for (let i = 0; i < 50 && !sent.length; i++) await Promise.resolve()
    expect(sent).toEqual(['Yes'])
    expect(await band.find({ type: 'Button', key: 'choice-0' })).toBeUndefined()
    await band.unmount()
  })

  test('labels are in Fraktur, gap capitals included, while a click sends the plain text', async ($, on) => {
    const sent: string[] = []
    on('turn.complete', () => ({ text: '' }))
    on('prompt.submit', (_, e) => {
      sent.push(e.text)
      return { text: e.text }
    })

    await $.turn.complete({ answer: 'Pick one: Rebase or Close 18.', durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer' })

    const band = await $.ui.mount({ ...BAND, surface: 'desktop' })
    expect(await band.find({ type: 'Button', key: 'choice-0', text: 'ℜ𝔢𝔟𝔞𝔰𝔢' })).toBeDefined()
    expect(await band.find({ type: 'Button', key: 'choice-1', text: 'ℭ𝔩𝔬𝔰𝔢 18' })).toBeDefined()

    await band.press({ key: 'choice-1' })
    for (let i = 0; i < 50 && !sent.length; i++) await Promise.resolve()
    expect(sent).toEqual(['Close 18'])
    await band.unmount()
  })

  test('writes no log unless the log setting is on', async ($, on) => {
    const files: string[] = []
    on('env.get', () => ({ value: '/home/u' }))
    on('clock.now', () => ({ value: 0 }))
    on('fs.write', (_, e) => {
      files.push(e.path)
      return { value: undefined }
    })
    on('turn.complete', () => ({ text: '' }))
    on('prompt.submit', (_, e) => ({ text: e.text }))

    await $.turn.complete({ answer: 'Should I push it?', durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer' })
    const band = await $.ui.mount({ ...BAND, surface: 'desktop' })
    await band.press({ key: 'choice-0' })
    for (let i = 0; i < 50; i++) await Promise.resolve()
    await band.unmount()
    expect(files).toEqual([])
  })

  test('with the log setting on, logs each reply with its buttons, and each click, one file per entry', { options: { log: true } }, async ($, on) => {
    const files = new Map<string, string>()
    on('env.get', (_, e) => ({ value: e.name === 'HOME' ? '/home/u' : undefined }))
    on('clock.now', () => ({ value: Date.UTC(2026, 11, 10, 20, 22, 30, 5) }))
    on('fs.write', (_, e) => {
      files.set(e.path, e.text)
      return { value: undefined }
    })
    on('turn.complete', () => ({ text: '' }))
    on('prompt.submit', (_, e) => ({ text: e.text }))

    await $.turn.complete({ answer: 'Start search now, or not now?', durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer' })
    const band = await $.ui.mount({ ...BAND, surface: 'desktop' })
    await band.press({ key: 'choice-1' })
    for (let i = 0; i < 50 && files.size < 2; i++) await Promise.resolve()
    await band.unmount()

    const dir = '/home/u/.claude/logs/next-action-hero/2026-12-10'
    expect([...files.keys()]).toEqual([`${dir}/202230.005-t1-turn.json`, `${dir}/202230.005-t1-click.json`])
    expect(JSON.parse(files.get(`${dir}/202230.005-t1-turn.json`)!)).toEqual({
      at: '2026-12-10T20:22:30.005Z',
      kind: 'turn',
      turnId: 't1',
      answer: 'Start search now, or not now?',
      choices: ['Start search now', 'Not now'],
    })
    expect(JSON.parse(files.get(`${dir}/202230.005-t1-click.json`)!)).toEqual({
      at: '2026-12-10T20:22:30.005Z',
      kind: 'click',
      turnId: 't1',
      picked: 'Not now',
      choices: ['Start search now', 'Not now'],
    })
  })

  // Desktop's next-step box (the app's wrap_up tool) draws its own buttons; beside it the band got 8 clicks to the box's 103.
  test('yields to Desktop’s next-step box when the turn gave it buttons, not when it gave only a recap', async ($, on) => {
    on('turn.complete', () => ({ text: '' }))
    on('tool.call', () => ({ result: { content: [] } }))

    await $.tool.call({ tool: 'mcp__ccd_turn__wrap_up', recap: 'Fixed.', ask: 'Merge it?', actions: [{ label: 'Yes, merge' }] })
    await $.turn.complete({ answer: 'Should I merge it?', durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer' })
    const boxed = await $.ui.mount({ ...BAND, surface: 'desktop' })
    expect(await boxed.find({ type: 'Button' })).toBeUndefined()
    await boxed.unmount()

    await $.tool.call({ tool: 'mcp__ccd_turn__wrap_up', recap: 'Fixed.' })
    await $.turn.complete({ answer: 'Should I merge it?', durationMs: 1, isAborted: false, turnId: 't2', reason: 'answer' })
    const alone = await $.ui.mount({ ...BAND, surface: 'desktop' })
    expect(await alone.find({ type: 'Button', key: 'choice-0' })).toBeDefined()
    await alone.unmount()
  })

  test('a subagent’s answer and its wrap_up change nothing in the band', async ($, on) => {
    on('turn.complete', () => ({ text: '' }))
    on('tool.call', () => ({ result: { content: [] } }))

    await $.tool.call({ tool: 'mcp__ccd_turn__wrap_up', agentId: 'a1', recap: 'Sub.', actions: [{ label: 'Go' }] })
    await $.turn.complete({ answer: 'Should I push it?', durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer' })
    await $.turn.complete({ answer: 'All tests pass.', durationMs: 1, isAborted: false, turnId: 't2', reason: 'answer', agentId: 'a1' })

    const band = await $.ui.mount({ ...BAND, surface: 'desktop' })
    expect(await band.find({ type: 'Button', key: 'choice-0' })).toBeDefined()
    await band.unmount()
  })

  test('a typed prompt clears the buttons', async ($, on) => {
    on('turn.complete', () => ({ text: '' }))
    on('prompt.submit', (_, e) => ({ text: e.text }))
    await $.turn.complete({ answer: 'Should I push it?', durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer' })
    await $.prompt.submit({ text: 'something else', wait: false, origin: { kind: 'composer' } })
    const band = await $.ui.mount({ ...BAND, surface: 'desktop' })
    expect(await band.find({ type: 'Button' })).toBeUndefined()
    await band.unmount()
  })

  test('on the terminal the band says how to reach its buttons', async ($, on) => {
    on('turn.complete', () => ({ text: '' }))
    await $.turn.complete({ answer: 'Should I push it?', durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer' })
    const band = await $.ui.mount({ ...BAND, surface: 'terminal' })
    expect(await band.find({ type: 'Text', text: 'ctrl+x tab to pick' })).toBeDefined()
    await band.unmount()
  })

  test('draws nothing after an answer with no choices, or while Claude is working', async ($, on) => {
    on('turn.complete', () => ({ text: '' }))
    on('ui.render', (_, e) => {
      const { Text } = _.ui.resolve(e)
      return <Text>engine</Text>
    })

    await $.turn.complete({ answer: 'Should I push it?', durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer' })
    const working = await $.ui.mount({ ...BAND, props: { ...BAND.props, isWorking: true }, surface: 'desktop' })
    expect(await working.find({ type: 'Button' })).toBeUndefined()
    await working.unmount()

    await $.turn.complete({ answer: 'All tests pass.', durationMs: 1, isAborted: false, turnId: 't2', reason: 'answer' })
    const band = await $.ui.mount({ ...BAND, surface: 'desktop' })
    expect(await band.find({ type: 'Button' })).toBeUndefined()
    await band.unmount()
  })
})
