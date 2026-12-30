import { describe, expect, test } from 'claude-code/testing'

import { asksForNumber, blockedDigits } from '../hooks/register'

const BAND = {
  plugin: 'next-action-hero',
  component: 'AbovePrompt',
  props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 20, bodyColumns: 80, scroll: { offset: 0, bodyRows: 20 }, view: {} },
} as const

const turn = (answer: string, turnId = 't1') => ({ answer, durationMs: 1, isAborted: false, turnId, reason: 'answer' }) as const
const typed = (text: string) => ({ text, wait: false, origin: { kind: 'composer' } }) as const
const LISTED = 'I found two ways to fix it.\n\n1. Patch the parser\n2. Rewrite the lexer\n\nWhich one would you like?'
const settle = async (until: () => boolean = () => false, n = 200): Promise<void> => {
  for (let i = 0; i < n && !until(); i++) await Promise.resolve()
}

type On = Parameters<Extract<Parameters<typeof test>[1], (...args: never[]) => unknown>>[1]

/** A session started from `entrypoint`, whose engine records every prompt that reaches it. */
function session(on: On, entrypoint: string | null = 'cli'): { sent: string[]; asked: string[] } {
  const sent: string[] = []
  const asked: string[] = []
  on('env.get', (_, e) => {
    asked.push(e.name)
    return { value: e.name === 'CLAUDE_CODE_ENTRYPOINT' ? (entrypoint ?? undefined) : undefined }
  })
  on('turn.complete', () => ({ text: '' }))
  on('prompt.submit', (_, e) => {
    sent.push(e.text)
    return { text: e.text }
  })
  return { sent, asked }
}

describe('number keys', () => {
  test('in the terminal a digit typed alone sends the button with that number', async ($, on) => {
    const { sent } = session(on)
    await $.turn.complete(turn('Should I push it?'))
    await $.prompt.submit(typed('2'))
    expect(sent).toEqual(['No'])
  })

  test('the digit may have spaces round it; anything else is sent as typed', async ($, on) => {
    const { sent } = session(on)
    for (const text of [' 2 ', '3', '0', '1.', 'option 1', '10', '#1', '１']) {
      await $.turn.complete(turn('Should I push it?'))
      await $.prompt.submit(typed(text))
    }
    expect(sent).toEqual(['No', '3', '0', '1.', 'option 1', '10', '#1', '１'])
  })

  test('a digit past the buttons shown is sent as typed, even with eight of them', { options: { maxButtons: 8 } }, async ($, on) => {
    const { sent } = session(on)
    const answer = 'Which one?\n- a\n- b\n- c\n- d\n- e\n- f\n- g\n- h'
    await $.turn.complete(turn(answer))
    await $.prompt.submit(typed('9'))
    await $.turn.complete(turn(answer))
    await $.prompt.submit(typed('8'))
    expect(sent).toEqual(['9', 'h'])
  })

  test('a click is never rewritten, whatever its text', async ($, on) => {
    const { sent } = session(on)
    await $.turn.complete(turn('Should I push it?'))
    await $.prompt.submit({ text: '1', wait: false, origin: { kind: 'plugin', name: 'other-mod', asUser: true } })
    expect(sent).toEqual(['1'])
  })

  test('outside the terminal a digit is sent as typed', async ($, on) => {
    const { sent } = session(on, 'claude-desktop')
    await $.turn.complete(turn('Should I push it?'))
    await $.prompt.submit(typed('1'))
    expect(sent).toEqual(['1'])
  })

  test('with no entrypoint known a digit is sent as typed', async ($, on) => {
    const { sent } = session(on, null)
    await $.turn.complete(turn('Should I push it?'))
    await $.prompt.submit(typed('1'))
    expect(sent).toEqual(['1'])
  })

  test('with the band on Desktop only, a digit is sent as typed and nothing is asked', { options: { surfaces: 'desktop' } }, async ($, on) => {
    const { sent, asked } = session(on)
    await $.turn.complete(turn('Should I push it?'))
    await $.prompt.submit(typed('1'))
    expect(sent).toEqual(['1'])
    expect(asked).toEqual([])
  })

  test('with no buttons a digit is sent as typed, and an ordinary prompt reads no setting', async ($, on) => {
    const { sent, asked } = session(on)
    await $.turn.complete(turn('All tests pass.'))
    await $.prompt.submit(typed('1'))
    await $.turn.complete(turn('Should I push it?', 't2'))
    await $.prompt.submit(typed('something else'))
    // The typed prompt took the buttons with it.
    await $.prompt.submit(typed('1'))
    expect(sent).toEqual(['1', 'something else', '1'])
    expect(asked).toEqual([])
  })

  test('a numbered list that did not become buttons keeps its numbers for Claude', async ($, on) => {
    const { sent } = session(on)
    const answer = 'Done:\n\n1. Fixed the parser\n2. Added tests\n\nShould I push it?'
    for (const text of ['1', '2']) {
      await $.turn.complete(turn(answer))
      await $.prompt.submit(typed(text))
    }
    expect(sent).toEqual(['1', '2'])
  })

  test('one number in doubt turns the keys off for the turn; a list past the buttons does not', async ($, on) => {
    const { sent } = session(on)
    await $.turn.complete(turn('Done:\n\n1. Fixed the parser\n\nShould I push it?'))
    await $.prompt.submit(typed('2'))
    await $.turn.complete(turn('Done:\n\n3. Fixed the parser\n\nShould I push it?'))
    await $.prompt.submit(typed('2'))
    expect(sent).toEqual(['2', 'No'])
  })

  test('a numbered list that became the buttons is what its numbers send', async ($, on) => {
    const { sent } = session(on)
    await $.turn.complete(turn(LISTED))
    await $.prompt.submit(typed('2'))
    expect(sent).toEqual(['Rewrite the lexer'])
  })

  test('a second numbered list beside the one that became buttons leaves every digit to Claude', async ($, on) => {
    const { sent } = session(on)
    const answer = `Steps so far:\n\n1. Read the logs\n2. Found the bug\n3. Wrote a test\n\n${LISTED}`
    for (const text of ['2', '3']) {
      await $.turn.complete(turn(answer))
      await $.prompt.submit(typed(text))
    }
    expect(sent).toEqual(['2', '3'])
  })

  test('a numbered list in a code block counts too', async ($, on) => {
    const { sent } = session(on)
    await $.turn.complete(turn('The log:\n\n```\n1. started\n```\n\nShould I push it?'))
    await $.prompt.submit(typed('1'))
    expect(sent).toEqual(['1'])
  })

  test('while band-toggle hides the band a digit is sent as typed, and picks again once it shows', async ($, on) => {
    const { sent } = session(on)
    let isHidden = true
    on('state.get', { plugin: 'band-toggle', key: 'hidden' }, () => ({ value: { value: isHidden, version: 1 } }))
    await $.turn.complete(turn('Should I push it?'))
    await $.prompt.submit(typed('2'))
    isHidden = false
    await $.turn.complete(turn('Should I push it?', 't2'))
    await $.prompt.submit(typed('2'))
    expect(sent).toEqual(['2', 'No'])
  })

  test('a digit claims the buttons as a press does, so they send once', async ($, on) => {
    const { sent } = session(on)
    await $.turn.complete(turn('Should I push it?'))
    const band = await $.ui.mount({ ...BAND, surface: 'terminal' })
    await Promise.all([band.press({ key: 'choice-0' }), $.prompt.submit(typed('2'))])
    await settle(() => sent.length >= 2)
    await band.unmount()
    expect(sent.filter(t => t === 'Yes' || t === 'No').length).toBe(1)

    // And a digit after the press finds nothing left to send.
    await $.turn.complete(turn('Should I push it?', 't2'))
    const again = await $.ui.mount({ ...BAND, surface: 'terminal' })
    await again.press({ key: 'choice-0' })
    await settle(() => sent.length >= 3)
    await again.unmount()
    await $.prompt.submit(typed('1'))
    expect(sent.slice(-2)).toEqual(['Yes', '1'])
  })

  test('with the log setting on, a digit is logged as a click with key: true', { options: { log: true } }, async ($, on) => {
    const files = new Map<string, string>()
    on('env.get', (_, e) => ({ value: e.name === 'HOME' ? '/home/u' : e.name === 'CLAUDE_CODE_ENTRYPOINT' ? 'cli' : undefined }))
    on('clock.now', () => ({ value: Date.UTC(2026, 11, 10, 20, 22, 30, 5) }))
    on('fs.write', (_, e) => {
      files.set(e.path, e.text)
      return { value: undefined }
    })
    on('turn.complete', () => ({ text: '' }))
    on('prompt.submit', (_, e) => ({ text: e.text }))
    await $.turn.complete(turn('Should I push it?'))
    await $.prompt.submit(typed('1'))
    await settle(() => files.size >= 2)
    const click = [...files].find(([path]) => path.endsWith('-click.json'))
    expect(JSON.parse(click![1])).toEqual({
      at: '2026-12-10T20:22:30.005Z',
      kind: 'click',
      turnId: 't1',
      picked: 'Yes',
      choices: ['Yes', 'No'],
      source: 'claude',
      key: true,
    })
  })
})

describe('numbered labels', () => {
  test('in the terminal each label leads with its number, and a click sends the plain text', async ($, on) => {
    const { sent } = session(on)
    await $.turn.complete(turn('Should I push it?'))
    const band = await $.ui.mount({ ...BAND, surface: 'terminal' })
    expect((await band.find({ type: 'Button', key: 'choice-0' }))?.text).toBe('1 Yes')
    expect((await band.find({ type: 'Button', key: 'choice-1' }))?.text).toBe('2 No')
    expect(await band.find({ type: 'Text', text: 'type 1-2 or ctrl+x tab' })).toBeDefined()
    await band.press({ key: 'choice-1' })
    await settle(() => sent.length > 0)
    await band.unmount()
    expect(sent).toEqual(['No'])
  })

  test('the number comes before a repo step’s mark', async ($, on) => {
    session(on)
    on('tool.call', () => ({ result: '1 failed, 12 passed', isError: true as const }))
    await $.tool.call({ tool: 'Bash', command: 'npm test' })
    await $.turn.complete(turn('I changed the parser.'))
    await settle()
    const band = await $.ui.mount({ ...BAND, surface: 'terminal' })
    expect((await band.find({ type: 'Button', key: 'choice-0' }))?.text).toBe('1 ⎇ Fix the failing tests')
    expect(await band.find({ type: 'Text', text: 'type 1 or ctrl+x tab' })).toBeDefined()
    await band.unmount()
  })

  test('when a numbered list makes a digit Claude’s, the terminal draws no numbers and the old hint', async ($, on) => {
    session(on)
    await $.turn.complete(turn('Done:\n\n1. Fixed the parser\n2. Added tests\n\nShould I push it?'))
    const band = await $.ui.mount({ ...BAND, surface: 'terminal' })
    expect((await band.find({ type: 'Button', key: 'choice-0' }))?.text).toBe('Yes')
    expect((await band.find({ type: 'Text', text: /ctrl\+x/ }))?.text).toBe('ctrl+x tab to pick')
    await band.unmount()
  })

  test('the why line still follows the focused button', async ($, on) => {
    session(on)
    on('ui.focus', { plugin: '*' }, () => ({}))
    await $.turn.complete(turn(LISTED))
    const band = await $.ui.mount({ ...BAND, props: { ...BAND.props, isFocused: true }, surface: 'terminal' })
    await $.ui.focus({ component: 'AbovePrompt', requestId: 'band', plugin: 'next-action-hero', element: 'choice-1', origin: { kind: 'person' } } as const)
    await band.redraw()
    expect((await band.find({ type: 'Button', key: 'choice-1' }))?.text).toBe('2 Rewrite the lexer')
    expect((await band.find({ type: 'Text', text: /^from / }))?.text).toBe('from a list ("Which one would you like?"): "Rewrite the lexer"')
    await band.unmount()
  })

  test('Desktop labels carry no number and no hint', async ($, on) => {
    session(on, 'claude-desktop')
    await $.turn.complete(turn('Should I push it?'))
    const band = await $.ui.mount({ ...BAND, surface: 'desktop' })
    expect((await band.find({ type: 'Button', key: 'choice-0' }))?.text).toBe('Yes')
    expect((await band.find({ type: 'Button', key: 'choice-1' }))?.text).toBe('No')
    expect(await band.find({ type: 'Text', text: /ctrl\+x/ })).toBeUndefined()
    await band.unmount()
  })
})

describe('blockedDigits', () => {
  test('a number a list item has, unless that item is the button with the same number', () => {
    expect(blockedDigits('Should I push it?', [undefined, undefined])).toEqual([])
    expect(blockedDigits('1. a\n2. b', [undefined, undefined])).toEqual([1, 2])
    expect(blockedDigits('1. a\n2. b', [1, 2])).toEqual([])
    expect(blockedDigits('1. a\n2. b\n\n1. c', [1, 2])).toEqual([1])
    expect(blockedDigits('> 3) quoted\n(4) bracketed\n  **5.** bold\n10. ten', [])).toEqual([3, 4, 5])
  })
})

describe('a reply that asks for a number', () => {
  test('a digit typed after "how many" is the answer, sent as typed, and the labels carry no numbers', async ($, on) => {
    const { sent } = session(on)
    await $.turn.complete(turn('Should I push it? Also, how many workers should the pool use?'))
    const band = await $.ui.mount({ ...BAND, surface: 'terminal' })
    expect((await band.find({ type: 'Button', key: 'choice-0' }))?.text).toBe('Yes')
    await band.unmount()
    await $.prompt.submit(typed('2'))
    expect(sent).toEqual(['2'])
  })

  test('asksForNumber reads only the questions', () => {
    expect(asksForNumber('How many retries?')).toBe(true)
    expect(asksForNumber('Should I push it? Which port should it listen on?')).toBe(true)
    expect(asksForNumber('Should I push it?')).toBe(false)
    expect(asksForNumber('I counted how many files changed. Should I push it?')).toBe(false)
    expect(blockedDigits('How many workers?', [1, 2])).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9])
  })

  test('each way of asking for a number counts, near the end of the reply only', () => {
    const phrases = [
      'how many', 'how much', 'how long', 'how often', 'how big', 'how far',
      'what number', 'what port', 'what version', 'what size', 'what count', 'what percent', 'what percentage', 'what value',
      'which number', 'which port', 'which line', 'which version', 'which step', 'which item',
      'pick a number', 'a number from', 'a number between',
    ]
    // Compared as a list, so a failure names the phrase that no longer counts.
    expect(phrases.filter(p => !asksForNumber(`Should I push it? And ${p} should it be?`))).toEqual([])
    expect(asksForNumber(`How many retries? ${'I set it to three and moved on. '.repeat(30)}Should I push it?`)).toBe(false)
    expect(asksForNumber(`How many retries should it make? ${'The default is three. '.repeat(5)}`)).toBe(true)
  })
})
