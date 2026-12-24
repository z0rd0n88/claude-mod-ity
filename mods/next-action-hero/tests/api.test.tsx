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
})
