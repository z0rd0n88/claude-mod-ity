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
      '- [VistaMobileBE#1163](https://x) needs your call: should I fix the cursor 503 bug?',
      '- #1042 needs your pick of logging option.',
      '- #1107 bullet 2 is still waiting on your decision.',
    ].join('\n')
    expect(findChoices(answer)).toEqual(['Start with VistaMobileBE#1163', 'Start with #1042', 'Start with #1107'])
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

  test('a Next: task that pastes something somewhere gets Done; one that asks you what to change still lets Claude go ahead', () => {
    expect(findChoices('Next: open a new session in vbe and paste the prompt above.')).toEqual(['Done'])
    expect(findChoices('Next: start a new session, then tell me what looks off and I’ll adjust it.')).toEqual(['Go ahead'])
  })

  test('a quote after “need to say” is still a reply', () => {
    expect(findChoices('It wakes me on the next change, so you don’t need to say "watch it" again.')).toEqual(['watch it'])
  })

  test('quoted replies after reply or type become buttons, every one of them', () => {
    expect(findChoices('Next: reply "keep", "redact paths", or "drop the copy".')).toEqual(['keep', 'redact paths', 'drop the copy'])
    expect(findChoices('Type “merge 12” to land it.')).toEqual(['merge 12'])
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
      '**Next:** the guard gaps in [Flutter-mobile-app#94](https://x), starting with its two HIGH items:',
      '',
      '- **X1:** `CONSTRAINTS.md` can be weakened without the guard noticing.',
      '- **X2:** a `//` inside a string hides the rest of the line from the checks.',
      '',
      'Every guard fix turns the floor-guard check red by design and needs your review. Say “go” and I’ll start on X1 and X2 in a new worktree.',
      '',
      'Links:',
      'Flutter-mobile-app#107 — https://x/107',
    ].join('\n')
    expect(findChoices(answer)).toEqual(['go'])
  })

  test('screenshot 5: a Next: line Claude offers to do gets Go ahead', () => {
    const answer = [
      'One thing to watch: those scores are close together. Jev scored every chunk between 0.52 and 0.74, all above the 0.2 drop floor.',
      '',
      'Next: tick the last test-plan box on [z0rd0n88/JevDev#73](https://x) — it’s the one that says “After merge”. Or say so and I’ll tick it.',
    ].join('\n')
    expect(findChoices(answer)).toEqual(['Go ahead'])
  })

  test('a choice too long to show whole is dropped, and hidden characters are cleared', () => {
    expect(findChoices(`Which one?\n- ${`${'x'.repeat(30)} `.repeat(6)}`)).toEqual([])
    expect(findChoices(`Still open:\n- ${'the very long '.repeat(5)}option needs your pick.`)).toEqual(['Start with item 1'])
    expect(findChoices('Next: say “go\u202e” and I’ll start.')).toEqual(['go'])
  })

  test('a closing “A, or B?” gets one button per option', () => {
    expect(findChoices('Read profiles (vbe#1300) next, or stop here for now?')).toEqual(['Read profiles (vbe#1300) next', 'Stop here for now'])
    expect(findChoices('Start TPX now, or not now?')).toEqual(['Start TPX now', 'Not now'])
    expect(findChoices('Which outline next: TPX, or push alerts?')).toEqual(['TPX', 'Push alerts'])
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

  test('an “A, B, or C?” is not split into two buttons, one of them holding two options', () => {
    expect(findChoices('What should I verify: a Gradle test, the Docker setup, or something else?')).toEqual([])
  })

  test('a yes/no question after a lead-in still gets Yes and No', () => {
    expect(findChoices('I haven’t made that change. Question for you: should I open a small PR with it?')).toEqual(['Yes', 'No'])
  })

  test('“whichever you pick, …” is prose, not a pick', () => {
    expect(findChoices('Whichever you pick, they’ll see your open PRs, branch names and the job list.')).toEqual([])
  })

  test('a closing “A, or B?” above a Links footer still counts', () => {
    expect(findChoices('Start TPX now, or not now?\n\nLinks:\nvbe#1300 — https://x/1300\nvbe#1301 — https://x/1301')).toEqual(['Start TPX now', 'Not now'])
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

  test('logs each reply with its buttons, and each click, one file per entry', async ($, on) => {
    const files = new Map<string, string>()
    on('env.get', (_, e) => ({ value: e.name === 'HOME' ? '/home/u' : undefined }))
    on('clock.now', () => ({ value: Date.UTC(2026, 11, 10, 20, 22, 30, 5) }))
    on('fs.write', (_, e) => {
      files.set(e.path, e.text)
      return { value: undefined }
    })
    on('turn.complete', () => ({ text: '' }))
    on('prompt.submit', (_, e) => ({ text: e.text }))

    await $.turn.complete({ answer: 'Start TPX now, or not now?', durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer' })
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
      answer: 'Start TPX now, or not now?',
      choices: ['Start TPX now', 'Not now'],
    })
    expect(JSON.parse(files.get(`${dir}/202230.005-t1-click.json`)!)).toEqual({
      at: '2026-12-10T20:22:30.005Z',
      kind: 'click',
      turnId: 't1',
      picked: 'Not now',
      choices: ['Start TPX now', 'Not now'],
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
