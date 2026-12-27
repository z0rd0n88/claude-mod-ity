import type { EngineInterface, Register } from 'claude-code'

// Temporary: four live checks for the next-action-hero build plan. See README.md.

export const COMMAND = 'nah-probes'
export const REWRITE = 'nah-probe-rewrite'
export const COUNT_KEY = 'count'
export const COUNT_RUNS = 50
// The pause between reading the counter and writing it back, so two sessions running at once overlap.
const COUNT_PAUSE_MS = 15

// sha256 of "/home/x/proj", worked out ahead so the probe needs no crypto in the engine.
const SHA_KEY = 'repo:0e837629b59802ef0186ed49569b6a931ef4308de4c9b59ca3538e0f072fe815'
export const STORE_KEYS = ['plain', 'repo:/home/x/proj', 'repo:C:\\Users\\x', SHA_KEY, 'long-value'] as const

// What this session's start said about where it runs, for the log probe's line.
let surface = 'unknown'
// Runs of the command this session has seen, for the "who" probe.
let runs = 0

/** Any value as one line of JSON, or a note when it cannot be written as JSON. Never throws. */
export function show(value: unknown): string {
  try {
    const seen = new WeakSet<object>()
    const text = JSON.stringify(value, (_, v) => {
      if (typeof v === 'function') return '[function]'
      if (typeof v === 'bigint') return String(v)
      if (v && typeof v === 'object') {
        if (seen.has(v)) return '[circular]'
        seen.add(v)
      }
      return v
    })
    return text === undefined ? String(value) : text
  } catch (err) {
    return `[not JSON: ${String(err).slice(0, 100)}]`
  }
}

/** A line in the transcript that cannot throw. */
async function log($: EngineInterface, text: string): Promise<void> {
  try {
    await $.ui.log(text)
  } catch {
    // Nowhere left to say it.
  }
}

// The engine's types name no timer, so one is looked up at run time. Without one, a few turns of the event loop stand in.
type Timer = (done: () => void, ms: number) => unknown
const timer = (globalThis as { setTimeout?: Timer }).setTimeout
async function pause(ms: number): Promise<void> {
  if (typeof timer === 'function') return new Promise<void>(done => void timer(done, ms))
  for (let i = 0; i < 20; i++) await Promise.resolve()
}

async function storeProbe($: EngineInterface): Promise<string> {
  const lines: string[] = []
  for (const key of STORE_KEYS) {
    const value = key === 'long-value' ? 'x'.repeat(4000) : `nah-probes value for ${key}`
    try {
      await $.store.set(key, value)
      const back = await $.store.get(key)
      lines.push(`${back === value ? 'ok' : 'MISMATCH'} ${show(key)}${back === value ? '' : ` read back ${show(back).slice(0, 80)}`}`)
    } catch (err) {
      lines.push(`FAILED ${show(key)}: ${String(err).slice(0, 200)}`)
    }
  }
  return `nah-probes store (${surface}):\n${lines.join('\n')}`
}

async function countProbe($: EngineInterface, isReset: boolean): Promise<string> {
  if (isReset) {
    await $.store.set(COUNT_KEY, 0)
    return 'nah-probes count reset to 0.'
  }
  const read = async () => {
    const value = await $.store.get(COUNT_KEY)
    return typeof value === 'number' ? value : 0
  }
  const start = await read()
  for (let i = 0; i < COUNT_RUNS; i++) {
    const was = await read()
    await pause(COUNT_PAUSE_MS)
    await $.store.set(COUNT_KEY, was + 1)
  }
  const end = await read()
  return `nah-probes count: started at ${start}, this run added ${COUNT_RUNS}, now ${end}. Two runs at once from 0 should end at ${COUNT_RUNS * 2}.`
}

async function logProbe($: EngineInterface): Promise<string> {
  const line = `nah-probes: if you can read this line in the transcript, $.ui.log works here (${surface})`
  await log($, line)
  return line
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    try {
      surface = show((e as { surface?: unknown }).surface)
      await $.command.register({
        name: COMMAND,
        description: 'Temporary live checks for next-action-hero',
        argumentHint: 'log | store | count | count reset | who',
      })
    } catch (err) {
      await log($, `nah-probes could not register its command: ${String(err).slice(0, 200)}`)
    }
    return next(e)
  })

  // Probe 2. Only the exact text is changed; every other prompt goes through as it came.
  on('prompt.submit', async ($, e, next) => {
    let changed = e
    try {
      if (e.text === REWRITE) changed = { ...e, text: `${REWRITE} was rewritten by nah-probes (origin: ${show(e.origin)})` }
    } catch {
      changed = e
    }
    return next(changed)
  })

  on('command.run', { command: COMMAND }, async ($, e) => {
    // Probe 4: every run, whoever started it, logs what the event carried.
    runs++
    const fields = (() => {
      try {
        return Object.keys(e).join(', ')
      } catch {
        return '?'
      }
    })()
    await log($, `nah-probes run #${runs} this session. Fields: ${fields}. Event: ${show(e)}`)

    try {
      const args = String(e.args ?? '').trim()
      if (args === 'log') return { text: await logProbe($) }
      if (args === 'store') return { text: await storeProbe($) }
      if (args === 'count' || args === 'count reset') return { text: await countProbe($, args === 'count reset') }
      if (args === 'who') return { text: `nah-probes who: run #${runs} this session. Fields: ${fields}.` }
      return { text: 'Usage: /nah-probes log | store | count | count reset | who' }
    } catch (err) {
      return { text: `nah-probes failed: ${String(err).slice(0, 200)}` }
    }
  }).catch(() => ({ text: 'nah-probes failed before it could answer.' }))
}
