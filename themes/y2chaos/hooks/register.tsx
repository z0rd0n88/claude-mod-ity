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

// Napster: the real cat mark, from the Simple Icons set (CC0), on its own 24-unit grid, scaled up to the icon size.
const NAPSTER = 'M20.495 4.543c-.22 0-.438 0-.657.03h-.031l-.032-.03C17.93 2.21 15.02.798 12.015.798c-3.004 0-5.945 1.412-7.76 3.775l-.031.03h-.031c-.22-.03-.439-.03-.658-.03H2.16v2.394l-.032.03A3.628 3.628 0 0 0 0 10.282c0 1.412.844 2.701 2.127 3.284h.063v.062c.031 5.278 4.443 9.575 9.825 9.575s9.794-4.297 9.825-9.575v-.062l.032-.03C23.155 12.92 24 11.632 24 10.25c0-1.412-.845-2.7-2.128-3.284l-.032-.03V4.542zM6.821 5.34a7.443 7.443 0 0 1 5.194-2.117c1.94 0 3.818.767 5.195 2.117l.062.062-.094.061c-.375.215-.72.43-1.064.675l-.03.031-.032-.03c-.908-.461-2.347-.983-4.005-.983s-3.098.522-4.006.982l-.03.031-.032-.03a10.22 10.22 0 0 0-1.064-.676l-.188-.061zm12.329 8.195c0 3.866-3.223 7.027-7.166 7.027-3.942 0-7.134-3.16-7.134-7.027V7.458l.094.03c1.252.308 2.44 1.658 2.722 1.996.313-.338 1.784-1.658 4.35-1.658 2.565 0 4.036 1.35 4.35 1.658.28-.338 1.438-1.688 2.721-1.995l.094-.031v6.077z'

function napster(cx: number, cy: number, s: number): string {
  return icon(cx, cy, s, 'napster', `<path transform="translate(-30 -30) scale(2.5)" fill="#F3EFE4" d="${NAPSTER}"/>`)
}

// LimeWire: the real lime-wheel mark, from Wikimedia Commons (File:LimeWire logo.svg), scaled to the icon size.
const LIMEWIRE = "<defs id=\"defs24\"><linearGradient id=\"grad2\" x1=\"231.40331\" y1=\"385.54355\" x2=\"231.40331\" y2=\"406.5336\" gradientTransform=\"matrix(1.0000981,0,0,0.99990195,-215.777,-306.0001)\" gradientUnits=\"userSpaceOnUse\" href=\"#grad1\" /><linearGradient id=\"grad1\"><stop offset=\"0.0000%\" stop-color=\"#cf9e48\" stop-opacity=\"1.0000\" id=\"stop12\" /><stop offset=\"14.0000%\" stop-color=\"#cf9e48\" stop-opacity=\"1.0000\" id=\"stop14\" /><stop offset=\"100.0000%\" stop-color=\"#f9b900\" stop-opacity=\"1.0000\" id=\"stop16\" /></linearGradient><linearGradient id=\"grad4\" x1=\"67.862083\" y1=\"1299.9646\" x2=\"67.862083\" y2=\"1308.7313\" gradientTransform=\"matrix(3.3486196,0,0,0.29863052,-215.777,-306.0001)\" gradientUnits=\"userSpaceOnUse\" href=\"#grad3\" /><linearGradient id=\"grad3\"><stop offset=\"0.0000%\" stop-color=\"#548a42\" stop-opacity=\"1.0000\" id=\"stop30\" /><stop offset=\"71.0000%\" stop-color=\"#75aa64\" stop-opacity=\"1.0000\" id=\"stop32\" /><stop offset=\"100.0000%\" stop-color=\"#4e7f3f\" stop-opacity=\"1.0000\" id=\"stop34\" /></linearGradient><linearGradient id=\"grad6\" x1=\"234.03081\" y1=\"399.9007\" x2=\"234.03081\" y2=\"410.68167\" gradientTransform=\"matrix(1.0104473,0,0,0.98966069,-215.777,-306.0001)\" gradientUnits=\"userSpaceOnUse\" href=\"#grad5\" /><linearGradient id=\"grad5\"><stop offset=\"0.0000%\" stop-color=\"#75aa64\" stop-opacity=\"1.0000\" id=\"stop46\" /><stop offset=\"71.0000%\" stop-color=\"#75aa64\" stop-opacity=\"1.0000\" id=\"stop48\" /><stop offset=\"100.0000%\" stop-color=\"#4e7f3f\" stop-opacity=\"1.0000\" id=\"stop50\" /></linearGradient><linearGradient id=\"grad8\" x1=\"180.94569\" y1=\"505.47989\" x2=\"180.94569\" y2=\"515.07788\" gradientTransform=\"matrix(1.3024482,0,0,0.76778484,-215.777,-306.0001)\" gradientUnits=\"userSpaceOnUse\" href=\"#grad5\" /><linearGradient id=\"grad9\" gradientTransform=\"matrix(0.99996187,0,0,1.0000381,-215.777,-306.0001)\" x1=\"237.81467\" y1=\"403.6908\" x2=\"239.12611\" y2=\"403.6908\" gradientUnits=\"userSpaceOnUse\"><stop offset=\"0.0000%\" stop-color=\"#75aa64\" stop-opacity=\"1.0000\" id=\"stop72\" /><stop offset=\"17.0000%\" stop-color=\"#75aa64\" stop-opacity=\"1.0000\" id=\"stop74\" /><stop offset=\"100.0000%\" stop-color=\"#4e7f3f\" stop-opacity=\"1.0000\" id=\"stop76\" /></linearGradient><linearGradient id=\"grad10\" x1=\"244.72791\" y1=\"403.70621\" x2=\"246.0394\" y2=\"403.70621\" gradientUnits=\"userSpaceOnUse\" gradientTransform=\"translate(-215.777,-306.0001)\"><stop offset=\"0.0000%\" stop-color=\"#75aa64\" stop-opacity=\"1.0000\" id=\"stop83\" /><stop offset=\"17.0000%\" stop-color=\"#75aa64\" stop-opacity=\"1.0000\" id=\"stop85\" /><stop offset=\"100.0000%\" stop-color=\"#4e7f3f\" stop-opacity=\"1.0000\" id=\"stop87\" /></linearGradient></defs><title id=\"title2\">Group</title><desc id=\"desc4\">Created with Sketch.</desc><style type=\"text/css\" id=\"style851\"> .st0{fill:#00934B;} .st1{fill:#22D511;} .st2{fill:#BEF000;} </style><g id=\"g931\" transform=\"matrix(1.5204774,0,0,1.5204774,-223.0693,-662.41929)\"><path class=\"st0\" d=\"m 204.2,548.5 0.8,0.3 7.4,3.3 8.2,3.6 c 9.2,-19.5 24.9,-35.8 45.6,-45.6 l -3.6,-8.2 -5.2,-12 c -5.9,-11.7 -16.5,-7.8 -20.3,-5.9 -16.8,10.5 -30.7,24.2 -41.2,40.2 -0.2,0.2 -0.2,0.3 -0.2,0.6 -6.5,15.6 5.2,22.1 8.5,23.7 z\" id=\"path883\" /><path class=\"st1\" d=\"m 220.9,555.6 13.3,5.9 11.6,5.1 9.2,4.1 c 5.5,-11.2 14.7,-20.7 26.6,-26.6 l -4.1,-9.2 -5.1,-11.6 -5.9,-13.3 c -20.8,9.8 -36.5,26.3 -45.6,45.6 z\" id=\"path885\" /><path class=\"st2\" d=\"m 254.8,570.7 19.2,8.4 17.7,7.8 c 2.4,-0.2 4.4,-1.7 5.4,-4 0.3,-0.8 0.5,-1.4 0.5,-2.2 l -7.8,-17.6 -8.4,-19.2 c -11.9,6 -21.1,15.5 -26.6,26.8 z\" id=\"path887\" /><path class=\"st0\" d=\"M 445.8,571.8 C 439.6,556.4 427,559.9 423.5,561.3 l -1,0.3 -7.8,3 -8.4,3.3 c 7.8,21.5 7.3,44.4 0,64.6 l 8.4,3.3 10.8,4.1 c 12.5,5.2 17.7,-3.6 19.6,-8.4 4.8,-19.2 5.1,-39.6 0.7,-59.7 z\" id=\"path889\" /><path class=\"st1\" d=\"m 406.5,568 -13.5,5.2 -11.9,4.6 -9.3,3.6 c 4.3,12.7 4.1,25.8 0,37.7 l 9.2,3.6 11.9,4.6 13.5,5.2 c 7.4,-20.2 7.9,-42.8 0.1,-64.5 z\" id=\"path891\" /><path class=\"st2\" d=\"m 372,581.4 -19.5,7.6 -18.1,7.1 c -1.6,1.7 -2.1,4.3 -1.1,6.7 0.3,0.6 0.6,1.3 1.1,1.7 l 18.1,7 19.5,7.6 c 3.9,-11.8 4.2,-25 0,-37.7 z\" id=\"path893\" /><path class=\"st0\" d=\"m 207.4,635.9 8.4,-3.3 c -7.8,-21.5 -7.3,-44.4 0,-64.6 l -8.4,-3.3 -10.9,-4.3 c -12.7,-5.1 -17.7,4.3 -19.5,8.9 -4.6,19 -4.9,39.1 -0.6,58.9 0,0 0,0 0,0.2 6.2,15.8 19,12.2 22.5,10.9 z\" id=\"path895\" /><path class=\"st1\" d=\"m 215.8,632.6 13.5,-5.2 11.7,-4.6 9.3,-3.6 c -4.3,-12.7 -4.1,-25.8 0,-37.7 l -9.3,-3.6 -11.7,-4.4 -13.5,-5.2 c -7.3,20.1 -7.8,42.8 0,64.3 z\" id=\"path897\" /><path class=\"st2\" d=\"m 250.5,619.1 19.5,-7.6 17.9,-7 c 1.6,-1.7 2.1,-4.3 1.1,-6.7 -0.3,-0.8 -0.8,-1.4 -1.3,-1.9 l -17.9,-7 -19.5,-7.6 c -3.9,12.2 -4.1,25.3 0.2,37.8 z\" id=\"path899\" /><path class=\"st0\" d=\"m 221,645 -8.2,3.6 -8.6,3.8 c 0,0 -15,8.1 -8.1,23.6 v 0.2 c 10.9,16.9 25.3,30.7 41.8,40.9 4.3,2.1 15,5.5 20.4,-7.6 l 4.7,-10.5 3.6,-8.2 C 247.3,681.4 230.8,665.7 221,645 Z\" id=\"path901\" /><path class=\"st1\" d=\"m 277.7,665.7 4,-9 C 270.5,651.2 261,642 255.1,630.1 l -9.2,4 -11.6,5.1 -13.3,5.8 c 9.8,20.7 26.3,36.4 45.8,45.6 l 5.9,-13.3 z\" id=\"path903\" /><path class=\"st2\" d=\"m 281.7,656.5 8.4,-19.2 7.8,-17.6 c -0.2,-2.4 -1.6,-4.6 -4,-5.5 -0.6,-0.3 -1.4,-0.5 -2.2,-0.5 l -17.6,7.8 -19.2,8.4 c 6,12 15.5,21.1 26.8,26.6 z\" id=\"path905\" /><path class=\"st0\" d=\"m 401.4,555.8 8.2,-3.6 9.2,-4.1 -0.8,0.2 c 3.3,-1.6 14.9,-7.9 8.4,-23.1 -11.1,-17.4 -26,-31.5 -43.1,-41.8 -12,-6.2 -19.5,7.9 -19.5,7.9 l -4.6,10.6 -3.6,8.2 c 19.5,9.1 36,24.8 45.8,45.7 z\" id=\"path907\" /><path class=\"st1\" d=\"m 344.7,534.7 -4,9.2 c 11.2,5.5 20.7,14.7 26.8,26.8 l 9.2,-4 11.6,-5.1 13.1,-5.9 C 391.6,535 375.1,519.1 355.6,509.9 l -5.9,13.3 z\" id=\"path909\" /><path class=\"st2\" d=\"m 340.8,543.9 -8.4,19.2 -7.8,17.9 c 0.2,2.4 1.6,4.4 4,5.4 0.6,0.3 1.4,0.5 2.2,0.5 l 17.7,-7.8 19.2,-8.4 C 361.5,558.6 352,549.6 340.8,543.9 Z\" id=\"path911\" /><path class=\"st0\" d=\"m 346.8,703.9 -3.3,-8.4 c -21.7,7.8 -44.4,7.3 -64.6,0 l -3.3,8.4 -5.4,13.9 c 0,0 -2.7,10.9 13.1,16.9 0.3,0.2 0.6,0.3 1,0.3 18.2,3.8 37.4,3.8 56.2,-0.5 2.7,-0.8 15.8,-4.9 11.1,-18.7 z\" id=\"path913\" /><path class=\"st1\" d=\"m 343.6,695.5 -5.2,-13.5 -4.6,-11.9 -3.6,-9.2 c -12.7,4.3 -25.8,4.1 -37.7,0 l -3.6,9.2 -4.6,11.9 -5.2,13.5 c 20.2,7.3 42.8,7.7 64.5,0 z\" id=\"path915\" /><path class=\"st2\" d=\"m 330,661 -7.6,-19.5 -7,-17.9 c -1.7,-1.6 -4.4,-2.1 -6.8,-1.1 -0.6,0.3 -1.3,0.6 -1.7,1.1 l -7,17.9 -7.6,19.5 c 12,3.9 25,4.2 37.7,0 z\" id=\"path917\" /><path class=\"st0\" d=\"m 275.4,496.5 3.3,8.4 c 21.7,-7.8 44.4,-7.3 64.6,-0.2 l 3.3,-8.4 3.3,-8.6 c 1.3,-3.5 4.9,-16.5 -10.9,-22.5 -0.2,0 -0.2,-0.2 -0.3,-0.2 -18.8,-3.8 -38.6,-3.8 -58.1,0.8 -4.4,1.4 -14.9,6.5 -9.3,20 z\" id=\"path919\" /><path class=\"st1\" d=\"m 278.7,504.9 5.2,13.5 4.6,11.7 3.6,9.3 c 12.7,-4.3 25.8,-4.1 37.7,0 l 3.6,-9.3 4.6,-11.7 5.2,-13.5 c -20.2,-7.3 -42.8,-7.7 -64.5,0 z\" id=\"path921\" /><path class=\"st2\" d=\"m 292.1,539.5 7.6,19.5 7.1,18.2 c 1.7,1.4 4.3,1.9 6.5,1 0.8,-0.3 1.4,-0.8 1.9,-1.3 l 7,-18.1 7.6,-19.5 c -11.8,-3.8 -25,-4.1 -37.7,0.2 z\" id=\"path923\" /><path class=\"st0\" d=\"m 418.1,652.1 -1,-0.3 -7.4,-3.3 -8.2,-3.6 c -9.2,19.5 -24.9,35.8 -45.8,45.8 l 3.6,8.2 4.6,10.5 v 0 c 6,14.6 18.4,8.9 21.5,7 16.6,-10.5 30.3,-24.1 40.5,-39.9 0.2,-0.2 0.2,-0.3 0.3,-0.6 6.9,-15.7 -4.8,-22.2 -8.1,-23.8 z\" id=\"path925\" /><path class=\"st1\" d=\"m 401.4,644.8 -13.3,-5.9 v 0 l -11.7,-5.1 -9,-4 c -5.5,11.2 -14.7,20.6 -26.6,26.5 l 4,9 5.1,11.7 5.9,13.3 c 20.6,-9.5 36.4,-26 45.6,-45.5 z\" id=\"path927\" /><path class=\"st2\" d=\"m 367.4,630.1 -19.2,-8.4 -17.4,-7.6 c -0.6,0 -1.4,0.2 -2.1,0.5 -1.6,0.6 -2.9,1.9 -3.5,3.5 -0.3,0.6 -0.5,1.3 -0.5,2.1 l 7.6,17.4 8.4,19.2 c 11.9,-6.1 21.1,-15.5 26.7,-26.7 z\" id=\"path929\" /></g> "

function limewire(cx: number, cy: number, s: number): string {
  return icon(cx, cy, s, 'limewire', `<g transform="translate(-32 -31.9) scale(0.1280)">${LIMEWIRE}</g>`)
}

// The old Windows logo: the real 1992-2001 waving flag, from Wikimedia Commons (File:Windows Logo (1992-2001).svg).
// Its black parts are recolored light gray so they show on the dark ground.
const WINDOWS = "<g transform=\"translate(-4.1551e-5 -1.127e-5)\"><g transform=\"matrix(31.718 0 0 31.718 -4221 -5611.6)\"><path d=\"m147.45 199.64 3.2812-8.125c1.5625-0.0859 4.0977 0.26563 5.668 0.64453l-3.375 8.3594c-1.5312-0.37891-4.043-0.83985-5.5742-0.87891\" fill=\"#3d87cf\" /><path d=\"m162.2 195.43-3.4102 8.3984c-1.1406-0.9375-4.2656-2.7188-5.7656-3.3086l3.375-8.3594c1.5273 0.54297 4.7891 2.1797 5.8008 3.2695\" fill=\"#fac705\" /><path d=\"m165.54 187.65-3.3477 7.7812c-1.0938-1-4.2578-2.707-5.8008-3.2695l3.3828-8.375c1.543 0.51563 4.7617 2.7188 5.7656 3.8633\" fill=\"#66c557\" /><path d=\"m150.73 191.52 3.3281-8.2227c1.5586-0.0547 4.1562 0.19141 5.7226 0.49219l-3.3828 8.375c-1.5508-0.42578-4.1172-0.67578-5.668-0.64453\" fill=\"#f3632e\" /><path d=\"m139.46 194.54-1.6055-0.0273c0.10937-0.32422 0.25-0.6875 0.38672-0.99219l1.6211-4e-3c-0.11719 0.33204-0.25781 0.69141-0.40234 1.0234\" fill=\"#3d87cf\" /><path d=\"m141.94 195.88-2.0234-0.0117 0.56641-1.375c0.66797-4e-3 1.3438 0 2.0156 0.0234l-0.55859 1.3633\" fill=\"#3d87cf\" /><path d=\"m145.3 195.54c-0.23437 0.53906-0.43359 1.1172-0.67578 1.6602l-2.2773-0.0273 0.67187-1.6484 2.2812 0.0156\" fill=\"#3d87cf\" /><path d=\"m137.3 192.89-1.168-8e-3c0.0937-0.26953 0.21094-0.57031 0.33203-0.83985 0.39844-4e-3 0.79688-0.0273 1.1953-0.0117l-0.35938 0.85937\" fill=\"#3d87cf\" /><path d=\"m135.19 191.18c-0.30078 8e-3 -0.60547 0.0391-0.90625 0.0312l0.29297-0.71093c0.30078-0.0156 0.60156-0.0312 0.90234-0.0312l-0.28906 0.71093\" fill=\"#3d87cf\" /><path d=\"m140.52 191.9-1.6094-0.0195 0.38671-0.98828c0.54688 0.0156 1.0938-0.0156 1.6367 4e-3l-0.41406 1.0039\" fill=\"#3d87cf\" /><path d=\"m142.99 193.26-2.0078-8e-3 0.54297-1.3672c0.67578-4e-3 1.3516-8e-3 2.0274 8e-3l-0.5625 1.3672\" fill=\"#3d87cf\" /><path d=\"m145.7 194.55-2.2852-0.0508 0.66406-1.6211 2.2774 0.0234-0.65625 1.6484\" fill=\"#3d87cf\" /><path d=\"m138.41 190.16c-0.39063-0.0117-0.79297 0.0195-1.1875-4e-3l0.35937-0.88672 1.1641 0.0312c-0.0859 0.27734-0.20703 0.58203-0.33594 0.85938\" fill=\"#3d87cf\" /><path d=\"m136.29 188.46-0.90235 0.0195 0.27735-0.70703c0.29297-0.0273 0.60937-0.0273 0.91406-0.0273l-0.28906 0.71484\" fill=\"#3d87cf\" /><path d=\"m142.71 186.48-1.6133-0.0117 0.39453-1.0078c0.54297 8e-3 1.0859 0 1.6328 0.0117l-0.41406 1.0078\" fill=\"#f3632e\" /><path d=\"m143.18 187.84 0.54297-1.3828h2.0117l-0.54297 1.3828h-2.0117\" fill=\"#f3632e\" /><path d=\"m147.92 189.04-2.2852-0.0156 0.66015-1.6445 2.2812 8e-3 -0.65625 1.6523\" fill=\"#f3632e\" /><path d=\"m140.61 184.72c-0.38281 0.0195-0.78515 0-1.1758 8e-3l0.32813-0.875c0.38281-0.0312 0.78906 0.0156 1.1758 4e-3l-0.32813 0.86328\" fill=\"#f3632e\" /><path d=\"m138.48 183.01c-0.30078 8e-3 -0.60156 0.0391-0.90625 0.0273l0.29688-0.71094 0.89453-0.043-0.28516 0.72656\" fill=\"#f3632e\" /><path d=\"m143.8 183.78c-0.53906 0-1.0781-8e-3 -1.6172-0.0312l0.39844-0.98828c0.54297 8e-3 1.0859-0.0117 1.6289 4e-3l-0.41016 1.0156\" fill=\"#f3632e\" /><path d=\"m146.27 185.14c-0.67187 0-1.3477 0.0117-2.0234-8e-3l0.5625-1.375c0.67578-8e-3 1.3477 4e-3 2.0234 8e-3l-0.5625 1.375\" fill=\"#f3632e\" /><path d=\"m148.96 186.45-2.2695-0.0234 0.66016-1.6524 2.2852 0.0156-0.67578 1.6602\" fill=\"#f3632e\" /><path d=\"m141.69 182.02h-1.1797l0.34765-0.88672c0.39844 0.0195 0.78907 0 1.1836 0.0234l-0.35156 0.86328\" fill=\"#f3632e\" /><path d=\"m139.58 180.3-0.90625 0.0391 0.28125-0.71484c0.30078-0.0352 0.60547-0.0195 0.90625-0.0391l-0.28125 0.71485\" fill=\"#f3632e\" /><path d=\"m138.44 197.3c-0.63672 8e-3 -1.2773 4e-3 -1.918-0.0156l0.45703-1.1328c0.64063 0 1.2852 0.0195 1.9336 0.0117l-0.47266 1.1367\" /><path d=\"m153.11 184.74-2.8711 0.0195 1.0078-2.5039c0.97656-0.10938 1.9609-0.21485 2.9414-0.1836l-1.0781 2.668\" /><path d=\"m140.71 177.73-1.0898 0.0234 0.31641-0.8086c0.36718-8e-3 0.73437-0.0234 1.1016-0.0234l-0.32813 0.8086\" /><path d=\"m142.88 179.33c-0.48438-0.0156-0.96875-0.0117-1.457-0.0312l0.38281-0.9375c0.48828 0.0156 0.97656-8e-3 1.4648 0.0234l-0.39062 0.94531\" /><path d=\"m150.19 183.86-2.7148-0.0117 0.78906-1.9727 2.7188 0.0234-0.79297 1.9609\" /><path d=\"m145.1 182.48 0.58985-1.4922 2.3945 4e-3 -0.60157 1.5039-2.3828-0.0156\" /><path d=\"m144.98 181.11-1.9219-0.0156 0.44532-1.125c0.64062 0 1.2852-0.0234 1.9336 0l-0.45703 1.1406\" /><path d=\"m152.06 187.35c-0.95703 0.0234-1.918 0.0391-2.8789 0.043l0.9375-2.3164 2.8633-0.0117-0.92187 2.2852\" /><path d=\"m150.98 190.01-2.8711 0.0391-0.0156-8e-3 0.92968-2.3164 2.8945-0.043-0.9375 2.3281\" /><path d=\"m136.37 185.81 0.31641-0.80078 1.1055-0.0391-0.32422 0.82421-1.0977 0.0156\" /><path d=\"m147.04 192.68 0.92578-2.3086 2.875-0.0352-0.91797 2.3125-2.8828 0.0312\" /><path d=\"m139.59 187.47-1.457-0.0195 0.38281-0.9375c0.48828 0.0156 0.97265-8e-3 1.4609 0.0234l-0.38672 0.93359\" /><path d=\"m146.91 191.97-2.7148-0.0195 0.78125-1.9609 2.7226 0.0234-0.78906 1.957\" /><path d=\"m144.2 190.63-2.3711-8e-3 -0.0195-8e-3 0.60547-1.4883 2.3906 4e-3 -0.60547 1.5\" /><path d=\"m141.69 189.26-1.918-0.0195 0.44141-1.125c0.64843-8e-3 1.3008-4e-3 1.9492 8e-3l-0.47266 1.1367\" /><path d=\"m148.84 195.33-0.0117 0.0273-2.875 0.0352 0.94141-2.3711 2.8906-0.0312-0.94532 2.3398\" /><path d=\"m147.76 198-2.8828 0.0703-0.0195-8e-3 0.95703-2.3477 2.8711-0.0273-0.92578 2.3125\" /><path d=\"m134.17 193.94c-0.36328-0.0117-0.72656 0.0234-1.0898 0l0.31641-0.77344c0.37109-0.0312 0.74219-0.0234 1.1172-0.0391l-0.34375 0.8125\" /><path d=\"m146.61 200.84c-0.96094-0.0234-1.918-0.0312-2.8828 0.0469l1.0039-2.4922 2.8945-0.0508-1.0156 2.4961\" /><path d=\"m136.31 195.62-1.4688 8e-3 0.36328-0.93359c0.4961 0 0.98438-0.0156 1.4805-4e-3l-0.375 0.92969\" /><path d=\"m143.65 200.04-2.7031-0.03906 0.79297-1.957 2.7031 0.0273-0.79297 1.9688\" /><path d=\"m138.57 198.67 0.60546-1.5078 2.3789 0.0156-0.60547 1.5117-2.3789-0.0195\" /><path d=\"m164.05 188.08c-1.0039-1.1445-2.3984-1.957-3.9414-2.4688l-2.4141 5.9727c1.5391 0.56641 2.8984 1.3438 3.9922 2.3398zm-3.1328 7.793c-1.0117-1.0898-2.4609-1.8633-3.9844-2.4062l-2.4531 6.1016c1.4961 0.58984 2.8984 1.2891 4.0391 2.2266zm6.2031-8.4883-7.668 18.977c-1.9883-2.7109-5.4453-4.4219-8.918-5.0703-1.1953-0.21875-2.3945-0.38281-3.5898-0.42969l1.0039-2.4688c1.5312 0.043 3.0664 0.22266 4.5977 0.60547l2.4766-6.1367c-1.5703-0.3789-3.1367-0.42578-4.6992-0.33984l0.80469-2.0156c1.5469-0.0312 3.0977 0.0664 4.6484 0.49218l2.3906-5.9102c-1.5664-0.30469-3.1328-0.41407-4.6914-0.35938l1.0703-2.6719c3.5547-0.0156 7.668 0.97656 10.582 3.3359 0.73828 0.58594 1.418 1.2344 1.9922 1.9922\" fill-rule=\"evenodd\" /></g></g> "

function windows(cx: number, cy: number, s: number): string {
  return icon(cx, cy, s, 'windows 98', `<g fill="#B8B3A7" transform="translate(-32 -27.7) scale(0.0593)">${WINDOWS}</g>`)
}

// AOL: the real wordmark, from the Simple Icons set (CC0). It is wider than tall, so it is scaled to the icon's width.
const AOL = 'M13.07 9.334c2.526 0 3.74 1.997 3.74 3.706 0 1.709-1.214 3.706-3.74 3.706-2.527 0-3.74-1.997-3.74-3.706 0-1.709 1.213-3.706 3.74-3.706m0 5.465c.9 0 1.663-.741 1.663-1.759 0-1.018-.763-1.759-1.663-1.759s-1.664.741-1.664 1.759c0 1.018.764 1.76 1.664 1.76m4.913-7.546h2.104v9.298h-2.104zm4.618 6.567a1.398 1.398 0 1 0 .002 2.796 1.398 1.398 0 0 0-.002-2.796M5.536 7.254H3.662L0 16.55h2.482l.49-1.343h3.23l.452 1.343H9.16zm-1.91 6.068L4.6 10.08l.974 3.242H3.626z'

function aol(cx: number, cy: number, s: number): string {
  return icon(cx, cy, s, 'aol', `<path transform="translate(-36 -36) scale(3)" fill="#F3EFE4" d="${AOL}"/>`)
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
