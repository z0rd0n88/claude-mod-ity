import type { Register, ThemeSetArgs, ThemeStyle } from 'claude-code'

import { makeColors } from './make-colors.js'

const SCENE = 'erowid-header'

// Erowid has two faces. Its index pages are black with periwinkle links and gold section titles (dark here);
// its vault pages are gray-green with navy links and lavender boxes (light here). Both share the maroon header.
const { theme } = makeColors({
  label: 'Erowid',
  // success is the sage green of the site's link lists (#88a171 on the Mind & Spirit pages)
  roles: { accent: '#8888dd', danger: '#cc3333', success: '#88a171', warning: '#ddaa00', pro: '#a063bc' },
  light: {
    roles: { accent: '#1a0a80' },
    gray: {
      anchors: {
        'surface-0': '#e5e5e1',
        'surface-1': '#ecedf1',
        'surface-2': '#f4f4f4',
        'surface-3': '#f4f4f4',
        'text-primary': '#000000',
        'text-secondary': '#413333',
        'text-muted': '#555555',
      },
    },
  },
  dark: {
    gray: {
      anchors: {
        'surface-0': '#000000',
        'surface-1': '#111922',
        'surface-2': '#321929',
        'surface-3': '#321929',
        'text-primary': '#ccccdd',
        'text-secondary': '#a8a8c8',
        'text-muted': '#7f8fa1',
      },
    },
  },
})

// The site's chrome is square, small and bold: Georgia titles over Arial or Verdana body text, 2px bevelled borders.
// Every color here is a design-system name, so one rule follows the person's light or dark mode.
const PLAIN: ThemeSetArgs = {
  colors: theme,
  // The app's panels are see-through enough for the header and the margin art to show behind them. A solid panel hid the
  // banner, and a blur smeared it, so there is none. The veil keeps text readable in both modes.
  backdrop: { scene: SCENE, glass: { blur: 0, opacity: 0.6 } },
}

// Claude Code before v2.1.330 refuses a theme that holds a style, so it is added apart from PLAIN.
const STYLE: ThemeStyle = {
  Text: { fontFamily: ['sans'], fontWeight: 'semibold', fontSize: 14, lineHeight: 22, letterSpacing: 0.15 },
  Heading: { fontFamily: ['serif'], fontWeight: 'regular', color: 'text-warning', letterSpacing: 0.2 },
  UserMessage: {
    backgroundColor: 'surface-1',
    borderColor: 'border-accent',
    borderWidth: 2,
    radius: 0,
    padding: 10,
  },
  // Tool calls read like the site's link lists, in the same green
  ToolUse: {
    color: 'text-success',
    fontFamily: ['sans'],
    backgroundColor: 'surface-1',
    borderColor: 'border',
    borderWidth: 1,
    radius: 0,
  },
}

const FULL = { ...PLAIN, style: STYLE }

// The sun at the left of the site header: an orange ring with jagged yellow and red rays, cut off by the window edge.
function sunburst(cx: number, cy: number): string {
  const rays = 16
  let path = ''

  for (let i = 0; i < rays; i++) {
    const mid = (i / rays) * 2 * Math.PI
    const half = Math.PI / rays
    const tip = i % 2 === 0 ? 38 : 31
    const point = (angle: number, radius: number) =>
      `${(cx + Math.cos(angle) * radius).toFixed(1)},${(cy + Math.sin(angle) * radius).toFixed(1)}`

    path += `<polygon fill="${i % 2 === 0 ? '#f2a81d' : '#d9501a'}" points="${point(mid - half, 21)} ${point(mid, tip)} ${point(mid + half, 21)}"/>`
  }

  return `${path}<circle cx="${cx}" cy="${cy}" r="18" fill="#000000" stroke="#e8761e" stroke-width="5"/>`
}

// A stained-glass mandala, drawn as shapes because a backdrop can't hold a picture: rings of dots and petals round a gold eye.
function mandala(cx: number, cy: number, r: number): string {
  const rim = ['#49b5b0', '#f2f2f2', '#8b6fd0', '#e6892b']
  const pt = (angle: number, distance: number): [string, string] => [
    (cx + Math.cos(angle) * distance).toFixed(1),
    (cy + Math.sin(angle) * distance).toFixed(1),
  ]
  const petal = (angle: number, distance: number, rx: number, ry: number, fill: string) => {
    const [x, y] = pt(angle, distance)
    const turn = ((angle * 180) / Math.PI - 90).toFixed(1)

    return `<ellipse rx="${rx.toFixed(1)}" ry="${ry.toFixed(1)}" fill="${fill}" stroke="#f2f2f2" stroke-opacity="0.6" stroke-width="0.6" transform="translate(${x} ${y}) rotate(${turn})"/>`
  }

  let shapes = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#0a0e14" stroke="#7a8aa0" stroke-opacity="0.6"/>`

  for (let i = 0; i < 24; i++) {
    const [x, y] = pt((i / 24) * 2 * Math.PI, r * 0.88)

    shapes += `<circle cx="${x}" cy="${y}" r="${(r * 0.05).toFixed(1)}" fill="${rim[i % rim.length]}"/>`
  }
  for (let i = 0; i < 12; i++) {
    shapes += petal((i / 12) * 2 * Math.PI, r * 0.62, r * 0.13, r * 0.27, i % 2 === 0 ? '#49b5b0' : '#5b6fd6')
  }
  for (let i = 0; i < 8; i++) {
    shapes += petal((i / 8) * 2 * Math.PI, r * 0.34, r * 0.08, r * 0.17, '#d9501a')
  }

  return `${shapes}<circle cx="${cx}" cy="${cy}" r="${(r * 0.1).toFixed(1)}" fill="#f2c14e" stroke="#ffffff" stroke-width="0.8"/>`
}

// Desktop's toolbar covers the top of the window, so the whole header sits this many units lower, on bare ground.
// Added to each y by hand: a <g transform> left the header where it was on Desktop.
const HEADER_DROP = 64
const D = HEADER_DROP

const TABS = [
  { x: 104, w: 112, label: 'Plants &amp; Drugs' },
  { x: 222, w: 100, label: 'Mind &amp; Spirit' },
  { x: 328, w: 110, label: 'Freedom &amp; Law' },
  { x: 444, w: 98, label: 'Culture &amp; Art' },
  { x: 548, w: 76, label: 'Library' },
]

// A kaleidoscope drawn as shapes: a ring of white petals each holding a colored square, a pale inner ring and a dark eye.
function kaleidoscope(cx: number, cy: number, r: number): string {
  const squares = ['#4f9aa0', '#8a9a3c', '#a03a5a', '#5b4fa0', '#8b5a2b', '#4f8a4a']
  const at = (angle: number, distance: number): [string, string] => [
    (cx + Math.cos(angle) * distance).toFixed(1),
    (cy + Math.sin(angle) * distance).toFixed(1),
  ]
  const turn = (angle: number) => ((angle * 180) / Math.PI - 90).toFixed(1)
  let shapes = `<circle cx="${cx}" cy="${cy}" r="${(r * 0.98).toFixed(1)}" fill="#0b0b0e"/>`

  for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * 2 * Math.PI
    const [sx, sy] = at(angle + Math.PI / 12, r * 0.93)
    const [px, py] = at(angle, r * 0.76)
    const [qx, qy] = at(angle, r * 0.72)

    shapes += `<circle cx="${sx}" cy="${sy}" r="${(r * 0.06).toFixed(1)}" fill="#5a5a62"/>`
    shapes += `<ellipse rx="${(r * 0.17).toFixed(1)}" ry="${(r * 0.2).toFixed(1)}" fill="#e6e6e6" stroke="#8a8a92" stroke-width="0.6" transform="translate(${px} ${py}) rotate(${turn(angle)})"/>`
    shapes += `<rect x="${(-r * 0.07).toFixed(1)}" y="${(-r * 0.07).toFixed(1)}" width="${(r * 0.14).toFixed(1)}" height="${(r * 0.14).toFixed(1)}" fill="${squares[i % squares.length]}" transform="translate(${qx} ${qy}) rotate(${(i * 30 + 45) % 90})"/>`
  }
  for (let i = 0; i < 12; i++) {
    const [x, y] = at((i / 12) * 2 * Math.PI, r * 0.45)

    shapes += `<ellipse rx="${(r * 0.09).toFixed(1)}" ry="${(r * 0.17).toFixed(1)}" fill="#cfeef3" fill-opacity="0.8" transform="translate(${x} ${y}) rotate(${turn((i / 12) * 2 * Math.PI)})"/>`
  }
  shapes += `<circle cx="${cx}" cy="${cy}" r="${(r * 0.26).toFixed(1)}" fill="#0b0b0e" stroke="#e6e6e6" stroke-width="1.2"/>`
  shapes += `<circle cx="${cx}" cy="${cy}" r="${(r * 0.1).toFixed(1)}" fill="#e6e6e6"/><circle cx="${cx}" cy="${cy}" r="${(r * 0.04).toFixed(1)}" fill="#c0392b"/>`

  return shapes
}

// A black plate with a kaleidoscope over a quote and who said it, in the margin beside the chat.
function quoteCard(plateX: number, anchor: 'start' | 'end', lines: string[], author: string): string {
  const top = 222
  const plateW = 136
  const textX = anchor === 'start' ? plateX + 6 : plateX + plateW - 6
  const textTop = top + 150
  const body = lines
    .map((line, i) => `<text class="quote" x="${textX}" y="${textTop + i * 12}" text-anchor="${anchor}">${line}</text>`)
    .join('\n')
  const by = `<text class="quote-by" x="${textX}" y="${textTop + lines.length * 12 + 10}" text-anchor="${anchor}">${author}</text>`
  const height = textTop + lines.length * 12 + 22 - top

  return `<rect x="${plateX}" y="${top}" width="${plateW}" height="${height}" rx="4" fill="#000000"/>\n${kaleidoscope(plateX + plateW / 2, top + 70, 60)}\n${body}\n${by}`
}

// The black band is tall enough for the "Psychoactive Plants and Drugs" table, so the tab row sits below it.
const BAND = 99
const TAB_TOP = 13 + BAND

const SUBSTANCES = [
  ['ALCOHOL', 'AYAHUASCA', 'CACTI', 'CAFFEINE', 'CANNABIS', 'COCAINE'],
  ['D M T', 'D X M', 'G H B', 'KETAMINE', 'KRATOM', 'L S D'],
  ['MDMA (MOLLY)', 'MDPV', 'MESCALINE', 'METH', 'MUSHROOMS', 'OPIATES'],
  ['PEYOTE', 'SALVIA D.', 'ZOLPIDEM', '25I-NBOMe', '2C-B', 'MORE ...'],
]

// The site's substance table: a serif title over a grid of lavender names, centered on cx with its grid top at y `top`.
function substanceTable(cx: number, top: number): string {
  const cellW = 96
  const cellH = 17
  const cols = 6
  const left = cx - (cellW * cols) / 2
  const title = `<text x="${cx}" y="${top - 8}" text-anchor="middle" fill="#d8d0d8" font-family="Georgia, 'Times New Roman', serif" font-size="15">Psychoactive Plants and Drugs</text>`
  const cells = SUBSTANCES.map((row, r) =>
    row
      .map((label, c) => {
        const x = left + c * cellW
        const y = top + r * cellH

        return `<rect class="cell" x="${x}" y="${y}" width="${cellW}" height="${cellH}"/><text class="cell-label" x="${x + cellW / 2}" y="${y + 12}" text-anchor="middle">${label}</text>`
      })
      .join('\n'),
  ).join('\n')
  const frame = `<rect x="${left - 1}" y="${top - 1}" width="${cellW * cols + 2}" height="${cellH * SUBSTANCES.length + 2}" fill="none" stroke="#9a8fb5" stroke-width="2"/>`

  return `${title}\n${cells}\n${frame}`
}

// The ground reads the app's mode: gray-green by day, black by night. The header strip is the same in both.
// Anchored to the top left and sliced, so a narrow pane crops the right and the sun, name and first tabs stay in view.
// The margin art sits at the far left and right, so it only shows in a window wide enough to have margins.
const BACKDROP = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" preserveAspectRatio="xMinYMin slice">
<style>
.ground { fill: #e5e5e1; }
@media (prefers-color-scheme: dark) { .ground { fill: #000000; } }
.tab { fill: #4b3a48; stroke: #9a8a99; stroke-width: 1; }
.tab-label { fill: #d8d0d8; font: 700 11px Arial, Helvetica, sans-serif; }
.cell { fill: #000000; stroke: #9a8fb5; stroke-width: 1; }
.cell-label { fill: #a5a5f5; font: 700 9px Arial, Helvetica, sans-serif; }
.art { opacity: 0.4; }
@media (max-width: 1100px) { .art { display: none; } }
.card { opacity: 0.9; }
@media (max-width: 1100px) { .card { display: none; } }
.quote { fill: #c4c4c4; font: italic 700 8.5px Arial, Helvetica, sans-serif; }
.quote-by { fill: #d6d6d6; font: 700 9.5px Arial, Helvetica, sans-serif; }
</style>
<defs>
<pattern id="weave" width="8" height="6" patternUnits="userSpaceOnUse">
<path d="M0 4 Q2 0 4 3 T8 3" fill="none" stroke="#3a2438" stroke-width="1"/>
</pattern>
</defs>
<rect class="ground" width="1600" height="900"/>
<g class="art">
${mandala(96, 620, 54)}
${mandala(1504, 620, 54)}
</g>
<g class="card">
${quoteCard(10, 'start', ['To truly find God, truth', 'needs to be found', 'independently from the', 'opinions of others. The', 'truth has to be found in', 'our hearts.'], '--A.H.Almaas')}
${quoteCard(1456, 'end', ["I want to know God's", 'thoughts... all the rest', 'are details.'], '--Albert Einstein')}
</g>
<rect y="${D}" width="1600" height="12" fill="#1b0f1b"/>
<rect y="${D}" width="1600" height="12" fill="url(#weave)"/>
<rect y="${D + 12}" width="1600" height="1" fill="#8a7a8f"/>
<rect y="${D + 13}" width="1600" height="${BAND}" fill="#000000"/>
${sunburst(28, D + 34)}
${substanceTable(800, D + 36)}
<text x="125" y="${D + 31}" fill="#9a8f9a" font-family="Arial, Helvetica, sans-serif" font-size="10" letter-spacing="3">THE VAULTS OF</text>
<text x="124" y="${D + 53}" fill="#a89fa8" font-family="Arial, Helvetica, sans-serif" font-size="26" letter-spacing="4">EROWID</text>
<rect y="${D + TAB_TOP}" width="1600" height="22" fill="#321929"/>
<rect y="${D + TAB_TOP}" width="1600" height="1" fill="#8a7a8f"/>
${TABS.map(
  ({ x, w, label }) =>
    `<rect class="tab" x="${x}" y="${D + TAB_TOP + 2}" width="${w}" height="19"/><text class="tab-label" x="${x + 8}" y="${D + TAB_TOP + 15}">${label}</text>` +
    (label === 'Library' ? '' : `<polygon fill="#d8d0d8" points="${x + w - 16},${D + TAB_TOP + 9} ${x + w - 8},${D + TAB_TOP + 9} ${x + w - 12},${D + TAB_TOP + 14}"/>`),
).join('\n')}
${mandala(1380, D + 34, 20)}
${mandala(1440, D + 34, 20)}
${mandala(1500, D + 34, 20)}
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

    return <Svg source={BACKDROP} alt="The Vaults of Erowid header: a sun, the site name and a row of menu tabs" />
  })
}
