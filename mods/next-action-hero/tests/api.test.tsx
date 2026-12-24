import { describe, expect, test } from 'claude-code/testing'

const BAND = {
  plugin: 'next-action-hero',
  component: 'AbovePrompt',
  props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 20, bodyColumns: 80, scroll: { offset: 0, bodyRows: 20 }, view: {} },
} as const

const USAGE = { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }
const DONE = 'I fixed the parser and the tests pass.'
const ran = (stdout: string, exitCode = 0, stderr = '') => ({ value: { exitCode, stdout, stderr, isStdoutTruncated: false, isStderrTruncated: false } })
// A finished turn. `undefined` stands for a release that no longer hands the answer over.
const turn = (answer: string | undefined, turnId: string, reason: 'answer' | 'aborted' = 'answer') =>
  ({ answer: answer as string, durationMs: 1, isAborted: reason !== 'answer', turnId, reason }) as const

// The repo steps and Haiku's suggestions are read after the turn ends, without holding it up.
async function settle(until: () => boolean = () => false): Promise<void> {
  for (let i = 0; i < 1000 && !until(); i++) await Promise.resolve()
}

describe('a changed plugin API', () => {
  test('a turn with no answer text turns the band off for the session, with one line in the transcript', async ($, on) => {
    const logs: string[] = []
    on('ui.log', (_, e) => {
      logs.push(JSON.stringify(e))
      return { value: undefined }
    })
    on('turn.complete', () => ({ text: '' }))

    await $.turn.complete(turn(undefined, 't1'))
    await $.turn.complete(turn('Should I push it?', 't2'))
    await $.turn.complete(turn(undefined, 't3'))

    const band = await $.ui.mount({ ...BAND, surface: 'desktop' })
    expect(await band.find({ type: 'Button' })).toBeUndefined()
    await band.unmount()
    expect(logs.length).toBe(1)
    expect(logs[0]).toContain('next-action-hero: off for this session')
    expect(logs[0]).toContain('no answer text')
  })

  test('buttons already shown go when a later turn turns the band off', async ($, on) => {
    on('ui.log', () => ({ value: undefined }))
    on('turn.complete', () => ({ text: '' }))

    await $.turn.complete(turn('Should I push it?', 't1'))
    const shown = await $.ui.mount({ ...BAND, surface: 'desktop' })
    expect(await shown.find({ type: 'Button', key: 'choice-0', text: 'Yes' })).toBeDefined()
    await shown.unmount()

    await $.turn.complete(turn(undefined, 't2'))
    for (const surface of ['desktop', 'terminal'] as const) {
      const band = await $.ui.mount({ ...BAND, surface })
      expect(await band.find({ type: 'Button' })).toBeUndefined()
      await band.unmount()
    }
  })

  test('a stopped turn with no text leaves the band on', async ($, on) => {
    const logs: string[] = []
    on('ui.log', (_, e) => {
      logs.push(JSON.stringify(e))
      return { value: undefined }
    })
    on('turn.complete', () => ({ text: '' }))

    await $.turn.complete(turn(undefined, 't1', 'aborted'))
    await $.turn.complete(turn('Should I push it?', 't2'))

    const band = await $.ui.mount({ ...BAND, surface: 'desktop' })
    expect(await band.find({ type: 'Button', key: 'choice-0', text: 'Yes' })).toBeDefined()
    await band.unmount()
    expect(logs).toEqual([])
  })

  test('once the band is off, a typed prompt, a tool call and Desktop’s next-step box still go through', async ($, on) => {
    const sent: string[] = []
    on('ui.log', () => ({ value: undefined }))
    on('turn.complete', () => ({ text: '' }))
    on('prompt.submit', (_, e) => {
      sent.push(e.text)
      return { text: e.text }
    })
    on('tool.call', () => ({ result: { content: [] } }))

    await $.turn.complete(turn(undefined, 't1'))
    await $.tool.call({ tool: 'Write', file_path: '/repo/a.ts', content: 'x' })
    await $.tool.call({ tool: 'mcp__ccd_turn__wrap_up', recap: 'Fixed.', ask: 'Merge it?', actions: [{ label: 'Yes, merge' }] })
    await $.prompt.submit({ text: 'typed', wait: false, origin: { kind: 'composer' } })

    expect(sent).toEqual(['typed'])
    const band = await $.ui.mount({ ...BAND, surface: 'desktop' })
    expect(await band.find({ type: 'Button' })).toBeUndefined()
    await band.unmount()
  })

  test('once the band is off, a turn reads no repo and asks Haiku nothing', { options: { suggest: true } }, async ($, on) => {
    let runs = 0
    let asked = 0
    on('ui.log', () => ({ value: undefined }))
    on('turn.complete', () => ({ text: '' }))
    on('tool.call', () => ({ result: { content: [] } }))
    on('process.run', (_, e) => {
      runs++
      return JSON.stringify(e).includes('--show-toplevel') ? ran('/repo\n') : ran(' M a.ts\n')
    })
    on('model.complete', () => {
      asked++
      return { value: { isAnswered: true as const, text: 'Run the tests', usage: USAGE } }
    })

    await $.turn.complete(turn(undefined, 't1'))
    await $.tool.call({ tool: 'Write', file_path: '/repo/a.ts', content: 'x' })
    await $.turn.complete(turn(DONE, 't2'))
    await settle()

    expect([runs, asked]).toEqual([0, 0])
    const band = await $.ui.mount({ ...BAND, surface: 'desktop' })
    expect(await band.find({ type: 'Button' })).toBeUndefined()
    await band.unmount()
  })

  // A release that renames ui.resolve makes the call throw. Atoms that throw cannot be set up here; the same try covers them.
  test('a band that cannot resolve its parts keeps the other mods’ output and turns off with one line', async ($, on) => {
    const logs: string[] = []
    on('ui.log', (_, e) => {
      logs.push(JSON.stringify(e))
      return { value: undefined }
    })
    on('ui.resolve', () => {
      throw new TypeError('$.ui.resolve is not a function')
    })
    on('ui.render', () => ({ type: 'Text', props: {}, children: ['engine'] }) as any)
    on('turn.complete', () => ({ text: '' }))

    await $.turn.complete(turn('Should I push it?', 't1'))
    for (const surface of ['desktop', 'terminal'] as const) {
      const band = await $.ui.mount({ ...BAND, surface })
      expect(await band.find({ type: 'Text', text: 'engine' })).toBeDefined()
      expect(await band.find({ type: 'Button' })).toBeUndefined()
      await band.unmount()
    }
    await settle(() => logs.length > 0)
    expect(logs.length).toBe(1)
    expect(logs[0]).toContain('is not a function')
  })

  test('a failed Haiku call logs its own line and leaves the band on', { options: { suggest: true } }, async ($, on) => {
    const logs: string[] = []
    on('ui.log', (_, e) => {
      logs.push(JSON.stringify(e))
      return { value: undefined }
    })
    on('turn.complete', () => ({ text: '' }))
    on('model.complete', () => {
      throw new Error('offline')
    })

    await $.turn.complete(turn(DONE, 't1'))
    await settle(() => logs.length > 0)
    await $.turn.complete(turn('Should I push it?', 't2'))

    const band = await $.ui.mount({ ...BAND, surface: 'desktop' })
    expect(await band.find({ type: 'Button', key: 'choice-0', text: 'Yes' })).toBeDefined()
    await band.unmount()
    expect(logs.length).toBe(1)
    expect(logs[0]).toContain('suggestion failed')
    expect(logs[0]).not.toContain('off for this session')
  })
})
