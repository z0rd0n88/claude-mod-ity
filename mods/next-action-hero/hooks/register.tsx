import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Choices, ChoiceSource, RepoWork } from '../types'
import { asksBack, hasWork, IDLE, inRepo, noteCall, repoSteps } from './repo-steps'

// The choices Claude's last answer offered, each one the exact text a click sends.
const choices = atom({ plugin: 'next-action-hero', key: 'choices' } as const, [] as Choices)
// Who put them there: Claude's reply, or the mod's own repo steps, which the band marks as such.
const source = atom({ plugin: 'next-action-hero', key: 'source' } as const, 'claude' as ChoiceSource)
// The turn those choices came from, so a click's log entry names the reply it answered.
const shownFor = atom({ plugin: 'next-action-hero', key: 'turnId' } as const, '')
// Set when this turn gave Desktop's next-step box its own buttons.
const boxed = atom({ plugin: 'next-action-hero', key: 'boxed' } as const, false)
// What this turn did that the repo can confirm, for the steps shown when the answer offers no choices.
const work = atom({ plugin: 'next-action-hero', key: 'work' } as const, IDLE)

const MAX = 8
// A button shows its whole text, the exact prompt a click sends; a longer choice is never drawn.
const MAX_CHARS = 160
// Past this a line is data, and the patterns below slow down on it.
const MAX_LINE = 2000

// A yes/no question opens with an offer, or asks how things stand.
const OFFER = /^(?:(?:should|shall|can|may) (?:i|we)(?! ask)|(?:want|ok|okay) (?:me )?to|(?:do|would) you (?:want|like)|ready (?:for me )?to)\b/i
const YES_NO = new RegExp(`${OFFER.source}|^(?:have|has|did|does|do|is|are|was|were) (?:you|it|they|the|this|that|these|those|both|all)\\b`, 'i')
// An "or" that joins no options: "or not?", "one or two tests".
const PLAIN_OR = /\bwhether or not\b|\bor not(?=\?)|(?<![\w,.])(?:\d|one|two|three|four) or (?:\d|two|three|four|five|so|more)(?= \w)/gi
// Someone else is talking: "The page says: …", "It reads: …", "The log's last line is: …".
const SPEAKER = /\b(?:says|said|reads|asks|asked|tells|told|contains|ha[sd] this|lists|states|prints|printed|(?:shows|showed)(?=[^,;]*:)|ends|wonder|comment|line is)\b/i

const LIST_ITEM = /^( {0,3})(?:[-*+•]|\d+[.)])\s+(.+)$/
// A line that asks the reader to choose from the list beside it. "Which files did I change?" reports.
const LIST_ASK = new RegExp(
  [
    /^which(?: \w+)?\?$/,
    /\bwhich (?:one|option|approach|of (?:these|those|them))\b.*[?:]$/,
    /\b(?:which|how|who|whose)\b.*\b(?:(?:should|shall) (?:i|we)|(?:would|do) you (?:like|prefer|want|rather))\b.*[?:]$/,
    /\bwhat (?:would you (?:like|prefer|rather)|do you (?:want|prefer)|should (?:i|we) (?:do|start|use|fix|tackle|work|pick|build|try))\b.*[?:]$/,
    /^(?:(?:would you like|do you want|want) me to|should i):$/,
    /\breply with (?:the|a) (?:number|letter)\b/,
    /^(?:please )?(?:pick|choose) (?:one|between|from)\b.*:$/,
    /^(?:(?:there are|here are|you have|i see) )?(?:(?:the|your|two|three|four|\d) )?(?:options?|choices)(?: here| now)?:$/,
  ].map(r => r.source).join('|'),
  'i',
)
// A line that says the list under it waits on the reader.
const LIST_OPEN = /\b(?:still open|waiting on you|your (?:call|decisions?|pick)|(?:needs?|for) you to (?:decide|pick|choose)|to decide|open (?:questions|decisions))\b[^?]*:$/i

const QUOTE = /["“]([^"”]{1,60})["”]/g
// Say "push", reply "keep", "drop" or "redact", tell me "looks good": an order to the reader opens its clause with the verb.
const SAY = /(^|[.;]\s+|,\s+|\bthen\s+|\bor\s+(?:just\s+)?)(?:please\s+)?(?:say|reply(?:\s+with)?|tell me)\s+((?:["“][^"”]{1,60}["”](?:\s*,)?\s*(?:or\s+)?)+)([^;]*)/gi
// After a comma only once a time or a condition opened the sentence: 'when you're ready, say "sync"', not 'In Slack, say "done"'.
const WHEN = /^(?:when|once|after|if|before|otherwise)\b/i
// Pick one: A, B or C. Select between option A, B and C.
const PICK = /^(?:please\s+)?(?:pick|choose|select|decide)\s+(?:one(?:\s+of(?:\s+(?:these|them))?)?\s*:\s*|(?:one of|between)\s+options?\s+)(.+)$/i

const NEXT = /^\W*next\W*:[\s*_]*(.+)$/i
// Nothing for you to report: no step, someone else's step, or a step not to take yet.
const NEXT_IDLE = /^(?:nothing|none|no|wait|we|i['’]m)\b|\b(?:not|never|cannot|until)\b|n['’]t\b/i
// A step that waits on your words: a pick, a pasted result, something to tell Claude. Tested before "I'll": "pick one, and I'll
// write it" waits on you. Pasting the text above, or into a session, is a task; "tell me when" is a report, "tell me if" a check.
const NEXT_NEEDS_YOU = /\b(?:reply with|pick|choose|decide|share|give me|provide|describe|answer (?:the|my|these|those)|approve|reject|let me know|confirm\b.*\band I(?:['’]ll| will)|your call|which|I(?:['’]ll| will) need|you (?:want|prefer)|(?:enter|type) (?:your|the|a|what)|send (?:me|us|your|the (?:output|result))|say (?:whether|what|how)|paste\b(?!.*\b(?:above|below|into)\b)|tell me (?!when|once|(?:if|whether) (?!to\b)))\b/i
const NEXT_CHECK = /\b(?:check(?! (?:out|in)\b)|look(?! up\b|-)|confirm|verify|try|make sure|see (?:if|whether)|tell me (?:if|whether))\b/i

// Stands for text the answer shows and does not say. No answer holds one: control characters are cleared first.
const SHOWN = '\0'

/**
 * The lines in which Claude speaks to the reader. Code blocks, block quotes, tables and over-long lines become SHOWN, as does the
 * paragraph under a line like "The page says:". Inline code becomes one placeholder character, its text pushed to `code`: no
 * pattern reads into it, and it reaches the prompt as it was written.
 *
 * Where a block ends decides who is speaking. So a code block counts only when it plainly opens and closes: both marks at one
 * column, nothing left of it, no second opening inside. Otherwise, or with HTML in the answer, there are no lines at all.
 */
function spoken(answer: string, code: string[]): string[] {
  let fence: { mark: string; column: number } | undefined
  let unsure = false
  let inShown = false
  let spoke = false
  const lines = answer
    .replace(/\r\n?/g, '\n')
    // A click must send what the button shows, so nothing invisible may pass. Private-use characters are the placeholders'.
    .replace(/[\p{Cf}\p{Co}\p{Default_Ignorable_Code_Point}]/gu, '')
    .replace(/[^\P{Cc}\n\t]/gu, ' ')
    .split('\n')
    .map(line => {
      const lead = /^\s*(?:(?:[-*+•]|\d+[.)])\s+)?/.exec(line)![0]
      const [mark, info] = /^(`{3,}(?=[^`]*$)|~{3,})(.*)$/.exec(line.slice(lead.length))?.slice(1) ?? []
      if (mark && lead.includes('\t')) unsure = true
      if (fence || mark) spoke = false
      if (fence) {
        const indent = line.search(/\S/)
        if (indent >= 0 && indent < fence.column) unsure = true
        if (mark?.startsWith(fence.mark)) {
          if (info!.trim() || lead.trim() || indent !== fence.column) unsure = true
          fence = undefined
        }
        return SHOWN
      }
      if (mark) {
        fence = { mark, column: lead.length }
        return SHOWN
      }
      // A block quote or a table takes the lines right under it, up to a blank one. So may whatever an over-long line opens.
      const isLong = line.length > MAX_LINE
      inShown = isLong || /^\s*(?:(?:[-*+•]|\d+[.)])\s+)*[>|]/.test(line) || (inShown && !!line.trim())
      const masked = isLong
        ? line
        : line
            .replace(/(?<![`\\])(`+)(?!`)(.*?[^`])\1(?!`)/g, (_, _mark, text: string) => (code.length < 6400 ? String.fromCharCode(0xe000 + code.push(text) - 1) : ''))
            .replace(/<!--.*?-->/g, '')
      // Any HTML but a bare link, and a table's row of dashes under a header that was read as speech.
      if (/<(?!https?:)[a-z/!?]/i.test(masked) || (spoke && /^[\s|:-]*$/.test(line) && line.includes('-') && /[|:]/.test(line))) unsure = true
      // An unpaired backtick may open code that runs on over the line break.
      if (masked.includes('`')) inShown = true
      spoke = !inShown && !/^(?: {4}| {0,3}\t)/.test(line)
      return spoke ? masked : line.trim() && SHOWN
    })
  if (fence) unsure = true
  if (unsure) return []
  const links = lines.findLastIndex(l => /^\W*links:\W*$/i.test(l))
  let quoting: 'no' | 'next' | 'on' = 'no'
  let blank = true
  return (links > 0 ? lines.slice(0, links) : lines).map(line => {
    const text = line.trim()
    if (quoting === 'on' && (line === SHOWN || (blank && text && !LIST_ITEM.test(line)))) quoting = 'no'
    blank = !text
    if (!text) return ''
    if (quoting === 'next') quoting = line === SHOWN ? 'no' : 'on'
    if (quoting === 'on') return SHOWN
    if (/:\W*$/.test(text) && SPEAKER.test(text)) quoting = 'next'
    return line
  })
}

/** Markdown down to the words a person reads. */
function plain(s: string): string {
  return s
    .replace(/!?\[([^[\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\*\*(\S(?:.*?\S)?)\*\*/g, '$1')
    .replace(/(^|[\s("“])\*([^\s*](?:[^*]*[^\s*])?)\*(?=\W|$)/g, '$1$2')
    .replace(/^_([^_]+)_$/, '$1')
    .replace(/\s+/g, ' ')
    .trim()
}

function sentences(line: string): string[] {
  return line.split(/(?<=[.?!])\s+(?=[A-Z"“])/).map(s => s.trim()).filter(Boolean)
}

const wordCount = (s: string): number => s.trim().split(/\s+/).length

/** "A, B, and C" / "A or B" -> its parts, or [] when it is not a short list. */
function splitOptions(s: string): string[] {
  const parts = s
    .replace(/[.?!:]+$/, '')
    .replace(/,?\s+and I(?:['’]ll| will| can)\b.*$/i, '')
    .split(/\s*,\s+(?:and\s+|or\s+)?|\s+(?:or|and)\s+/i)
    .map(p => p.trim())
    .filter(Boolean)
  return parts.length >= 2 && parts.every(p => wordCount(p) <= 6) ? parts : []
}

/** The lead-in goes ("Question for you: should I …?"), and so does the whole question when the lead-in quotes someone. */
function withoutLeadIn(q: string): string {
  const lead = /^.*?:\s+/.exec(q)?.[0] ?? ''
  return SPEAKER.test(lead) ? '' : q.slice(lead.length)
}

/**
 * The closing "A, or B?" -> [A, B], or [] when it does not split into whole replies.
 * Split at ", or " the options have no word cap: "Do signup/auth next on one form".
 * Commas and a bare "or" join prose too ("the local or remote branch"), so those split only after an opener ("Should I", "What
 * next:"), and a bare "or" only between two words or before a way to hold off: "merge it now or wait for review".
 */
function eitherOr(question: string): string[] {
  const q = withoutLeadIn(question)
  if (!q.endsWith('?') || !/\sor\s/i.test(q.replace(PLAIN_OR, ''))) return []
  const body = q.slice(0, -1).replace(OFFER, '').replace(/^\s*(?:me\s+)?to\s+/i, '').trim()
  let parts = body.split(/,\s+or\s+/i)
  if (parts.length !== 2 || parts.some(p => /,\s/.test(p))) {
    if (body === question.slice(0, -1) || /\b(?:whether|if|that|which|then|before|after|once|and)\b/i.test(body)) return []
    if (/,\s/.test(body)) {
      // With ", or C" at the end the commas divide, and an "or" inside an option stays: "the Docker or Podman setup".
      parts = body.split(/,\s+or\s/i.test(body) ? /,\s+(?:or\s+)?/i : /,\s+|\s+or\s+/i)
    } else {
      parts = body.split(/\s+or\s+/i)
      const words = parts.map(wordCount)
      if (parts.length !== 2 || !(words.every(n => n === 1) || (words[0]! > 1 && /^(?:wait|leave|keep|stop|skip|hold|do nothing)\b/i.test(parts[1]!)))) return []
    }
    // A bare number says nothing without the words before the first one: "lines 10, 20 or 30".
    if (parts.some((p, i) => wordCount(p) > 6 || (i > 0 && /^\d/.test(p)))) return []
  }
  parts = parts.map(p => p.trim().replace(/^(?:would you rather|do you want (?:me )?to|should i|shall i)\s+/i, ''))
  // Not an option: a part with an unmatched bracket, cut from "(Yes, or Not now)"; a part that is its own question ("is a restart
  // enough"). A first part may open "Do" or "Have" as an order: "Do signup next".
  const open = (p: string): boolean => (p.match(/\(/g)?.length ?? 0) !== (p.match(/\)/g)?.length ?? 0)
  const asks = (p: string, i: number): boolean =>
    /^(?:is|are|was|were|does|did|can|could|will|would|should|shall|has|any|how|what|why|when|where|which|who|i|e\.g)\b/i.test(p) || (i > 0 && /^(?:do|have)\b/i.test(p))
  if (parts.some((p, i) => !p || open(p) || asks(p, i))) return []
  return parts.map(p => p[0]!.toUpperCase() + p.slice(1))
}

/** The quotes a sentence tells the reader to say back. */
function quotedReplies(sentence: string): string[] {
  return [...sentence.matchAll(SAY)].flatMap(m => {
    const before = sentence.slice(0, m.index)
    if (SPEAKER.test(before) || (m[1]!.startsWith(',') && !WHEN.test(sentence))) return []
    // Later in the clause: say "all" to update them, or "remove stale" to clean up.
    return [...m[2]!.matchAll(QUOTE), ...m[3]!.matchAll(/\bor\s+["“]([^"”]{1,60})["”]/gi)].map(q => q[1]!)
  })
}

/** What to report back on a Next: step. A button is the user's reply, never Claude's line read back. */
function nextReply(step: string): string[] {
  if (/[?:]$/.test(step) || NEXT_IDLE.test(sentences(step)[0] ?? '')) return []
  // "Or say so and I'll do it" is Claude's offer; "Do X and I'll do Y" starts with your step.
  if (/\bsay so and I(?:['’]ll| will| can)\b/i.test(step)) return ['Go ahead']
  if (NEXT_NEEDS_YOU.test(step)) return []
  if (/(?<!\band )\bI(?:['’]ll| will| can)\b/.test(sentences(step)[0]!)) return ['Go ahead']
  return NEXT_CHECK.test(step) ? ['It worked', 'It didn’t work'] : ['Done']
}

/** One reply per list item: a short item as it stands, a decision by its #ref or subject, any other by its number. */
function itemReplies(items: string[], isDecision: boolean, unmask: (s: string) => string): string[] {
  const texts = items.map(plain)
  const refs = texts.map(t => /(?<![\w.-])[\w.-]*#\d+/.exec(unmask(t))?.[0])
  return texts.map((text, i) => {
    const ref = refs.filter(r => r === refs[i]).length === 1 ? refs[i] : undefined
    const subject = /^((?:[^\s,()]+\s+){0,7}?[^\s,()]+)\s+(?:needs|is (?:still )?(?:waiting|open|up to)|awaits)\b/i.exec(text)?.[1]
    if (subject || (isDecision && ref)) return `Start with ${ref ?? subject}`
    const whole = text.replace(/\.$/, '')
    if (wordCount(whole) <= 6 && !/[?!]$/.test(whole)) return whole
    if (ref) return `Start with ${ref}`
    // The number names the whole item, whatever the button cuts.
    return `Option ${i + 1}: ${text.split(/[,(:;—]|\s[-–]\s|[.?!](?:\s|$)/)[0]!.trim().split(' ').slice(0, 6).join(' ')}…`
  })
}

/** Every choice the answer offers, in reading order, de-duplicated. */
export function findChoices(answer: string): string[] {
  const code: string[] = []
  const unmask = (s: string): string => s.replace(/[\ue000-\uf8ff]/g, c => code[c.charCodeAt(0) - 0xe000] ?? '')
  const lines = spoken(answer, code)
  // Sets of choices that say what they are, and replies that do not (Yes, Done).
  const named: string[][] = []
  const bare: string[][] = []
  const lists: { indent: number; intro: string; items: string[]; at: number; after?: string }[] = []
  let list: (typeof lists)[number] | undefined
  let last = ''
  let closing = ''
  let next: string[] | undefined
  // Offers on lines above the closing one. With two open, "Yes" could answer either.
  let offers = 0
  let blank = false

  lines.forEach((raw, i) => {
    if (!raw.trim() || raw === SHOWN) {
      blank = true
      if (raw === SHOWN && !list) last = ''
      return
    }
    const item = LIST_ITEM.exec(raw)
    if (item) {
      if (!list) lists.push((list = { indent: item[1]!.length, intro: last, items: [], at: named.push([]) - 1 }))
      // A deeper item is a note on the option above it.
      if (item[1]!.length <= list.indent + 1) list.items.push(item[2]!)
      blank = false
      return
    }
    // So is an indented line, or one the list goes on under.
    if (list && (/^ {2}/.test(raw) || (!blank && LIST_ITEM.test(lines.slice(i + 1).find(l => l.trim()) ?? '')))) return
    blank = false
    const heading = /^ {0,3}#{1,6}\s/.test(raw)
    // "The issue says: …" gives the rest of its line to the speaker.
    const own = sentences(plain(raw.replace(/^ {0,3}#{1,6}\s+/, '')))
    const quoted = own.findIndex(s => SPEAKER.test(/^[^:]*:(?=\s+\S)/.exec(s)?.[0] ?? ''))
    const line = (quoted < 0 ? own : own.slice(0, quoted)).join(' ')
    if (list) list.after = line
    list = undefined
    // The whole line, so a list under it knows that a speaker introduced it.
    last = own.join(' ')
    if (heading) return

    const step = NEXT.exec(line)?.[1]
    if (!step || step.endsWith('?')) {
      if (closing.endsWith('?') && OFFER.test(withoutLeadIn(sentences(closing).at(-1)!))) offers++
      closing = step ?? line
    }
    const picks: string[] = []
    const said = sentences(line).flatMap(s => {
      const body = s.replace(/^\W*next\b(?:[^:"“]*:\W*(?=\w)|\W+)/i, '')
      const pick = PICK.exec(body)
      if (pick) picks.push(...splitOptions(pick[1]!))
      return quotedReplies(body)
    })
    named.push(picks, said)
    // An earlier Next: is a step already taken.
    if (step) next = said.length || picks.length ? [] : nextReply(step)
  })

  // Only the question the answer closes on: mid-answer Claude answers it, or it is prose.
  const said = sentences(closing)
  const at = said.findLastIndex(s => s.endsWith('?'))
  const question = said[at] ?? ''
  // An offer may go on about itself: "Should I build it now? It takes ten minutes."
  const isLast = said.slice(at + 1).every(s => OFFER.test(withoutLeadIn(question)) && /^(?:it|that|this|these|they)\b/i.test(s))
  const either = isLast ? eitherOr(question) : []
  const yesNo = either.length || !isLast ? [] : said.map(withoutLeadIn).filter(q => q.endsWith('?') && YES_NO.test(q))
  const isYesNo = !offers && yesNo.length === 1 && !/\sor\s/i.test(yesNo[0]!.replace(PLAIN_OR, ''))
  if (yesNo.length) bare.push(isYesNo ? ['Yes', 'No'] : [])
  if (next?.length) bare.push(next)

  for (const l of lists) {
    const intro = sentences(l.intro).at(-1) ?? ''
    const isAsked = LIST_ASK.test(intro) || (lists.length === 1 && LIST_ASK.test(sentences(l.after ?? '').at(-1) ?? ''))
    // What is still open is a status under an answer that closes on an offer of its own.
    const isOpen = !isAsked && !isYesNo && LIST_OPEN.test(intro)
    if (!SPEAKER.test(l.intro) && ((isAsked && l.items.length > 1) || isOpen)) named[l.at] = itemReplies(l.items, isOpen, unmask)
  }

  named.push(either)

  const out: string[] = []
  for (const set of named) {
    const texts = set.map(s => unmask(s).trim()).filter((t, i, all) => all.findIndex(o => o.toLowerCase() === t.toLowerCase()) === i)
    const fresh = texts.filter(t => !out.some(o => o.toLowerCase() === t.toLowerCase()))
    // The text may come from a file or a page Claude quoted, and a click sends it as the person's prompt. So it opens as plain words, a
    // file name, an amount or a #ref: never with a prefix the prompt reads as a command (/, !, @, &, "# "). One option that cannot
    // be a button takes its set with it: what is left would hide a choice.
    if (texts.every(t => /^(?:[\p{L}\p{N}_.]|\$\d|#\d)/u.test(t) && t.length <= MAX_CHARS) && out.length + fresh.length <= MAX) out.push(...fresh)
  }
  // "Yes" and "Done" do not say what they answer, so they appear only when the answer asks one thing.
  return out.length || bare.length !== 1 ? out : bare[0]!
}

/**
 * Whether an answer that offers no choices still waits on the reader's own words: it closes on a question, its last Next: step needs
 * them ("Next: paste the output"), or its last paragraph asks them to say ("Let me know which region you want").
 */
export function waitsOnYou(answer: string): boolean {
  if (asksBack(answer)) return true
  const steps = answer.split('\n').flatMap(l => sentences(plain(l)).flatMap(s => NEXT.exec(s)?.[1] ?? []))
  const last = answer.trim().split(/\n[ \t]*\n/).at(-1) ?? ''
  return NEXT_NEEDS_YOU.test(steps.at(-1) ?? '') || /\blet me know (?:which|what|if|whether)\b/i.test(plain(last))
}

// The mark a choice the mod added carries in its drawn label. The text a click sends never has it.
const MARK: Record<ChoiceSource, string> = { claude: '', repo: '⎇ ' }

// The band's labels use the same Fraktur letters as the GH and Compact buttons.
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
 * Not awaited: a slow write holds up neither the turn nor the click, and a failed one is reported in the transcript.
 */
async function audit($: EngineInterface, kind: 'turn' | 'click' | 'steps', turnId: string, entry: Record<string, unknown>): Promise<void> {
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

const GIT_MS = 5_000
// gh asks GitHub, so it gets longer. The band waits for neither: the steps appear when the checks finish.
const GH_MS = 15_000

/**
 * Whether any file the turn edited is still uncommitted in the session's own repo, the one its folder is in. git never runs in another
 * folder: a repo's own config can name programs that git status runs (core.fsmonitor, filters), and only the session's folder was
 * trusted. No optional locks, so the check never holds index.lock against Claude's next git add or commit.
 */
async function isDirty($: EngineInterface, edited: readonly string[]): Promise<boolean> {
  const top = await $.process.run(['git', 'rev-parse', '--show-toplevel'], { timeoutMs: GIT_MS })
  const root = top.stdout.trim()
  const paths = top.exitCode === 0 && root ? inRepo(root, edited) : []
  if (!paths.length) return false
  const status = await $.process.run(
    ['git', '--no-optional-locks', '-c', 'core.fsmonitor=false', 'status', '--porcelain', '--ignore-submodules=all', '--', ...paths.map(p => `:(top,literal)${p}`)],
    { timeoutMs: GIT_MS },
  )
  return status.exitCode === 0 && status.stdout.trim() !== ''
}

/** Whether the branch the session's folder is on has no pull request. Never for the default branch, and never when gh is unsure. */
async function lacksPr($: EngineInterface): Promise<boolean> {
  const head = await $.process.run(['git', 'rev-parse', '--abbrev-ref', 'HEAD'], { timeoutMs: GIT_MS })
  const branch = head.stdout.trim()
  if (head.exitCode !== 0 || !branch || branch === 'HEAD') return false
  const origin = await $.process.run(['git', 'symbolic-ref', '--short', 'refs/remotes/origin/HEAD'], { timeoutMs: GIT_MS })
  const isDefault = origin.exitCode === 0 ? origin.stdout.trim() === `origin/${branch}` : /^(?:main|master|trunk|develop)$/.test(branch)
  if (isDefault) return false
  const pr = await $.process.run(['gh', 'pr', 'view', '--json', 'state'], { timeoutMs: GH_MS })
  return pr.exitCode !== 0 && /\bno (?:open )?pull requests? found\b/i.test(pr.stderr)
}

/**
 * Fills an empty band with steps from the repo's state. Not awaited, so a slow git or gh holds up nothing; the steps appear only
 * while the band still belongs to that turn and is still empty, so they never land on a prompt you have sent since.
 */
async function suggestFromRepo($: EngineInterface, turnId: string, done: RepoWork, log: boolean): Promise<void> {
  try {
    const failed = done.tests === 'failed'
    const repo = {
      isDirty: !failed && done.tests !== 'unknown' && done.edited.length > 0 && (await isDirty($, done.edited)),
      lacksPr: !failed && done.pushed && (await lacksPr($)),
    }
    const steps = repoSteps(done, repo)
    if (!steps.length || (await read($, shownFor)) !== turnId) return
    let isShown = false
    await update($, choices, list => {
      if (list.length) return list
      isShown = true
      return steps
    })
    if (!isShown) return
    await update($, source, () => 'repo')
    if (log) void audit($, 'steps', turnId, { steps })
  } catch (err) {
    $.ui.log(`next-action-hero: repo steps not read: ${err instanceof Error ? err.message : String(err)}`)
  }
}

async function choose($: EngineInterface, text: string, log: boolean): Promise<void> {
  const turnId = await read($, shownFor)
  const from = await read($, source)
  // The press that empties the list is the one that sends; a second press before the redraw finds nothing to claim.
  let shown: Choices = []
  await update($, choices, list => {
    shown = list
    return list.includes(text) ? [] : list
  })
  if (!shown.includes(text)) return
  if (log) void audit($, 'click', turnId, { picked: text, choices: shown, source: from })
  await $.prompt.submit({ text, asUser: true })
}

export const register: Register = (on, options) => {
  const log = options.log === true
  const readsRepo = options.repoSteps !== false

  // What each call of the turn did: the files it edited, its test runs and pushes. A refused call did nothing.
  on('tool.call', async ($, e, next) => {
    const result = await next(e)
    if (readsRepo && result.deny === undefined) {
      const call = e as unknown as { tool: string; agentId?: string; file_path?: unknown; notebook_path?: unknown; command?: unknown }
      const path = typeof call.file_path === 'string' ? call.file_path : typeof call.notebook_path === 'string' ? call.notebook_path : undefined
      // A subagent's edits are the turn's too; its test runs and pushes are steps in its own work, not where the turn ended.
      const command = call.agentId === undefined && typeof call.command === 'string' ? call.command : undefined
      // The tool has run: a failure here must cost only the steps, never the call's result.
      try {
        await update($, work, w => noteCall(w, { tool: call.tool, path, command, failed: result.isError === true }))
      } catch (err) {
        $.ui.log(`next-action-hero: tool call not noted: ${err instanceof Error ? err.message : String(err)}`)
      }
    }
    return result
  })

  // Desktop's next-step box (the app's wrap_up tool) draws its own buttons when it has actions; the band yields to it.
  on('tool.call', { tool: 'mcp__ccd_turn__wrap_up' }, async ($, e, next) => {
    const result = await next(e)
    if (e.agentId === undefined && e.actions?.length && result.deny === undefined && !result.isError) await update($, boxed, () => true)
    return result
  })

  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined) {
      const isBoxed = await read($, boxed)
      const list = e.reason === 'answer' && !isBoxed ? findChoices(e.answer) : []
      const done = await read($, work)
      await update($, boxed, () => false)
      await update($, work, () => IDLE)
      await update($, source, () => 'claude')
      await update($, choices, () => list)
      await update($, shownFor, () => e.turnId)
      if (log && e.reason === 'answer') void audit($, 'turn', e.turnId, { answer: e.answer, choices: list })
      // Only where the answer offers nothing and asks nothing, and Desktop's next-step box is not up.
      if (readsRepo && e.reason === 'answer' && !isBoxed && !list.length && hasWork(done) && !waitsOnYou(e.answer)) {
        void suggestFromRepo($, e.turnId, done, log)
      }
    }
    return next(e)
  })

  on('prompt.submit', async ($, e, next) => {
    await update($, choices, () => [])
    // A new turn: steps still being read for the last one have nowhere to go.
    await update($, shownFor, () => '')
    await update($, work, () => IDLE)
    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const below = await next(e)
    const list = await read($, choices)
    if (!list.length || e.props.hasSurvey || e.props.isWorking) return below
    const from = await read($, source)
    const { Box, Button, Text } = $.ui.resolve(e)
    return (
      <Box flexDirection="column">
        <Box flexWrap="wrap" gap={1}>
          {list.map((c, i) => (
            // Only the label is Fraktur and marked; the click sends the plain choice.
            <Button key={`choice-${i}`} label={`${MARK[from]}${fraktur(c)}`} onPress={() => void choose($, c, log)} />
          ))}
          {from === 'repo' && <Text dimColor>from the repo</Text>}
          {/* The terminal draws buttons as [ label ] with no sign they take focus. */}
          {e.surface === 'terminal' && <Text dimColor>ctrl+x tab to pick</Text>}
        </Box>
        {below}
      </Box>
    )
  })
}
