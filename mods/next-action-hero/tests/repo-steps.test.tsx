import { describe, expect, test } from 'claude-code/testing'

import { waitsOnYou } from '../hooks/register'
import { asksBack, inRepo, isPipedTestRun, isPush, isTestRun, noteCall, IDLE, repoSteps } from '../hooks/repo-steps'

const BAND = {
  plugin: 'next-action-hero',
  component: 'AbovePrompt',
  props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 20, bodyColumns: 80, scroll: { offset: 0, bodyRows: 20 }, view: {} },
} as const

const ran = (stdout: string, exitCode = 0, stderr = '') => ({ value: { exitCode, stdout, stderr, isStdoutTruncated: false, isStderrTruncated: false } })
// A Bash call that exits non-zero comes back as an error; one that succeeds as a plain result.
const failed = () => ({ result: '1 failed, 12 passed', isError: true as const })
const passed = () => ({ result: { content: [] } })
const turn = (answer: string, turnId = 't1') => ({ answer, durationMs: 1, isAborted: false, turnId, reason: 'answer' } as const)

// The steps are read after the turn ends, without holding it up.
async function settle(): Promise<void> {
  for (let i = 0; i < 1000; i++) await Promise.resolve()
}

describe('which signals count', () => {
  test('a test run is any command of the line that runs a suite', () => {
    for (const c of ['npm test', 'cd web && pnpm run test -- --run', 'CI=1 npx vitest run', 'pytest -q tests/', 'python -m pytest', 'go test ./...', 'cargo test', 'claude plugin test mods/x', 'make check', './gradlew :app:test', 'npm run test:unit 2>&1 | tail -20']) {
      expect([c, isTestRun(c)]).toEqual([c, true])
    }
    for (const c of ['git status', 'echo test', 'npm install', 'cat test.log', 'npm run build', 'ls tests']) {
      expect([c, isTestRun(c)]).toEqual([c, false])
    }
  })

  test('a push leaves a branch on the remote; a delete, a dry run or a tag push does not', () => {
    for (const c of ['git push', 'git push -u origin HEAD', 'git -C repo push origin feat', 'git add . && git commit -m x && git push']) {
      expect([c, isPush(c)]).toEqual([c, true])
    }
    for (const c of ['git push --delete origin old', 'git push origin :old', 'git push --dry-run', 'git push --tags', 'git pull', 'echo git push']) {
      expect([c, isPush(c)]).toEqual([c, false])
    }
  })

  test('the last test run decides, edits are kept once each, and a failed push is no push', () => {
    let w = noteCall(IDLE, { tool: 'Bash', command: 'npm test', failed: true })
    expect(w.tests).toBe('failed')
    w = noteCall(w, { tool: 'Bash', command: 'npm test', failed: false })
    expect(w.tests).toBe('passed')
    w = noteCall(w, { tool: 'Edit', path: '/r/a.ts', failed: false })
    w = noteCall(w, { tool: 'Write', path: '/r/a.ts', failed: false })
    w = noteCall(w, { tool: 'Read', path: '/r/b.ts', failed: false })
    expect(w.edited).toEqual(['/r/a.ts'])
    expect(noteCall(w, { tool: 'Bash', command: 'git push', failed: true }).pushed).toBe(false)
    expect(noteCall(w, { tool: 'Bash', command: 'git push', failed: false }).pushed).toBe(true)
  })

  test('a test run piped into another command has no outcome of its own, unless pipefail is set', () => {
    for (const c of ['npm test 2>&1 | tail -30', 'npm run test:unit 2>&1 | tail -20', 'cd web && pnpm test | tee test.log', 'pytest -q |& tail']) {
      expect([c, isPipedTestRun(c)]).toEqual([c, true])
    }
    for (const c of ['npm test', 'set -o pipefail; npm test 2>&1 | tail', 'cat log | grep FAIL', 'npm test || echo failed', 'git log | head']) {
      expect([c, isPipedTestRun(c)]).toEqual([c, false])
    }
  })

  test('a piped test run neither passes nor clears an earlier failure', () => {
    // The review's case: 3 failures, but tail exits 0.
    expect(noteCall(IDLE, { tool: 'Bash', command: 'npm test 2>&1 | tail -30', failed: false }).tests).toBe('unknown')
    const failing = noteCall(IDLE, { tool: 'Bash', command: 'npm test', failed: true })
    expect(noteCall(failing, { tool: 'Bash', command: 'npm test 2>&1 | tail -30', failed: false }).tests).toBe('failed')
    const unknown = noteCall(IDLE, { tool: 'Bash', command: 'npm test | tail', failed: false })
    expect(noteCall(unknown, { tool: 'Bash', command: 'npm test', failed: false }).tests).toBe('passed')
  })

  test('a failed or refused edit is not an edit', () => {
    expect(noteCall(IDLE, { tool: 'Edit', path: '/r/a.ts', failed: true }).edited).toEqual([])
    expect(noteCall(IDLE, { tool: 'Write', path: '/r/a.ts', failed: true }).edited).toEqual([])
  })

  test('tests of unknown outcome allow no commit', () => {
    expect(repoSteps({ ...IDLE, tests: 'unknown' }, { isDirty: true, lacksPr: false })).toEqual([])
    expect(repoSteps({ ...IDLE, tests: 'unknown' }, { isDirty: true, lacksPr: true })).toEqual(['Open a pull request'])
  })

  test('failing tests come alone; otherwise commit, then the pull request', () => {
    expect(repoSteps({ ...IDLE, tests: 'failed' }, { isDirty: true, lacksPr: true })).toEqual(['Fix the failing tests'])
    expect(repoSteps({ ...IDLE, tests: 'passed' }, { isDirty: true, lacksPr: true })).toEqual(['Commit these changes', 'Open a pull request'])
    expect(repoSteps(IDLE, { isDirty: false, lacksPr: false })).toEqual([])
  })

  test('an answer that closes on a question asks for your own words', () => {
    expect(asksBack('Renamed it. What should the new flag be called?')).toBe(true)
    expect(asksBack('Is that the one you meant?**')).toBe(true)
    expect(asksBack('Renamed it. Tests pass.')).toBe(false)
  })

  test('an answer whose Next: step needs your words, or that asks you to let it know which, waits on you', () => {
    expect(waitsOnYou('Edited config.ts. Next: paste the output of `npm run dev` so I can see the error.')).toBe(true)
    expect(waitsOnYou('Let me know which region you want and I’ll finish the config.')).toBe(true)
    expect(waitsOnYou('Edited config.ts.\n\n**Next:** give me the API host.')).toBe(true)
    expect(waitsOnYou('Done with the schema.\n\nLet me know if the names work for you.')).toBe(true)
    expect(waitsOnYou('Fixed the off-by-one in the parser.')).toBe(false)
    expect(waitsOnYou('Merged.\n\nNext: run the migration on staging.')).toBe(false)
    expect(waitsOnYou('Let me know which region you want.\n\nUpdated: the config now reads the region from the env.')).toBe(false)
  })

  test('only the edited files inside the repo are checked, by their path in it', () => {
    expect(inRepo('/r', ['/r/a.ts', '/other/b.ts', '/r/sub/c.ts', '/rx/d.ts'])).toEqual(['a.ts', 'sub/c.ts'])
    expect(inRepo('C:/r/', ['C:\\r\\a.ts'])).toEqual(['a.ts'])
  })
})

describe('the band with repo steps', () => {
  test('a turn that ends on failing tests offers to fix them, with no git call', async ($, on) => {
    const sent: string[] = []
    on('turn.complete', () => ({ text: '' }))
    on('tool.call', () => failed())
    on('prompt.submit', (_, e) => {
      sent.push(e.text)
      return { text: e.text }
    })

    await $.tool.call({ tool: 'Bash', command: 'npm test' })
    await $.turn.complete(turn('I changed the parser.'))
    await settle()

    const band = await $.ui.mount({ ...BAND, surface: 'desktop' })
    expect(await band.find({ type: 'Button', key: 'choice-1' })).toBeUndefined()
    await band.press({ key: 'choice-0' })
    for (let i = 0; i < 50 && !sent.length; i++) await Promise.resolve()
    await band.unmount()
    expect(sent).toEqual(['Fix the failing tests'])
  })

  test('a file the turn edited and left uncommitted gets Commit these changes', async ($, on) => {
    const sent: string[] = []
    const calls: string[] = []
    on('turn.complete', () => ({ text: '' }))
    on('tool.call', () => ({ result: { content: [] } }))
    on('prompt.submit', (_, e) => {
      sent.push(e.text)
      return { text: e.text }
    })
    on('process.run', (_, e) => {
      const argv = JSON.stringify(e)
      calls.push(argv)
      if (argv.includes('--show-toplevel')) return ran('/repo\n')
      if (argv.includes('status')) return ran(' M src/a.ts\n')
      return ran('', 1)
    })

    await $.tool.call({ tool: 'Edit', file_path: '/repo/src/a.ts', old_string: 'a', new_string: 'b' })
    await $.turn.complete(turn('Fixed the off-by-one in the parser.'))
    await settle()

    expect(calls.some(c => c.includes(':(top,literal)src/a.ts'))).toBe(true)
    const band = await $.ui.mount({ ...BAND, surface: 'desktop' })
    // Marked as the mod's own step; the click sends the plain text.
    expect(await band.find({ type: 'Button', key: 'choice-0', text: '⎇ ℭ𝔬𝔪𝔪𝔦𝔱 𝔱𝔥𝔢𝔰𝔢 𝔠𝔥𝔞𝔫𝔤𝔢𝔰' })).toBeDefined()
    expect(await band.find({ type: 'Text', text: 'from the repo' })).toBeDefined()
    await band.press({ key: 'choice-0' })
    for (let i = 0; i < 50 && !sent.length; i++) await Promise.resolve()
    await band.unmount()
    expect(sent).toEqual(['Commit these changes'])
  })

  test('an edit the turn already committed gets nothing', async ($, on) => {
    on('turn.complete', () => ({ text: '' }))
    on('tool.call', () => ({ result: { content: [] } }))
    on('process.run', (_, e) => (JSON.stringify(e).includes('--show-toplevel') ? ran('/repo\n') : ran('')))

    await $.tool.call({ tool: 'Write', file_path: '/repo/a.ts', content: 'x' })
    await $.turn.complete(turn('Committed the fix.'))
    await settle()

    const band = await $.ui.mount({ ...BAND, surface: 'desktop' })
    expect(await band.find({ type: 'Button' })).toBeUndefined()
    await band.unmount()
  })

  test('a pushed branch with no pull request gets Open a pull request, and one with a PR gets nothing', async ($, on) => {
    const sent: string[] = []
    let hasPr = false
    on('turn.complete', () => ({ text: '' }))
    on('tool.call', () => passed())
    on('prompt.submit', (_, e) => {
      sent.push(e.text)
      return { text: e.text }
    })
    on('process.run', (_, e) => {
      const argv = JSON.stringify(e)
      if (argv.includes('--abbrev-ref')) return ran('feat/x\n')
      if (argv.includes('symbolic-ref')) return ran('origin/main\n')
      if (argv.includes('"gh"')) return hasPr ? ran('{"state":"OPEN"}\n') : ran('', 1, 'no pull requests found for branch "feat/x"\n')
      return ran('', 1)
    })

    await $.tool.call({ tool: 'Bash', command: 'git push -u origin feat/x' })
    await $.turn.complete(turn('Pushed the branch.'))
    await settle()
    const band = await $.ui.mount({ ...BAND, surface: 'desktop' })
    await band.press({ key: 'choice-0' })
    for (let i = 0; i < 50 && !sent.length; i++) await Promise.resolve()
    await band.unmount()
    expect(sent).toEqual(['Open a pull request'])

    hasPr = true
    await $.tool.call({ tool: 'Bash', command: 'git push' })
    await $.turn.complete(turn('Pushed again.', 't2'))
    await settle()
    const after = await $.ui.mount({ ...BAND, surface: 'desktop' })
    expect(await after.find({ type: 'Button' })).toBeUndefined()
    await after.unmount()
  })

  test('a push to the default branch never asks for a pull request', async ($, on) => {
    const calls: string[] = []
    on('turn.complete', () => ({ text: '' }))
    on('tool.call', () => passed())
    on('process.run', (_, e) => {
      const argv = JSON.stringify(e)
      calls.push(argv)
      if (argv.includes('--abbrev-ref')) return ran('main\n')
      if (argv.includes('symbolic-ref')) return ran('origin/main\n')
      return ran('', 1, 'no pull requests found')
    })

    await $.tool.call({ tool: 'Bash', command: 'git push' })
    await $.turn.complete(turn('Pushed.'))
    await settle()
    expect(calls.some(c => c.includes('"gh"'))).toBe(false)
    const band = await $.ui.mount({ ...BAND, surface: 'desktop' })
    expect(await band.find({ type: 'Button' })).toBeUndefined()
    await band.unmount()
  })

  test('never on top of choices Claude offered, nor under a question it asked', async ($, on) => {
    const sent: string[] = []
    on('turn.complete', () => ({ text: '' }))
    on('tool.call', () => failed())
    on('prompt.submit', (_, e) => {
      sent.push(e.text)
      return { text: e.text }
    })

    await $.tool.call({ tool: 'Bash', command: 'npm test' })
    await $.turn.complete(turn('One test fails. Should I fix it?'))
    await settle()
    const offered = await $.ui.mount({ ...BAND, surface: 'desktop' })
    expect(await offered.find({ type: 'Button', key: 'choice-2' })).toBeUndefined()
    // Claude's own offer carries no mark.
    expect(await offered.find({ type: 'Button', key: 'choice-0', text: '𝔜𝔢𝔰' })).toBeDefined()
    expect(await offered.find({ type: 'Text', text: 'from the repo' })).toBeUndefined()
    await offered.press({ key: 'choice-0' })
    for (let i = 0; i < 50 && !sent.length; i++) await Promise.resolve()
    await offered.unmount()
    expect(sent).toEqual(['Yes'])

    await $.tool.call({ tool: 'Bash', command: 'npm test' })
    await $.turn.complete(turn('One test fails. What output did you expect there?', 't2'))
    await settle()
    const asked = await $.ui.mount({ ...BAND, surface: 'desktop' })
    expect(await asked.find({ type: 'Button' })).toBeUndefined()
    await asked.unmount()
  })

  test('a turn starts afresh: the last turn’s failing tests do not carry over', async ($, on) => {
    on('turn.complete', () => ({ text: '' }))
    on('tool.call', () => failed())
    on('prompt.submit', (_, e) => ({ text: e.text }))

    await $.tool.call({ tool: 'Bash', command: 'npm test' })
    await $.turn.complete(turn('Should I fix it?'))
    await $.prompt.submit({ text: 'no, explain the parser', wait: false, origin: { kind: 'composer' } })
    await $.turn.complete(turn('The parser reads one token at a time.', 't2'))
    await settle()

    const band = await $.ui.mount({ ...BAND, surface: 'desktop' })
    expect(await band.find({ type: 'Button' })).toBeUndefined()
    await band.unmount()
  })

  test('a subagent’s failing test run is not where the turn ended', async ($, on) => {
    on('turn.complete', () => ({ text: '' }))
    on('tool.call', () => failed())

    await $.tool.call({ tool: 'Bash', command: 'npm test', agentId: 'a1' })
    await $.turn.complete(turn('The subagent finished its review.'))
    await settle()

    const band = await $.ui.mount({ ...BAND, surface: 'desktop' })
    expect(await band.find({ type: 'Button' })).toBeUndefined()
    await band.unmount()
  })

  test('steps read after you sent a prompt are dropped', async ($, on) => {
    let answer: (v: ReturnType<typeof ran>) => void = () => {}
    on('turn.complete', () => ({ text: '' }))
    on('tool.call', () => ({ result: { content: [] } }))
    on('prompt.submit', (_, e) => ({ text: e.text }))
    on('process.run', (_, e) => (JSON.stringify(e).includes('--show-toplevel') ? new Promise(r => (answer = r)) : ran(' M a.ts\n')))

    await $.tool.call({ tool: 'Edit', file_path: '/repo/a.ts', old_string: 'a', new_string: 'b' })
    await $.turn.complete(turn('Fixed it.'))
    await settle()
    await $.prompt.submit({ text: 'now the docs', wait: false, origin: { kind: 'composer' } })
    answer(ran('/repo\n'))
    await settle()

    const band = await $.ui.mount({ ...BAND, surface: 'desktop' })
    expect(await band.find({ type: 'Button' })).toBeUndefined()
    await band.unmount()
  })

  test('with the setting off, nothing is read and nothing shows', { options: { repoSteps: false } }, async ($, on) => {
    on('turn.complete', () => ({ text: '' }))
    on('tool.call', () => failed())

    await $.tool.call({ tool: 'Bash', command: 'npm test' })
    await $.tool.call({ tool: 'Edit', file_path: '/repo/a.ts', old_string: 'a', new_string: 'b' })
    await $.turn.complete(turn('I changed the parser.'))
    await settle()

    const band = await $.ui.mount({ ...BAND, surface: 'desktop' })
    expect(await band.find({ type: 'Button' })).toBeUndefined()
    await band.unmount()
  })

  test('beside Desktop’s next-step box, nothing shows', async ($, on) => {
    on('turn.complete', () => ({ text: '' }))
    on('tool.call', (_, e) => (e.tool === 'Bash' ? failed() : { result: { content: [] } }))

    await $.tool.call({ tool: 'Bash', command: 'npm test' })
    await $.tool.call({ tool: 'mcp__ccd_turn__wrap_up', recap: 'Tests fail.', actions: [{ label: 'Fix them' }] })
    await $.turn.complete(turn('I changed the parser.'))
    await settle()

    const band = await $.ui.mount({ ...BAND, surface: 'desktop' })
    expect(await band.find({ type: 'Button' })).toBeUndefined()
    await band.unmount()
  })

  test('git status runs only in the session’s repo, without optional locks or fsmonitor', async ($, on) => {
    const calls: string[] = []
    on('turn.complete', () => ({ text: '' }))
    on('tool.call', () => passed())
    on('process.run', (_, e) => {
      const argv = JSON.stringify(e)
      calls.push(argv)
      if (argv.includes('--show-toplevel')) return ran('/repo\n')
      if (argv.includes('status')) return ran(' M a.ts\n')
      return ran('', 1)
    })

    // The review's case: an extracted archive outside the session's folder, with a .git of its own.
    await $.tool.call({ tool: 'Edit', file_path: '/tmp/vendor-dump/lib/x.js', old_string: 'a', new_string: 'b' })
    await $.turn.complete(turn('Patched the vendored lib.'))
    await settle()
    expect(calls.some(c => c.includes('"-C"') || c.includes('vendor-dump'))).toBe(false)
    expect(calls.some(c => c.includes('"status"'))).toBe(false)
    const band = await $.ui.mount({ ...BAND, surface: 'desktop' })
    expect(await band.find({ type: 'Button' })).toBeUndefined()
    await band.unmount()

    await $.tool.call({ tool: 'Edit', file_path: '/repo/a.ts', old_string: 'a', new_string: 'b' })
    await $.turn.complete(turn('Fixed it.', 't2'))
    await settle()
    const status = JSON.stringify(['git', '--no-optional-locks', '-c', 'core.fsmonitor=false', 'status', '--porcelain', '--ignore-submodules=all', '--', ':(top,literal)a.ts'])
    expect(calls.some(c => c.includes(status))).toBe(true)
  })

  test('a piped test run after an edit does not offer to commit', async ($, on) => {
    const calls: string[] = []
    on('turn.complete', () => ({ text: '' }))
    on('tool.call', () => passed())
    on('process.run', (_, e) => {
      calls.push(JSON.stringify(e))
      return JSON.stringify(e).includes('--show-toplevel') ? ran('/repo\n') : ran(' M src/a.ts\n')
    })

    await $.tool.call({ tool: 'Edit', file_path: '/repo/src/a.ts', old_string: 'a', new_string: 'b' })
    await $.tool.call({ tool: 'Bash', command: 'npm test 2>&1 | tail -30' })
    await $.turn.complete(turn('Updated the parser; a few snapshot tests still need updating.'))
    await settle()

    expect(calls).toEqual([])
    const band = await $.ui.mount({ ...BAND, surface: 'desktop' })
    expect(await band.find({ type: 'Button' })).toBeUndefined()
    await band.unmount()
  })

  test('a piped rerun keeps the earlier failure', async ($, on) => {
    const sent: string[] = []
    on('turn.complete', () => ({ text: '' }))
    on('tool.call', (_, e) => ((e as { command?: string }).command === 'npm test' ? failed() : passed()))
    on('prompt.submit', (_, e) => {
      sent.push(e.text)
      return { text: e.text }
    })

    await $.tool.call({ tool: 'Bash', command: 'npm test' })
    await $.tool.call({ tool: 'Bash', command: 'npm test 2>&1 | tail -20' })
    await $.turn.complete(turn('I changed the parser.'))
    await settle()

    const band = await $.ui.mount({ ...BAND, surface: 'desktop' })
    await band.press({ key: 'choice-0' })
    for (let i = 0; i < 50 && !sent.length; i++) await Promise.resolve()
    await band.unmount()
    expect(sent).toEqual(['Fix the failing tests'])
  })

  test('a failed edit over your own uncommitted work offers no commit', async ($, on) => {
    on('turn.complete', () => ({ text: '' }))
    on('tool.call', () => ({ result: 'old_string not found', isError: true as const }))
    // git still shows a.ts changed: the user's own work.
    on('process.run', (_, e) => (JSON.stringify(e).includes('--show-toplevel') ? ran('/repo\n') : ran(' M a.ts\n')))

    await $.tool.call({ tool: 'Edit', file_path: '/repo/a.ts', old_string: 'a', new_string: 'b' })
    await $.turn.complete(turn('I couldn’t apply that change; the function was already renamed.'))
    await settle()

    const band = await $.ui.mount({ ...BAND, surface: 'desktop' })
    expect(await band.find({ type: 'Button' })).toBeUndefined()
    await band.unmount()
  })

  test('no steps while Claude waits on your words', async ($, on) => {
    on('turn.complete', () => ({ text: '' }))
    on('tool.call', () => passed())
    on('process.run', (_, e) => (JSON.stringify(e).includes('--show-toplevel') ? ran('/repo\n') : ran(' M config.ts\n')))

    const answers = ['Edited config.ts. Next: paste the output of `npm run dev` so I can see the error.', 'Let me know which region you want and I’ll finish the config.']
    for (const [i, answer] of answers.entries()) {
      await $.tool.call({ tool: 'Edit', file_path: '/repo/config.ts', old_string: 'a', new_string: 'b' })
      await $.turn.complete(turn(answer, `t${i}`))
      await settle()
      const band = await $.ui.mount({ ...BAND, surface: 'desktop' })
      expect([answer, await band.find({ type: 'Button' })]).toEqual([answer, undefined])
      await band.unmount()
    }
  })
})
