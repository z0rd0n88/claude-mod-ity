import { describe, expect, test } from 'claude-code/testing'

import { checkColors } from '../hooks/make-colors.js'

// The backdrop's size in bytes, not characters: the Matrix glyphs are 3 bytes each. Desktop drew 0.8.3 at 129,637 bytes and
// did not draw 0.9.0 at 132,027, so a build must stay under the last size known to draw (128 KiB is 131,072).
const bytes = (source: string) => unescape(encodeURIComponent(source)).length
const LAST_SIZE_THAT_DREW = 129637

const backdrop = (plugin: string, scene: string) =>
  ({
    plugin: 'y2chaos',
    component: 'Backdrop',
    surface: 'desktop',
    requestId: 'backdrop',
    props: { plugin, scene, glass: false },
  }) as const

// What the engine does with $.theme.set: record the arguments, say a Desktop app drew them.
function stubTheme(on: (name: string, hook: (_: unknown, e: any) => unknown) => unknown) {
  const sets: any[] = []

  on('theme.set', (_, e) => {
    sets.push(e)
    return { value: { isDrawn: true } }
  })

  return sets
}

describe('y2chaos', () => {
  test('sets the colors and the backdrop in one call, so neither is dropped', async ($, on) => {
    const sets = stubTheme(on as never)
    on('session.start', () => ({ cwd: '/work' }))

    await $.session.start({ surface: 'desktop', isInteractive: true, cwd: '/work' })

    // A build that takes a style gets it in this same call; one that does not gets the call without it
    expect(sets).toHaveLength(1)
    expect(sets[0].backdrop).toEqual({ scene: 'y2chaos-header', glass: { blur: 0, opacity: 0.6 } })
    expect(sets[0].colors).toBeDefined()
  })

  test('sets the look again without the style when the build refuses a style', async ($, on) => {
    const sets: any[] = []

    on('theme.set', ((_: unknown, e: any) => {
      if (e.style !== undefined) {
        return { deny: 'theme.set does not know the attribute "style"' }
      }
      sets.push(e)
      return { value: { isDrawn: true } }
    }) as never)
    on('session.start', () => ({ cwd: '/work' }))

    await $.session.start({ surface: 'desktop', isInteractive: true, cwd: '/work' })

    expect(sets).toHaveLength(1)
    expect(sets[0].style).toBeUndefined()
    expect(sets[0].backdrop).toEqual({ scene: 'y2chaos-header', glass: { blur: 0, opacity: 0.6 } })
    expect(sets[0].colors).toBeDefined()
  })

  test('the colors leave no line that stops Desktop painting the theme', async ($, on) => {
    const sets = stubTheme(on as never)
    on('session.start', () => ({ cwd: '/work' }))

    await $.session.start({ surface: 'desktop', isInteractive: true, cwd: '/work' })

    const refused = checkColors(sets[0].colors).filter(line => line.startsWith("Desktop won't paint"))
    expect(refused).toEqual([])
  })

  test('says why nothing draws when the surface draws no themes', async ($, on) => {
    const lines: string[] = []

    on('theme.set', () => ({ value: { isDrawn: false, reason: 'the terminal draws no theme' } }))
    on('ui.status', (_, e) => {
      lines.push((e as { text: string }).text)
      return { value: undefined }
    })
    on('session.start', () => ({ cwd: '/work' }))

    await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })

    expect(lines).toEqual(['the terminal draws no theme'])
  })

  test('draws alien heads and taglines in the margins, with no header, for its own scene on Desktop', async $ => {
    const mounted = await $.ui.mount(backdrop('y2chaos', 'y2chaos-header'))
    const svg = await mounted.find({ type: 'Svg' })
    const source = String((svg?.props as { source: string }).source)

    expect(svg).toBeDefined()
    expect(source).toContain('THE TRUTH')
    expect(source).toContain('fill="#39E58D"')
    // The X-Files logo, in place of the old pixel smiley
    expect(source).toContain('F I L E S')
    expect(source).not.toContain('#ffd300')
    // The old header's logo is gone
    expect(source).not.toContain('Y2CHAOS')
  })

  test('keeps the banner in view in a narrow pane and draws the margin art only when there is room', async $ => {
    const mounted = await $.ui.mount(backdrop('y2chaos', 'y2chaos-header'))
    const source =String(((await mounted.find({ type: 'Svg' }))?.props as { source: string }).source)

    // Anchored to the left, so cropping a narrow pane takes the right side and not the sun and the name
    expect(source).toContain('preserveAspectRatio="xMinYMin slice"')
    // The art is one group, hidden by a width query
    expect(source).toContain('<g class="art">')
    expect(source).toContain('@media (max-width: 1100px) { .art { display: none; } }')
  })

  test('fills both margins top to bottom with still Matrix rain', async $ => {
    const mounted = await $.ui.mount(backdrop('y2chaos', 'y2chaos-header'))
    const source = String(((await mounted.find({ type: 'Svg' }))?.props as { source: string }).source)

    // Twelve columns left, thirteen right, each 57 rows of 16 units: the full 900-unit height
    expect(source.match(/class="glyph"/g)).toHaveLength(25)
    expect(source.match(/<tspan /g)).toHaveLength(25 * 57)
    // Drawn still: Desktop shows a backdrop Svg as a picture, so no animation is promised
    expect(source).not.toContain('animate')
    expect(source).not.toContain('@keyframes')
    // The rain sits inside the art group, so the narrow-pane rule hides it too
    expect(source.indexOf('class="glyph"')).toBeGreaterThan(source.indexOf('<g class="art">'))
    expect(bytes(source)).toBeLessThan(LAST_SIZE_THAT_DREW)
  })

  test('uses warm amber headings, a Gruvbox code theme and the amber and sage roles', async ($, on) => {
    const sets = stubTheme(on as never)
    on('session.start', () => ({ cwd: '/work' }))
    await $.session.start({ surface: 'desktop', isInteractive: true, cwd: '/work' })
    // Headings take the warning role, which is the orange
    expect(sets[0].style.Heading.color).toBe('text-warning')
    expect(sets[0].colors.codeTheme).toEqual({ dark: 'gruvbox-dark-hard' })
    // The night text colors, as the helper lays them out: text-warning, text-danger, text-success, text-accent, text-pro
    const dark = sets[0].colors.inputs.dark as Record<string, string>
    const rgb = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number]
    const hue = (h: string) => {
      const [r, g, b] = rgb(h)
      const max = Math.max(r, g, b)
      const d = max - Math.min(r, g, b)
      const x = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
      return (x * 60 + 360) % 360
    }
    const lum = (h: string) => {
      const [r, g, b] = rgb(h).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [number, number, number]
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    const onGround = (h: string) => (lum(h) + 0.05) / (lum('#030504') + 0.05)
    // Orange warning, red danger, yellow-green success, blue-sage accent, pink third role
    expect(hue(dark['role-warning-300']!)).toBeGreaterThan(15)
    expect(hue(dark['role-warning-300']!)).toBeLessThan(35)
    expect(hue(dark['role-danger-300']!)).toBeLessThan(12)
    expect(hue(dark['role-success-400']!)).toBeGreaterThan(55)
    expect(hue(dark['role-success-400']!)).toBeLessThan(75)
    expect(hue(dark['role-accent-300']!)).toBeGreaterThan(130)
    expect(hue(dark['role-accent-300']!)).toBeLessThan(200)
    expect(hue(dark['role-pro-300']!)).toBeGreaterThan(330)
    // Each of them reads on the ground at AAA
    for (const k of ['role-warning-300', 'role-danger-300', 'role-success-400', 'role-accent-300', 'role-pro-300']) {
      expect(onGround(dark[k]!)).toBeGreaterThanOrEqual(7)
    }
  })

  test('reads easily: a large body size on a green-black ground with high-contrast ink', async ($, on) => {
    const sets = stubTheme(on as never)
    on('session.start', () => ({ cwd: '/work' }))
    await $.session.start({ surface: 'desktop', isInteractive: true, cwd: '/work' })
    expect(sets[0].style.Text.fontSize).toBeGreaterThanOrEqual(17)
    expect(sets[0].style.Text.lineHeight / sets[0].style.Text.fontSize).toBeGreaterThanOrEqual(1.5)

    const mounted = await $.ui.mount(backdrop('y2chaos', 'y2chaos-header'))
    const source = String(((await mounted.find({ type: 'Svg' }))?.props as { source: string }).source)
    const hex = (cls: string) => new RegExp(`\\.${cls} \\{[^}]*?fill: (#[0-9A-Fa-f]{6})`).exec(source)?.[1] as string
    const lum = (h: string) => {
      const [r, g, b] = [1, 3, 5]
        .map(i => parseInt(h.slice(i, i + 2), 16) / 255)
        .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [number, number, number]
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    const ratio = (a: string, b: string) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05)
    const ground = hex('ground')
    // The ground leans green, like a phosphor screen, and is dark enough to rest on
    const [r, g, b] = [1, 3, 5].map(i => parseInt(ground.slice(i, i + 2), 16)) as [number, number, number]
    expect(g).toBeGreaterThan(r)
    expect(g).toBeGreaterThanOrEqual(b)
    expect(lum(ground)).toBeLessThan(0.01)
    // Every ink on the margins clears AAA (7:1); the main taglines go well past it
    expect(ratio(hex('quote'), ground)).toBeGreaterThanOrEqual(12)
    for (const cls of ['blink', 'tiny', 'ring', 'digit', 'glyph']) {
      expect(ratio(hex(cls), ground)).toBeGreaterThanOrEqual(7)
    }
    // Margin text is larger too: no tagline below 14px
    for (const cls of ['quote', 'blink', 'tiny', 'ring']) {
      const size = Number(new RegExp(`\\.${cls} \\{ font: \\d+ (\\d+)px`).exec(source)?.[1])
      expect(size).toBeGreaterThanOrEqual(14)
    }
  })

  test('keeps the alien on the right, puts Clippy at the top of the left margin, and draws the early-internet icons under them, with no names written', async $ => {
    const mounted = await $.ui.mount(backdrop('y2chaos', 'y2chaos-header'))
    const source = String(((await mounted.find({ type: 'Svg' }))?.props as { source: string }).source)

    // The alien's green head path appears once: one head, at the top of the right margin. Like the embroidered
    // patch, it has a black rim, two slanted almond eyes and a small smile, with no shine on the forehead
    expect(source.match(/<path class="head" [^>]*fill="#39E58D" stroke="#030504"/g)).toHaveLength(1)
    expect(source.match(/<path class="eye" /g)).toHaveLength(2)
    expect(source.match(/<path class="smile" /g)).toHaveLength(1)
    expect(source).not.toContain('fill-opacity="0.3"/>')
    // Clippy has the left margin's top spot: one long lavender wire, two big eyes with black pupils and two thick
    // eyebrows, and no note behind it
    expect(source.match(/<g class="clippy"/g)).toHaveLength(1)
    expect(source.match(/<path class="clippy-wire" /g)).toHaveLength(1)
    expect(source.match(/<ellipse class="clippy-eye" /g)).toHaveLength(2)
    expect(source.match(/<ellipse class="clippy-pupil" /g)).toHaveLength(2)
    expect(source.match(/<path class="clippy-brow" /g)).toHaveLength(2)
    expect(source).not.toContain('clippy-note')
    // The alien is no longer in the left margin: the first head comes after the margin's center line
    expect(source.indexOf('class="head"')).toBeGreaterThan(source.indexOf('class="clippy"'))

    // We know who they are: no caption under an icon
    for (const name of ['napster', 'limewire', 'windows 98', 'aol', 'operation neptune']) {
      expect(source).not.toContain(`>${name}</text>`)
    }

    // The butler and the submarine are traced vector shapes: a backdrop may not embed a picture or fetch one
    expect(source).not.toContain('<image')
    expect(source).not.toContain('data:')
    expect(bytes(source)).toBeLessThan(LAST_SIZE_THAT_DREW)
  })

  test('leaves another mod’s backdrop alone', async ($, on) => {
    on('ui.render', () => ({ type: 'Text', props: {}, children: ['another mod'] }))

    const mounted = await $.ui.mount(backdrop('other-mod', 'y2chaos-header'))

    expect(await mounted.find({ type: 'Svg' })).toBeUndefined()
    expect(await mounted.find({ type: 'Text', text: 'another mod' })).toBeDefined()
  })
})
