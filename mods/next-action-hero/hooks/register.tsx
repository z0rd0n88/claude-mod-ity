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
// The words that lead an inline "pick A, B, or C". Not a bare "between": prose uses it for ranges.
// "pick one, and I'll …" names no options.
const PICK = /\b(?:pick|choose|select|decide)\b(?:\s+(?:one|one of|from|between))?\s*:?\s+(?:options?\s+)?(?!one\s*,)(.+)$/i
// Say "push", or reply "keep", "drop" or "redact": each quote is a button. Not "says", and not "ask it to reply": those quote someone else.
const SAY = /\b(?:say|(?<!\bto )reply|type)\s+((?:["“][^"”\n]{1,60}["”](?:\s*,)?\s*(?:or\s+)?)+)/gi
const QUOTED = /["“]([^"”\n]{1,60})["”]/g
const LIST_ITEM = /^\s*(?:[-*+•]|\d+[.)])\s+(.+)$/
// A line that introduces the list under it as choices: it ends in ? or :, and a : line names a decision.
const LIST_CUE = /\?\s*$|\b(?:options?|choose|pick|decide|decisions?|still open|waiting on you|your call)\b.*:\s*$|\breply with (?:the|a) (?:number|letter)\b/i
// What a Next: step asks you to send back. A pick or text you must type gets no button; a check gets its outcome; any other task gets Done.
// A pick is tested before "I'll": "pick one, and I'll write it" waits on your pick. Pasting into a session is a task, pasting back is text.
const NEXT_PICK = /\b(?:reply with|pick|choose)\b/i
const NEXT_NEEDS_TEXT = /\b(?:paste (?:it|them|here|back|the (?:first|last|output|error|result|log))|send me|share|tell me (?:which|what|how))\b/i
const NEXT_CHECK = /\b(?:check|look|confirm|verify|try|make sure|see (?:if|whether)|tell me (?:if|whether))\b/i

/** Markdown down to the words a person reads. */
function plain(s: string): string {
  return s
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\*\*|__/g, '')
    .replace(/^[*_]+|[*_]+$/g, '')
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
    .split(/\s*,\s*(?:and\s+|or\s+)?|\s+(?:or|and)\s+/i)
    .map(p => p.trim())
    .filter(Boolean)
  return parts.length >= 2 && parts.every(p => p.split(' ').length <= 6) ? parts : []
}

/**
 * The answer's closing "A, or B?" -> [A, B], or [] when it has none.
 * Only the last sentence of the last line (above a Links: footer): a question mid-answer is prose.
 * No word cap, unlike splitOptions: these options are whole replies ("Do signup/auth next on one form").
 * The closing-line, "?" and ", or " checks keep prose out; MAX_CHARS keeps the button whole.
 */
function eitherOr(q: string): string[] {
  if (!q.endsWith('?')) return []
  const parts = q
    .slice(0, -1)
    .replace(/^.*:\s+/, '')
    .replace(YES_NO, '')
    .replace(/^\s*(?:me\s+)?to\s+/i, '')
    .split(/,\s+or\s+/i)
    .map(p => p.trim().replace(/^(?:would you rather|do you want (?:me )?to|should i|shall i)\s+/i, ''))
  // Not an option: a part with an unmatched bracket, cut from "(Yes, or Not now)"; a part with a comma, cut from "A, B, or C";
  // a part that is its own question ("is a restart enough"). A first part may open "Do" or "Have" as an order: "Do signup next".
  const open = (p: string): boolean => (p.match(/\(/g)?.length ?? 0) !== (p.match(/\)/g)?.length ?? 0)
  const asks = (p: string, i: number): boolean =>
    (i > 0 ? /^(?:is|are|was|were|do|does|did|can|could|will|would|should|has|have)\b/i : /^(?:is|are|was|were|does|did|can|could|will|would|should|has)\b/i).test(p)
  if (parts.length < 2 || parts.some((p, i) => !p || p.length > MAX_CHARS || open(p) || p.includes(',') || asks(p, i))) return []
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
  const words = text.split(/[,(:;—]|\.(?:\s|$)/)[0]!.trim().split(/\s+/)
  return words.length <= 6 && words[0] ? words.join(' ') : undefined
}

/** Every choice the answer offers, in reading order, de-duplicated. */
export function findChoices(answer: string): string[] {
  const lines = answer.replace(/```[\s\S]*?```/g, '').split('\n')
  const closing = closingSentence(lines)
  const either = eitherOr(closing)
  const out: string[] = []
  const add = (s: string): void => {
    const t = plain(s.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' '))
    if (t && t.length <= MAX_CHARS && !out.some(o => o.toLowerCase() === t.toLowerCase())) out.push(t)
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
        // A list that opens a run decides once, from the line above it, or from being the answer's end.
        const before = lines.slice(0, i).reverse().find(l => l.trim()) ?? ''
        listIsChoice = LIST_CUE.test(before)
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
    said.forEach(add)

    const next = /^\W*next\W*:\W*\s*(.+)$/i.exec(line)
    // A button is the user's reply, never Claude's line read back: approve Claude's step, or report how the user's went.
    if (next && !said.length && !/:\s*$/.test(line)) {
      const step = next[1]!
      const reply = NEXT_PICK.test(step)
        ? []
        : /\bI(?:['’]ll| will| can)\b/.test(step)
          ? ['Go ahead']
          : NEXT_NEEDS_TEXT.test(step)
            ? []
            : NEXT_CHECK.test(step)
              ? ['It worked', 'It didn’t work']
              : ['Done']
      reply.forEach(add)
    }

    for (const s of sentences(plain(line))) {
      const pick = PICK.exec(s)
      const opts = pick ? splitOptions(pick[1]!) : []
      // Past a lead-in: "Question for you: should I …?"
      const q = s.replace(/^[^:]*:\s+/, '')
      const yesNo = YES_NO.test(q) || (s === closing && CLOSING_YES_NO.test(q))
      if (opts.length) opts.forEach(add)
      // "Should I X, or Y?" offers X and Y, not Yes and No.
      else if (s.endsWith('?') && yesNo && !(either.length && /,\s+or\s+/i.test(s))) {
        add('Yes')
        add('No')
      }
    }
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
    const home = await $.env.get('HOME')
    const dir = (await $.env.get('CLAUDE_CONFIG_DIR')) ?? (home ? `${home}/.claude` : undefined)
    if (!dir) throw new Error('neither CLAUDE_CONFIG_DIR nor HOME is set')
    const at = new Date(await $.clock.now()).toISOString()
    const name = `${at.slice(11, 23).replace(/:/g, '')}-${turnId.replace(/[^\w-]/g, '_')}-${kind}.json`
    await $.fs.write(`${dir}/logs/next-action-hero/${at.slice(0, 10)}/${name}`, `${JSON.stringify({ at, kind, turnId, ...entry }, null, 2)}\n`)
  } catch (err) {
    $.ui.log(`next-action-hero: audit log not written: ${err instanceof Error ? err.message : String(err)}`)
  }
}

async function choose($: EngineInterface, text: string): Promise<void> {
  const shown = await read($, choices)
  const turnId = await read($, shownFor)
  await update($, choices, () => [])
  await audit($, 'click', turnId, { picked: text, choices: shown })
  await $.prompt.submit({ text, asUser: true })
}

export const register: Register = on => {
  // Desktop's next-step box (the app's wrap_up tool) draws its own buttons when it has actions; the band yields to it.
  on('tool.call', async ($, e, next) => {
    if (e.agentId === undefined && e.tool === 'mcp__ccd_turn__wrap_up' && e.actions?.length) {
      await update($, boxed, () => true)
    }
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined) {
      const list = e.reason === 'answer' && !(await read($, boxed)) ? findChoices(e.answer) : []
      await update($, boxed, () => false)
      await update($, choices, () => list)
      await update($, shownFor, () => e.turnId)
      if (e.reason === 'answer') await audit($, 'turn', e.turnId, { answer: e.answer, choices: list })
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
            <Button key={`choice-${i}`} label={fraktur(c)} onPress={() => void choose($, c)} />
          ))}
          {/* The terminal draws buttons as [ label ] with no sign they take focus. */}
          {e.surface === 'terminal' && <Text dimColor>ctrl+x tab to pick</Text>}
        </Box>
        {below}
      </Box>
    )
  })
}
