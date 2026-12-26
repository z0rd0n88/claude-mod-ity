import { describe, expect, test } from 'claude-code/testing'

const COMMAND = { origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 100 } } as const

/** Starts a session with a store in memory and a log that keeps every line. */
async function start($: any, on: any, opts: { sent?: unknown[]; refuse?: (key: string) => boolean } = {}) {
  const store = new Map<string, unknown>()
  const logs: string[] = []
  const registered: string[] = []
  on('store.get', (_: any, e: any) => ({ value: store.get(e.key) }))
  on('store.set', (_: any, e: any) => {
    if (opts.refuse?.(e.key)) throw new Error('bad key')
    store.set(e.key, e.value)
    return { value: undefined }
  })
  on('ui.log', (_: any, e: any) => {
    logs.push(e.text)
    return { value: undefined }
  })
  // Beneath the mod: the engine taking the prompt, kept with its origin.
  on('prompt.submit', (_: any, e: any) => {
    opts.sent?.push({ text: e.text, origin: e.origin })
    return { text: e.text }
  })
  on('session.start', (_: any, e: any) => ({ cwd: e.cwd }))
  on('command.register', (_: any, e: any) => {
    registered.push(e.name)
    return { value: { command: e.name } }
  })
  await $.session.start({ surface: 'desktop', isInteractive: true, cwd: '/work' })
  const run = async (args: string) => (await $.command.run({ command: 'nah-probes', args, ...COMMAND })).text as string
  return { store, logs, registered, run }
}

describe('nah-probes', () => {
  test('a session start registers the command', async ($, on) => {
    const { registered } = await start($, on)
    expect(registered).toEqual(['nah-probes'])
  })

  test('the exact probe text is rewritten, and the rewrite carries the origin', async ($, on) => {
    const sent: unknown[] = []
    await start($, on, { sent })

    await $.prompt.submit({ text: 'nah-probe-rewrite', wait: false, origin: { kind: 'composer' } })

    // A click sent by another mod carries that mod's origin instead.
    await $.prompt.submit({ text: 'nah-probe-rewrite', wait: false, origin: { kind: 'plugin', name: 'next-action-hero', asUser: true } } as any)

    expect(sent).toEqual([
      { text: 'nah-probe-rewrite was rewritten by nah-probes (origin: {"kind":"composer"})', origin: { kind: 'composer' } },
      {
        text: 'nah-probe-rewrite was rewritten by nah-probes (origin: {"kind":"plugin","name":"next-action-hero","asUser":true})',
        origin: { kind: 'plugin', name: 'next-action-hero', asUser: true },
      },
    ])
  })

  test('every other prompt goes through untouched', async ($, on) => {
    const sent: unknown[] = []
    await start($, on, { sent })

    for (const text of ['hello', ' nah-probe-rewrite', 'nah-probe-rewrite ', 'NAH-PROBE-REWRITE', 'nah-probe-rewrite please', ''])
      await $.prompt.submit({ text, wait: false, origin: { kind: 'composer' } })

    expect(sent).toEqual(
      ['hello', ' nah-probe-rewrite', 'nah-probe-rewrite ', 'NAH-PROBE-REWRITE', 'nah-probe-rewrite please', ''].map(text => ({
        text,
        origin: { kind: 'composer' },
      })),
    )
  })

  test('log writes one line to the transcript and answers with it', async ($, on) => {
    const { logs, run } = await start($, on)

    const text = await run('log')

    expect(text).toBe('nah-probes: if you can read this line in the transcript, $.ui.log works here ("desktop")')
    expect(logs.some(line => line.includes('if you can read this line'))).toBe(true)
  })

  test('store reports each key it tried, and keeps the 4,000-character value', async ($, on) => {
    const { store, run } = await start($, on)

    const text = await run('store')

    expect(text).toContain('ok "plain"')
    expect(text).toContain('ok "repo:/home/x/proj"')
    expect(text).toContain('ok "repo:C:\\\\Users\\\\x"')
    expect(text).toMatch(/ok "repo:[0-9a-f]{64}"/)
    expect(text).toContain('ok "long-value"')
    expect((store.get('long-value') as string).length).toBe(4000)
  })

  test('store reports a key the store refuses, and goes on to the rest', async ($, on) => {
    const { run } = await start($, on, { refuse: key => key.includes('\\') })

    const text = await run('store')

    expect(text).toContain('FAILED "repo:C:\\\\Users\\\\x"')
    expect(text).toContain('ok "plain"')
    expect(text).toContain('ok "long-value"')
  })

  test('count adds 50 each run, and count reset starts it again', async ($, on) => {
    const { store, run } = await start($, on)

    expect(await run('count')).toContain('started at 0, this run added 50, now 50')
    expect(await run('count')).toContain('started at 50, this run added 50, now 100')
    expect(store.get('count')).toBe(100)

    expect(await run('count reset')).toContain('reset to 0')
    expect(store.get('count')).toBe(0)
  })

  test('every run logs the fields of its event and counts the runs', async ($, on) => {
    const { logs, run } = await start($, on)

    expect(await run('who')).toContain('run #1 this session')
    expect(await run('who')).toContain('run #2 this session')

    const lines = logs.filter(line => line.includes('nah-probes run #'))
    expect(lines.length).toBe(2)
    expect(lines[1]).toContain('run #2')
    expect(lines[0]).toContain('origin')
    expect(lines[0]).toContain('"kind":"composer"')
    expect(lines[0]).toContain('"args":"who"')
  })

  test('an unknown subcommand answers with the usage', async ($, on) => {
    const { run } = await start($, on)
    expect(await run('nope')).toContain('Usage:')
  })
})
