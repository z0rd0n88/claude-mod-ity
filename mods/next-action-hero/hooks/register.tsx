import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Choices } from '../types'

// The choices Claude's last answer offered, each one the exact text a click sends.
const choices = atom({ plugin: 'next-action-hero', key: 'choices' } as const, [] as Choices)
// The turn those choices came from, so a click's log entry names the reply it answered.
const shownFor = atom({ plugin: 'next-action-hero', key: 'turnId' } as const, '')
// Set when this turn gave Desktop's next-step box its own buttons.
const boxed = atom({ plugin: 'next-action-hero', key: 'boxed' } as const, false)

const MAX = 8
// A button shows its whole text, the exact prompt a click sends; a longer choice is dropped, never cut.
const MAX_CHARS = 160

// A yes/no question opens with one of these.
const YES_NO = /^(?:should|shall|can|may) (?:i|we)\b|^(?:want|ok|okay) (?:me )?to\b|^(?:do|would) you (?:want|like)\b|^ready (?:for me )?to\b/i
// The answer's closing question opens with one of these when it asks yes or no. Only the closing one: mid-answer they are prose.
const CLOSING_YES_NO = /^(?:have|has|did|does|do|is|are|was|were) (?:you|it|they|the|this|that|these|those|both|all)\b/i
// An order to pick, and the cue its options follow: "Pick one: A or B", "select between A and B". In prose the verb comes mid-sentence.
const PICK = /^(?:\W*next\W+|please\s+)?(?:pick|choose|select|decide)(?:\s+(?:one|one of|from|between)\s*:\s*|\s+(?:one of|between)\s+|\s*:\s*|\s+(?=options?\s))(?:options?\s+)?(.+)$/i
// Say "push", reply "keep", "drop" or "redact", tell me "looks good": each quote is a button. Only as an order to the reader:
// after punctuation or a joining word. 'The logs say "x"' and 'ask it to reply "x"' quote someone else.
const SAY = /(?:\bto say|(?:^|[^\w\s]\s*|\b(?:then|or|and|just|please|can|you)\s+)(?:say|reply(?:\s+with)?|tell me))\s+((?:["“][^"”\n]{1,60}["”](?:\s*,)?\s*(?:or\s+)?)+)/gi
const QUOTED = /["“]([^"”\n]{1,60})["”]/g
// Later on the same line: say "all" to update them, or "remove stale" to clean up.
const OR_SAY = /\bor\s+["“]([^"”\n]{1,60})["”]/gi
const LIST_ITEM = /^\s*(?:[-*+•]|\d+[.)])\s+(.+)$/
// A line that introduces the list under it as choices: a : line names a decision, or it asks for the number.
const LIST_CUE = /\b(?:options?|choose|pick)\b.*:\W*$|\b(?:decide|decisions?|still open|waiting on you|your call)\b.*:\s*$|\breply with (?:the|a) (?:number|letter)\b/i
// So does a question that asks the reader or offers Claude's work. One that explains ("Why did it fail?") does not.
const LIST_QUESTION = /^(?!\W*(?:why|how|what (?:did|does|changed|happened))\b).*\b(?:which|whose|who|next|you|i|me|we)\b.*\?$/i
// Or the line right after the list asks which of it.
const LIST_ASKED_AFTER = /\bwhich (?:one|option|approach|of (?:these|those|them)|would you)\b.*\?/i
// A Next: step that waits on your words: a pick, a pasted result, something to tell Claude. Tested before "I'll": "pick one, and I'll
// write it" waits on you. Pasting the text above, or into a session, is a task; "tell me when" is a report, "tell me if" a check.
const NEXT_NEEDS_YOU = /\b(?:(?:reply with|pick|choose|decide|send me|share)\b|paste\b(?!.*\b(?:above|below|into)\b)|tell me (?!when|once|(?:if|whether) (?!to\b)))/i
const NEXT_CHECK = /\b(?:check|look|confirm|verify|try|make sure|see (?:if|whether)|tell me (?:if|whether))\b/i

/** Markdown down to the words a person reads. */
function plain(s: string): string {
  return s
    .replace(/!?\[([^[\]]*)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\*\*|^\*|\*$/g, '')
    .replace(/^_([^_]+)_$/, '$1')
    .replace(/\s+/g, ' ')
    .trim()
}

function sentences(line: string): string[] {
  return line.split(/(?<=[.?!])\s+(?=[A-Z"“])/).map(s => s.trim()).filter(Boolean)
}

/** "A, B, and C" / "A or B" -> its parts, or [] when it is not a short list. */
function splitOptions(s: string): string[] {
  const parts = s
    .replace(/[.?!:]+$/, '')
    .replace(/,?\s+and I(?:['’]ll| will| can)\b.*$/i, '')
    .split(/\s*,\s*(?:and\s+|or\s+)?|\s+(?:or|and)\s+/i)
    .map(p => p.trim())
    .filter(Boolean)
  return parts.length >= 2 && parts.every(p => p.split(' ').length <= 6) ? parts : []
}

/**
 * The answer's closing "A, or B?" -> [A, B], or [] when it has none.
 * Only the last sentence of the last line (above a Links: footer): a question mid-answer is prose.
 * Split at ", or " the options have no word cap: they are whole replies ("Do signup/auth next on one form").
 * "A or B?" and "A, B or C?" split only after an opener ("Should I", "What next:") and into short options, since commas and "or" join prose too.
 */
function eitherOr(q: string): string[] {
  if (!q.endsWith('?') || !/\sor\s/i.test(q) || /\bor (?:not\?|(?:so|more|two)\b)|\bwhether or not\b/i.test(q)) return []
  const asked = q.slice(0, -1)
  const body = asked
    .replace(/^.*:\s+/, '')
    .replace(YES_NO, '')
    .replace(/^\s*(?:me\s+)?to\s+/i, '')
  let parts = body.split(/,\s+or\s+/i)
  if (parts.length < 2 || parts.some(p => p.includes(','))) {
    if (body === asked || /\b(?:whether|if|that|which|then|before|after|once)\b/i.test(body)) return []
    // With ", or C" at the end the commas divide, and an "or" inside an option stays: "the Docker or Podman setup".
    parts = body.split(/,\s+or\s/i.test(body) ? /\s*,\s*(?:or\s+)?/i : /\s*,\s*|\s+or\s+/i)
    if (parts.some(p => p.trim().split(/\s+/).length > 6)) return []
  }
  parts = parts.map(p => p.trim().replace(/^(?:would you rather|do you want (?:me )?to|should i|shall i)\s+/i, ''))
  // Not an option: a part with an unmatched bracket, cut from "(Yes, or Not now)"; a part that is its own question ("is a restart
  // enough"). A first part may open "Do" or "Have" as an order: "Do signup next".
  const open = (p: string): boolean => (p.match(/\(/g)?.length ?? 0) !== (p.match(/\)/g)?.length ?? 0)
  const asks = (p: string, i: number): boolean => /^(?:is|are|was|were|does|did|can|could|will|would|should|has)\b/i.test(p) || (i > 0 && /^(?:do|have)\b/i.test(p))
  if (parts.some((p, i) => !p || p.length > MAX_CHARS || open(p) || asks(p, i))) return []
  return parts.map(p => p[0]!.toUpperCase() + p.slice(1))
}

/** The last sentence of the answer's last line, above a Links: footer. */
function closingSentence(lines: string[]): string {
  const kept = lines.map(l => l.trim()).filter(Boolean)
  const links = kept.findLastIndex(l => /^links:$/i.test(l))
  const last = (links > 0 ? kept[links - 1] : kept.at(-1)) ?? ''
  return sentences(plain(last)).at(-1) ?? ''
}

/** A list sentence's opening words, up to its first clause break, when they fit a button: "Run the full local gate (…)" -> "Run the full local gate". */
function opening(text: string): string | undefined {
  const words = text.split(/[,(:;—]|\s[-–]\s|\.(?:\s|$)/)[0]!.trim().split(/\s+/)
  return words.length <= 6 && words[0] ? words.join(' ') : undefined
}

/** Every choice the answer offers, in reading order, de-duplicated. */
export function findChoices(answer: string): string[] {
  const lines = answer.replace(/(```|~~~)[\s\S]*?(?:\1|$)/g, '').split('\n')
  const closing = closingSentence(lines)
  const either = eitherOr(closing)
  const out: string[] = []
  const add = (s: string): void => {
    const t = plain(s.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' '))
    // The text comes from a reply that may quote a file or a web page. A click sends it as the person's prompt, so it must open as
    // plain words, a file name, an amount or a #ref: never with a prefix the prompt reads as a command (/, !, @, &, "# ").
    if (/^(?:[\p{L}\p{N}_.$]|#\d)/u.test(t) && t.length <= MAX_CHARS && !out.some(o => o.toLowerCase() === t.toLowerCase())) out.push(t)
  }

  let intro = ''
  let listIsChoice = false
  let itemNo = 0
  lines.forEach((raw, i) => {
    const line = raw.trim()
    if (!line) return
    const item = LIST_ITEM.exec(raw)
    if (item) {
      if (!intro) {
        // A list decides once, from the lines around it.
        const before = lines.slice(0, i).findLast(l => l.trim()) ?? ''
        const after = plain(lines.slice(i).find(l => l.trim() && !/^\s/.test(l) && !LIST_ITEM.test(l)) ?? '')
        listIsChoice = LIST_CUE.test(before) || LIST_QUESTION.test(plain(before)) || LIST_ASKED_AFTER.test(after)
        intro = before || '(start)'
        itemNo = 0
      }
      itemNo++
      if (listIsChoice) {
        // A short option is a reply as it stands; a sentence is a decision, so the reply picks it by its #ref.
        const text = plain(item[1]!)
        const ref = /[\w.-]*#\d+/.exec(text)?.[0]
        const subject = /^((?:[^\s,()]+\s+){0,7}?[^\s,()]+)\s+(?:needs|is (?:still )?(?:waiting|open|up to)|awaits)\b/i.exec(text)?.[1]
        if (text.split(' ').length <= 6 && !/[.?!]$/.test(text)) add(text)
        else add(`Start with ${ref ?? subject ?? opening(text) ?? `item ${itemNo}`}`)
      }
      return
    }
    intro = ''

    const said = [...line.matchAll(SAY)].flatMap(m => [...m[1]!.matchAll(QUOTED)].map(q => q[1]!))
    if (said.length) said.push(...[...line.matchAll(OR_SAY)].map(m => m[1]!))
    said.forEach(add)

    const next = /^[^\w|#]*next\W*:\W*\s*(.+)$/i.exec(line)
    // A button is the user's reply, never Claude's line read back: approve Claude's step, or report how the user's went.
    if (next && !said.length && !/:\s*$/.test(line)) {
      const step = next[1]!
      const reply = NEXT_NEEDS_YOU.test(step)
        ? []
        : /\bI(?:['’]ll| will| can)\b/.test(step)
          ? ['Go ahead']
          : NEXT_CHECK.test(step)
            ? ['It worked', 'It didn’t work']
            : ['Done']
      reply.forEach(add)
    }

    sentences(plain(line)).forEach((s, n, all) => {
      const pick = PICK.exec(s)
      const opts = pick ? splitOptions(pick[1]!) : []
      // Past a lead-in: "Question for you: should I …?"
      const q = s.replace(/^[^:]*:\s+/, '')
      // "Should we cache this? No, …" is answered already.
      const yesNo = (YES_NO.test(q) || (s === closing && CLOSING_YES_NO.test(q))) && !/^(?:yes|no)\b/i.test(all[n + 1] ?? '')
      if (opts.length) opts.forEach(add)
      // "Should I X, or Y?" offers X and Y, not Yes and No.
      else if (s.endsWith('?') && yesNo && !(either.length && s === closing)) {
        add('Yes')
        add('No')
      }
    })
  })
  either.forEach(add)
  return out.slice(0, MAX)
}

// Copied from fraktur-footer so the band's labels match the footer's; mods are separate plugins. Keep the two identical.
// Fraktur capitals C H I R Z sit in the letterlike block, not in the gaps of U+1D504..
const CAPITAL_GAPS: Record<string, string> = { C: 'ℭ', H: 'ℌ', I: 'ℑ', R: 'ℜ', Z: 'ℨ' }

// Digits and punctuation have no Fraktur form and pass through.
function fraktur(text: string): string {
  return text.replace(/[A-Za-z]/g, ch =>
    ch >= 'a' ? String.fromCodePoint(0x1d51e + ch.charCodeAt(0) - 97) : (CAPITAL_GAPS[ch] ?? String.fromCodePoint(0x1d504 + ch.charCodeAt(0) - 65)),
  )
}

/**
 * Writes one audit entry to <config dir>/logs/next-action-hero/<UTC day>/<time>-<turn>-<kind>.json.
 * A file per entry: $.fs.write replaces a whole file, so one shared file would lose entries
 * between concurrent sessions, and a day of replies could pass the 4 MiB write cap.
 * A failed write is reported in the transcript and never blocks the turn or the click.
 */
async function audit($: EngineInterface, kind: 'turn' | 'click', turnId: string, entry: Record<string, unknown>): Promise<void> {
  try {
    const home = (await $.env.get('HOME')) ?? (await $.env.get('USERPROFILE'))
    const dir = (await $.env.get('CLAUDE_CONFIG_DIR')) ?? (home ? `${home}/.claude` : undefined)
    if (!dir) throw new Error('no CLAUDE_CONFIG_DIR, HOME or USERPROFILE')
    const at = new Date(await $.clock.now()).toISOString()
    const name = `${at.slice(11, 23).replace(/:/g, '')}-${turnId.replace(/[^\w-]/g, '_')}-${kind}.json`
    await $.fs.write(`${dir}/logs/next-action-hero/${at.slice(0, 10)}/${name}`, `${JSON.stringify({ at, kind, turnId, ...entry }, null, 2)}\n`)
  } catch (err) {
    $.ui.log(`next-action-hero: audit log not written: ${err instanceof Error ? err.message : String(err)}`)
  }
}

async function choose($: EngineInterface, text: string, log: boolean): Promise<void> {
  const shown = await read($, choices)
  const turnId = await read($, shownFor)
  await update($, choices, () => [])
  if (log) await audit($, 'click', turnId, { picked: text, choices: shown })
  await $.prompt.submit({ text, asUser: true })
}

export const register: Register = (on, options) => {
  const log = options.log === true

  // Desktop's next-step box (the app's wrap_up tool) draws its own buttons when it has actions; the band yields to it.
  on('tool.call', { tool: 'mcp__ccd_turn__wrap_up' }, async ($, e, next) => {
    if (e.agentId === undefined && e.actions?.length) await update($, boxed, () => true)
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined) {
      const list = e.reason === 'answer' && !(await read($, boxed)) ? findChoices(e.answer) : []
      await update($, boxed, () => false)
      await update($, choices, () => list)
      await update($, shownFor, () => e.turnId)
      if (log && e.reason === 'answer') await audit($, 'turn', e.turnId, { answer: e.answer, choices: list })
    }
    return next(e)
  })

  on('prompt.submit', async ($, e, next) => {
    await update($, choices, () => [])
    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const below = await next(e)
    const list = await read($, choices)
    if (!list.length || e.props.hasSurvey || e.props.isWorking) return below
    const { Box, Button, Text } = $.ui.resolve(e)
    return (
      <Box flexDirection="column">
        <Box flexWrap="wrap" gap={1}>
          {list.map((c, i) => (
            // Only the label is Fraktur; the click sends the plain choice.
            <Button key={`choice-${i}`} label={fraktur(c)} onPress={() => void choose($, c, log)} />
          ))}
          {/* The terminal draws buttons as [ label ] with no sign they take focus. */}
          {e.surface === 'terminal' && <Text dimColor>ctrl+x tab to pick</Text>}
        </Box>
        {below}
      </Box>
    )
  })
}
