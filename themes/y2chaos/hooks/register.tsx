import type { Register, ThemeSetArgs } from 'claude-code'

import { makeColors } from './make-colors.js'

const SCENE = 'y2chaos-header'

// Y2Chaos keeps its early-web margin art but sits on a warm charcoal night that is easy on the eyes: cream text instead
// of white, and color kept for meaning (green good, pink bad, amber open, purple a third thing). Depth comes from
// slightly lighter fills, not borders or glow.
const { theme } = makeColors({
  label: 'Y2Chaos',
  roles: { accent: '#F3EFE4', danger: '#F16082', success: '#34D399', warning: '#FFA62B', pro: '#9685E0' },
  light: {
    roles: { accent: '#161513', danger: '#C2335A', success: '#0D7A55', warning: '#A85F00', pro: '#6A55C4' },
    gray: {
      anchors: {
        'surface-0': '#EDE8DA',
        'surface-1': '#F3EFE4',
        'surface-2': '#FAF7EE',
        'surface-3': '#FAF7EE',
        'text-primary': '#161513',
        'text-secondary': '#46423A',
        'text-muted': '#6E695F',
      },
    },
  },
  dark: {
    gray: {
      anchors: {
        'surface-0': '#161513',
        'surface-1': '#201E1B',
        'surface-2': '#2B2925',
        'surface-3': '#2B2925',
        'text-primary': '#F3EFE4',
        'text-secondary': '#B8B3A7',
        'text-muted': '#A39E92',
      },
    },
  },
})

// Soft and quiet: a regular-weight sans for body text, bold titles, rounded corners and no borders.
// Every color here is a design-system name, so one rule follows the person's light or dark mode.
const PLAIN: ThemeSetArgs = {
  colors: theme,
  // The panels are see-through so the margin art shows behind them. There is no blur, which would smear them.
  backdrop: { scene: SCENE, glass: { blur: 0, opacity: 0.6 } },
}

// Claude Code before v2.1.330 refuses a theme that holds a style, so it is added apart from PLAIN.
const STYLE = {
  Text: { fontFamily: ['sans'], fontWeight: 'regular', fontSize: 14, lineHeight: 22, letterSpacing: 0.1 },
  Heading: { fontFamily: ['sans'], fontWeight: 'bold', color: 'text-primary', letterSpacing: 0.2 },
  UserMessage: {
    backgroundColor: 'surface-2',
    borderWidth: 0,
    radius: 14,
    padding: 12,
  },
  // Tool calls sit in a slightly lighter box with muted text, so they stay out of the way of the reply
  ToolUse: {
    color: 'text-secondary',
    fontFamily: ['sans'],
    backgroundColor: 'surface-1',
    borderWidth: 0,
    radius: 10,
  },
}

// Always the night palette: the cream day was too hard to read against the margin art. Only builds that take a
// style know this attribute, so it rides with the style and an older build still gets the look in whatever mode it is in.
const FULL = { ...PLAIN, style: STYLE, overrideColorScheme: 'dark' as const }

// A flying saucer with a dome and blinking lights: the truth is out there, and it has a tractor beam.
function saucer(cx: number, cy: number, s: number): string {
  const lights = ['#F16082', '#F4E23D', '#34D399', '#B8B3A7']
  let dots = ''

  for (let i = 0; i < lights.length; i++) {
    dots += `<circle cx="${(cx - 30 * s + i * 20 * s).toFixed(1)}" cy="${(cy + 6 * s).toFixed(1)}" r="${(3 * s).toFixed(1)}" fill="${lights[i]}"/>`
  }

  return (
    `<polygon fill="#F3EFE4" fill-opacity="0.1" points="${cx - 10 * s},${cy + 12 * s} ${cx + 10 * s},${cy + 12 * s} ${cx + 40 * s},${cy + 90 * s} ${cx - 40 * s},${cy + 90 * s}"/>` +
    `<ellipse cx="${cx}" cy="${cy}" rx="${48 * s}" ry="${12 * s}" fill="#9685E0"/>` +
    `<path d="M${cx - 22 * s} ${cy - 2 * s} Q${cx} ${cy - 30 * s} ${cx + 22 * s} ${cy - 2 * s}" fill="#B8B3A7"/>` +
    dots
  )
}

// A green alien head, the one on every 1998 bumper sticker and screensaver: an upside-down teardrop with black
// almond eyes. It tilts a little, like clip art pasted in by hand.
function alien(cx: number, cy: number, s: number, tilt: number): string {
  const p = (x: number, y: number) => `${(cx + x * s).toFixed(1)},${(cy + y * s).toFixed(1)}`
  const eye = (side: 1 | -1) =>
    `<ellipse cx="${(cx + side * 17 * s).toFixed(1)}" cy="${(cy + 2 * s).toFixed(1)}" rx="${(15 * s).toFixed(1)}" ry="${(8 * s).toFixed(1)}" fill="#161513" transform="rotate(${side * 32} ${(cx + side * 17 * s).toFixed(1)} ${(cy + 2 * s).toFixed(1)})"/>` +
    `<circle cx="${(cx + side * 13 * s).toFixed(1)}" cy="${(cy - 1 * s).toFixed(1)}" r="${(2.5 * s).toFixed(1)}" fill="#F3EFE4"/>`

  return (
    `<g transform="rotate(${tilt} ${cx} ${cy})">` +
    `<path d="M${p(0, -52)} C${p(50, -52)} ${p(52, 4)} ${p(22, 36)} Q${p(0, 58)} ${p(-22, 36)} C${p(-52, 4)} ${p(-50, -52)} ${p(0, -52)} Z" fill="#34D399"/>` +
    `<ellipse cx="${(cx - 16 * s).toFixed(1)}" cy="${(cy - 32 * s).toFixed(1)}" rx="${(10 * s).toFixed(1)}" ry="${(5 * s).toFixed(1)}" fill="#F3EFE4" fill-opacity="0.3"/>` +
    eye(-1) +
    eye(1) +
    `<path d="M${p(-5, 32)} Q${p(0, 35)} ${p(5, 32)}" fill="none" stroke="#161513" stroke-width="${(2 * s).toFixed(1)}"/>` +
    `</g>`
  )
}

// The early-internet icons that sit under the two alien heads. Each is a simple vector tribute drawn around its own
// origin (about 60 wide) and moved into place by one group, with a small caption under it.
function icon(cx: number, cy: number, s: number, caption: string, art: string): string {
  return (
    `<g transform="translate(${cx} ${cy}) scale(${s})">${art}</g>` +
    `<text class="tiny" x="${cx}" y="${(cy + 50 * s).toFixed(1)}" text-anchor="middle">${caption}</text>`
  )
}

// Napster: the cat in headphones.
function napster(cx: number, cy: number, s: number): string {
  return icon(
    cx,
    cy,
    s,
    'napster',
    `<polygon points="-27,-6 -23,-38 -5,-20" fill="#F3EFE4"/><polygon points="27,-6 23,-38 5,-20" fill="#F3EFE4"/>` +
      `<ellipse cx="0" cy="6" rx="28" ry="25" fill="#F3EFE4"/>` +
      `<path d="M-33 2 A33 36 0 0 1 33 2" fill="none" stroke="#9685E0" stroke-width="6" stroke-linecap="round"/>` +
      `<rect x="-41" y="-4" width="13" height="22" rx="5" fill="#9685E0"/><rect x="28" y="-4" width="13" height="22" rx="5" fill="#9685E0"/>` +
      `<ellipse cx="-11" cy="2" rx="4.5" ry="6" fill="#161513"/><ellipse cx="11" cy="2" rx="4.5" ry="6" fill="#161513"/>` +
      `<polygon points="-4,14 4,14 0,19" fill="#F16082"/>` +
      `<path d="M-8 22 Q0 28 8 22" fill="none" stroke="#161513" stroke-width="2" stroke-linecap="round"/>`,
  )
}

// LimeWire: a slice of lime.
function limewire(cx: number, cy: number, s: number): string {
  let spokes = ''

  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4
    spokes += `<line x1="0" y1="0" x2="${(22 * Math.cos(a)).toFixed(1)}" y2="${(22 * Math.sin(a)).toFixed(1)}" stroke="#F3EFE4" stroke-width="2.5"/>`
  }

  return icon(
    cx,
    cy,
    s,
    'limewire',
    `<circle r="32" fill="#34D399"/><circle r="27" fill="#F3EFE4"/><circle r="23" fill="#8FE04A"/>${spokes}<circle r="4" fill="#F3EFE4"/>`,
  )
}

// The old Windows logo: the four-colored waving flag.
function windows(cx: number, cy: number, s: number): string {
  return icon(
    cx,
    cy,
    s,
    'windows 95',
    `<path d="M-30 -22 Q-16 -30 -2 -24 L-2 -2 Q-16 -8 -30 0 Z" fill="#F25022"/>` +
      `<path d="M2 -24 Q16 -18 30 -26 L30 -4 Q16 4 2 -2 Z" fill="#7FBA00"/>` +
      `<path d="M-30 4 Q-16 -2 -2 2 L-2 24 Q-16 18 -30 26 Z" fill="#00A4EF"/>` +
      `<path d="M2 2 Q16 8 30 0 L30 22 Q16 30 2 24 Z" fill="#FFB900"/>`,
  )
}

// AOL: the yellow running man on blue.
function aol(cx: number, cy: number, s: number): string {
  const limb = 'fill="none" stroke="#F4E23D" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"'

  return icon(
    cx,
    cy,
    s,
    'aol',
    `<rect x="-34" y="-34" width="68" height="68" rx="10" fill="#1F5FBF"/><circle cx="6" cy="-21" r="7" fill="#F4E23D"/>` +
      `<path d="M4 -11 L-2 6" ${limb}/><path d="M3 -8 L-16 -2" ${limb}/><path d="M3 -8 L18 4" ${limb}/>` +
      `<path d="M-2 6 L-17 22" ${limb}/><path d="M-2 6 L10 16 L6 27" ${limb}/>`,
  )
}

// Text in a margin column, centered on it. Lines stack downwards from y.
function words(cx: number, y: number, cls: string, lines: string[], step = 20): string {
  return lines.map((line, i) => `<text class="${cls}" x="${cx}" y="${y + i * step}" text-anchor="middle">${line}</text>`).join('')
}

// The hit counter every homepage had: green digits in black odometer boxes.
function counter(cx: number, y: number, digits: string): string {
  const w = 18
  const left = cx - (digits.length * w) / 2
  let out = words(cx, y, 'tiny', ['YOU ARE VISITOR #'])

  for (let i = 0; i < digits.length; i++) {
    const x = left + i * w
    out += `<rect x="${x}" y="${y + 6}" width="${w - 2}" height="22" fill="#2B2925"/><text class="digit" x="${x + 8}" y="${y + 23}" text-anchor="middle">${digits[i]}</text>`
  }

  return out
}

// The X-Files logo, in the grayscale of the title card: a dark X standing in a pool of white light with the spaced
// "THE (X) FILES" wordmark across its middle. Plain polygons and text, so it needs no image file.
function xfiles(cx: number, y: number, s: number): string {
  const x0 = cx - 50 * s
  const p = (px: number, py: number) => `${(x0 + px * s).toFixed(1)},${(y + py * s).toFixed(1)}`
  const x: [number, number][] = [[8, 2], [30, 2], [50, 36], [70, 2], [92, 2], [62, 50], [92, 98], [70, 98], [50, 64], [30, 98], [8, 98], [38, 50]]
  const mid = (y + 50 * s).toFixed(1)

  return (
    `<ellipse cx="${cx}" cy="${mid}" rx="${(62 * s).toFixed(1)}" ry="${(58 * s).toFixed(1)}" fill="url(#xfBeam)"/>` +
    `<polygon points="${x.map(([px, py]) => p(px, py)).join(' ')}" fill="#161513" stroke="#3B3833" stroke-width="${(1.5 * s).toFixed(1)}" stroke-linejoin="round"/>` +
    `<text class="xfword" x="${(cx - 11 * s).toFixed(1)}" y="${(y + 54 * s).toFixed(1)}" text-anchor="end">T H E</text>` +
    `<text class="xfword" x="${(cx + 11 * s).toFixed(1)}" y="${(y + 54 * s).toFixed(1)}" text-anchor="start">F I L E S</text>` +
    `<circle cx="${cx}" cy="${mid}" r="${(7 * s).toFixed(1)}" fill="#161513" stroke="#F3EFE4" stroke-width="${(1.2 * s).toFixed(1)}"/>` +
    `<text class="xfword" x="${cx}" y="${(y + 53.5 * s).toFixed(1)}" text-anchor="middle">X</text>`
  )
}

// A yin-yang in alien green and charcoal, the one on every skate deck and choker in 1998.
function yinYang(cx: number, cy: number, r: number): string {
  const h = r / 2

  return (
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#2B2925"/>` +
    `<path d="M${cx} ${cy - r} A${r} ${r} 0 0 1 ${cx} ${cy + r} A${h} ${h} 0 0 1 ${cx} ${cy} A${h} ${h} 0 0 0 ${cx} ${cy - r} Z" fill="#34D399"/>` +
    `<circle cx="${cx}" cy="${cy - h}" r="${r / 7}" fill="#34D399"/>` +
    `<circle cx="${cx}" cy="${cy + h}" r="${r / 7}" fill="#2B2925"/>`
  )
}

// Matrix rain, drawn still (Desktop draws a backdrop Svg as a picture, so nothing here moves): columns of half-width
// katakana and digits down the whole height of a margin, each with a bright head and a trail that fades upward, the
// trails and heads at different heights so it reads as frozen mid-fall. A fixed seed keeps it the same on each load.
function rain(x0: number, columns: number, step = 16): string {
  const glyphs = 'ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ0123456789'
  const rows = 57
  const trail = 22
  let seed = 7 + x0
  const next = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
  let out = ''

  for (let c = 0; c < columns; c++) {
    const x = x0 + c * step
    // Two streaks a column, so the margin is filled from top to bottom
    const heads = [Math.floor(next() * rows), 0]
    heads[1] = (heads[0] + Math.floor(rows / 2)) % rows
    let chars = ''

    for (let i = 0; i < rows; i++) {
      const glyph = glyphs[Math.floor(next() * glyphs.length)]
      const behind = Math.min(...heads.map(h => (h - i + rows) % rows))
      const level = behind === 0 ? 'gh' : behind < trail ? `g${Math.min(5, Math.floor((behind / trail) * 5) + 1)}` : 'g0'

      chars += `<tspan x="${x}" dy="16" class="${level}">${glyph}</tspan>`
    }
    out += `<text class="glyph" x="${x}" y="0" text-anchor="middle">${chars}</text>`
  }

  return out
}

// The ground is always a warm charcoal night, flat and dark enough that the text over it stays readable.
// There is no header: everything lives in the left and right margins, so it only shows in a window wide enough to
// have margins, and the chat in the middle stays clear. Anchored to the top left and sliced, like the panes expect.
const BACKDROP = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" preserveAspectRatio="xMinYMin slice">
<style>
.ground { fill: #161513; }
.art { opacity: 0.75; }
@media (max-width: 1100px) { .art { display: none; } }
.glyph { font: 600 14px "MS Gothic", "Yu Gothic", "Geist Mono", monospace; fill: #34D399; }
.gh { fill: #F3EFE4; fill-opacity: 0.9; }
.g0 { fill-opacity: 0.07; }
.g1 { fill-opacity: 0.55; }
.g2 { fill-opacity: 0.42; }
.g3 { fill-opacity: 0.3; }
.g4 { fill-opacity: 0.2; }
.g5 { fill-opacity: 0.12; }
.quote { font: 700 15px "Geist Mono", "Bahnschrift", "Lucida Console", monospace; fill: #F3EFE4; letter-spacing: 1.5px; }
.blink { font: 600 12px "Geist Mono", "Bahnschrift", "Lucida Console", monospace; fill: #B8B3A7; letter-spacing: 1px; }
.tiny { font: 600 11px "Geist Mono", "Courier New", monospace; fill: #9D988C; }
.xfword { font: 700 8px "Geist Mono", "Bahnschrift", "Lucida Console", monospace; fill: #F3EFE4; stroke: #161513; stroke-width: 2; paint-order: stroke; }
.digit { font: 700 16px "Geist Mono", "Courier New", monospace; fill: #F3EFE4; }
.ring { font: 600 11px "Geist Mono", "Courier New", monospace; fill: #9685E0; }
</style>
<defs>
<radialGradient id="xfBeam"><stop offset="0" stop-color="#F3EFE4"/><stop offset="0.55" stop-color="#B8B3A7" stop-opacity="0.85"/><stop offset="1" stop-color="#B8B3A7" stop-opacity="0"/></radialGradient>
</defs>
<rect class="ground" width="1600" height="900"/>
<g class="art">
${rain(8, 12)}
${rain(1400, 13)}
${words(100, 40, 'blink', ['~*~ WeLcOmE 2 My PaGe ~*~'])}
${alien(100, 120, 1, -8)}
${words(100, 210, 'quote', ['THE TRUTH', 'IS OUT THERE'])}
${saucer(100, 280, 0.7)}
${napster(100, 410, 0.9)}
${words(100, 480, 'quote', ['I WANT TO', 'BELIEVE'])}
${counter(100, 540, '000042')}
${windows(100, 650, 0.8)}
${yinYang(100, 740, 36)}
${words(100, 810, 'blink', ['sign my guestbook!!!1!'])}
${words(100, 840, 'tiny', ['(c) 1998 ~*~ no flames plz'])}
${words(1500, 40, 'blink', ['!!! Y2K IS COMING !!!'])}
${alien(1500, 120, 1, 9)}
${words(1500, 210, 'quote', ['TRUST', 'NO ONE'])}
${xfiles(1500, 252, 1.1)}
${aol(1500, 410, 0.9)}
${words(1500, 480, 'quote', ['DENY', 'EVERYTHING'])}
${words(1500, 540, 'ring', ['&lt;&lt; prev | X-PHILE WEBRING | next &gt;&gt;'], 18)}
${words(1500, 570, 'tiny', ['you&apos;ve got mail!', 'now playing: spooky_theme.mid'], 16)}
${saucer(1500, 630, 0.6)}
${limewire(1500, 740, 0.8)}
${words(1500, 810, 'tiny', ['best viewed in Netscape 4.0', '@ 800x600 w/ 16-bit color'], 16)}
${words(1500, 850, 'blink', ['* SpAcE CaDeT 4 LyFe *'])}
</g>
</svg>`

export const register: Register = on => {
  // A reload or --resume drops the theme, so it is set at every session start, colors and backdrop in one call.
  on('session.start', async ($, e, next) => {
    let reason: string | undefined

    try {
      const set = await $.theme.set(FULL)

      if (!set.isDrawn) {
        reason = set.reason
      }
    } catch {
      // A build that does not take a style refuses the whole set, so set the look again without it.
      const set = await $.theme.set(PLAIN)

      if (!set.isDrawn) {
        reason = set.reason
      }
    }

    if (reason !== undefined) {
      $.ui.status(reason)
    }

    return next(e)
  })

  // This hook runs for every mod's backdrop, so leave another mod's scene alone.
  on('ui.render', { component: 'Backdrop' }, ($, e, next) => {
    if ((e.surface !== 'desktop' && e.surface !== 'mobile') || e.props.plugin !== $.plugin.name || e.props.scene !== SCENE) {
      return next(e)
    }

    const { Svg } = $.ui.resolve(e)

    return <Svg source={BACKDROP} alt="Y2Chaos margins: green alien heads, X-Files taglines, a hit counter and a yin-yang" />
  })
}
