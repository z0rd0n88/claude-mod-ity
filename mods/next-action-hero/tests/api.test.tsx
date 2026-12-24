import { describe, expect, test } from 'claude-code/testing'

const BAND = {
  plugin: 'next-action-hero',
  component: 'AbovePrompt',
  props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 20, bodyColumns: 80, scroll: { offset: 0, bodyRows: 20 }, view: {} },
} as const

describe('a changed plugin API', () => {
  test('a turn with no answer text turns the band off for the session, with one line in the transcript', async ($, on) => {
    const logs: string[] = []
    on('ui.log', (_, e) => {
      logs.push(JSON.stringify(e))
      return { value: undefined }
    })
    on('turn.complete', () => ({ text: '' }))

    await $.turn.complete({ answer: undefined as unknown as string, durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer' })
    await $.turn.complete({ answer: 'Should I push it?', durationMs: 1, isAborted: false, turnId: 't2', reason: 'answer' })
    await $.turn.complete({ answer: undefined as unknown as string, durationMs: 1, isAborted: false, turnId: 't3', reason: 'answer' })

    const band = await $.ui.mount({ ...BAND, surface: 'desktop' })
    expect(await band.find({ type: 'Button' })).toBeUndefined()
    await band.unmount()
    expect(logs.length).toBe(1)
    expect(logs[0]).toContain('next-action-hero: off for this session')
  })

  test('once the band is off, a typed prompt and Desktop’s next-step box still go through', async ($, on) => {
    const sent: string[] = []
    on('ui.log', () => ({ value: undefined }))
    on('turn.complete', () => ({ text: '' }))
    on('prompt.submit', (_, e) => {
      sent.push(e.text)
      return { text: e.text }
    })
    on('tool.call', () => ({ result: { content: [] } }))

    await $.turn.complete({ answer: undefined as unknown as string, durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer' })
    await $.tool.call({ tool: 'mcp__ccd_turn__wrap_up', recap: 'Fixed.', ask: 'Merge it?', actions: [{ label: 'Yes, merge' }] })
    await $.prompt.submit({ text: 'typed', wait: false, origin: { kind: 'composer' } })

    expect(sent).toEqual(['typed'])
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

    await $.turn.complete({ answer: 'Should I push it?', durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer' })
    for (const surface of ['desktop', 'terminal'] as const) {
      const band = await $.ui.mount({ ...BAND, surface })
      expect(await band.find({ type: 'Text', text: 'engine' })).toBeDefined()
      expect(await band.find({ type: 'Button' })).toBeUndefined()
      await band.unmount()
    }
    for (let i = 0; i < 50 && !logs.length; i++) await Promise.resolve()
    expect(logs.length).toBe(1)
    expect(logs[0]).toContain('is not a function')
  })
})
