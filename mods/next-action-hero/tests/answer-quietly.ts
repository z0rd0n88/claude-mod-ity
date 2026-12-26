/**
 * Answers the calls the mod makes on its own after a turn, so a test can turn Haiku suggestions (and, later, saved buttons) on
 * without answering each call by hand: ui.log, model.complete, store.get/set/keys/delete and, when asked, process.run.
 *
 * Not a test file: the runner runs only *.test.ts(x), and test files import this one like any module.
 *
 * The kit refuses a second on() for the same call ("registered twice"), so a test never adds its own handler for a call this
 * helper answers. It passes its answer here instead, or `false` to keep that call for its own on().
 *
 * An unanswered call throws inside the mod, which catches it, so the test still passes and the kit only names the call under a
 * failure ("the engine reported: ... no implementation for ..."). Answering it here keeps a test from passing because a call failed.
 */

export const USAGE = { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }

/** A model.complete answer with no text, as the engine gives one. The mod logs "no suggestion (<reason>)" and shows nothing. */
export const unanswered = (reason = 'empty-reply') => ({ value: { isAnswered: false as const, reason, usage: USAGE } })
/** A model.complete answer with text. */
export const answered = (text: string) => ({ value: { isAnswered: true as const, text, usage: USAGE } })
/** A process.run answer. */
export const ran = (stdout: string, exitCode = 0, stderr = '') => ({ value: { exitCode, stdout, stderr, isStdoutTruncated: false, isStderrTruncated: false } })

export type ModelCall = { model: string; system: string; prompt: string; maxTokens?: number; timeoutMs?: number }
export type StoreCall = { op: 'get' | 'set' | 'keys' | 'delete'; key?: string; value?: unknown; ifVersion?: number }
type Answer = { value: unknown } | Promise<{ value: unknown }>

// The kit's on(), as far as this helper uses it. The kit's own types live in the engine and are not in the repo.
type On = (call: any, answer: (_: unknown, e: any) => any) => unknown

export interface Overrides {
  /** Answers each log line after it is recorded. `false`: the test answers ui.log itself. */
  log?: false | ((text: string) => Answer)
  /** Answers each Haiku call after it is recorded; the call's number counts from 0. Default: unanswered(). */
  model?: false | ((call: ModelCall, n: number) => Answer)
  /** What $.store holds at the start. `false`: the test answers the store calls itself. */
  store?: false | Readonly<Record<string, unknown>>
  /**
   * Off by default, since many tests answer process.run themselves. `true`: no repo, so the mod offers no repo step (git rev-parse
   * fails, gh finds nothing). A function answers each command after it is recorded.
   */
  run?: boolean | ((argv: readonly string[]) => Answer)
}

export interface Quiet {
  /** The text of every ui.log line, in order. */
  logs: string[]
  /** Every Haiku call, in order. */
  models: ModelCall[]
  /** What $.store holds now, keyed as the mod wrote it. */
  store: Map<string, unknown>
  /** Every store call, in order. */
  storeCalls: StoreCall[]
  /** The argv of every process.run, in order (only when `run` is on). */
  runs: string[][]
}

const noRepo = (argv: readonly string[]) =>
  argv[0] === 'git' ? ran('', 128, 'fatal: not a git repository (or any of the parent directories): .git') : ran('', 1)

export function answerQuietly(on: On, overrides: Overrides = {}): Quiet {
  const quiet: Quiet = { logs: [], models: [], store: new Map(Object.entries(overrides.store || {})), storeCalls: [], runs: [] }

  const { log } = overrides
  if (log !== false) {
    on('ui.log', (_, e: { text: string }) => {
      quiet.logs.push(String(e.text))
      return log ? log(String(e.text)) : { value: undefined }
    })
  }

  const { model } = overrides
  if (model !== false) {
    on('model.complete', (_, e: ModelCall) => {
      const call: ModelCall = { model: e.model, system: String(e.system), prompt: String(e.prompt), maxTokens: e.maxTokens, timeoutMs: e.timeoutMs }
      quiet.models.push(call)
      return model ? model(call, quiet.models.length - 1) : unanswered()
    })
  }

  if (overrides.store !== false) {
    // A version per key, as the engine keeps one: 0 for unset, one more for each write.
    const versions = new Map<string, number>()
    const version = (key: string): number => versions.get(key) ?? (quiet.store.has(key) ? 1 : 0)
    on('store.get', (_, e: { key: string }) => {
      quiet.storeCalls.push({ op: 'get', key: e.key })
      return { value: quiet.store.has(e.key) ? { value: quiet.store.get(e.key), version: version(e.key) } : { version: 0 } }
    })
    on('store.set', (_, e: { key: string; value: unknown; ifVersion?: number }) => {
      quiet.storeCalls.push({ op: 'set', key: e.key, value: e.value, ...(e.ifVersion !== undefined && { ifVersion: e.ifVersion }) })
      const now = version(e.key)
      if (e.ifVersion !== undefined && e.ifVersion !== now) return { value: { isSet: false, version: now } }
      quiet.store.set(e.key, e.value)
      versions.set(e.key, now + 1)
      return { value: { isSet: true, version: now + 1 } }
    })
    on('store.keys', () => {
      quiet.storeCalls.push({ op: 'keys' })
      return { value: [...quiet.store.keys()] }
    })
    on('store.delete', (_, e: { key: string }) => {
      quiet.storeCalls.push({ op: 'delete', key: e.key })
      // Unset again, as a key never written: version 0. The engine's own version after a delete was not checked.
      quiet.store.delete(e.key)
      versions.delete(e.key)
      return { value: undefined }
    })
  }

  const { run } = overrides
  if (run) {
    on('process.run', (_, e: { argv: readonly string[] }) => {
      const argv = [...e.argv]
      quiet.runs.push(argv)
      return run === true ? noRepo(argv) : run(argv)
    })
  }

  return quiet
}
