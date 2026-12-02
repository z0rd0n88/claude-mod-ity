import { dot, fract, floor, max, mod, picture, shader, sin, still, size, time, vec3, vec4 } from 'claude-code/shader'

// Matrix rain on the GPU: the backdrop's Svg is drawn as a still, so the fall has to be a shader. Columns of
// pseudo-random glyph blocks fall down both margins at their own speeds, a bright head with a trail that fades
// upward. Margin and column pitch match the Svg's 1600-wide layout: 12 columns left, 13 right, 16 units apart.
const hash = (a: number, b: number) => fract(sin(dot(vec3(a, b, 0), vec3(12.9898, 78.233, 37.719))) * 43758.5453)

const LENGTH = 24
const PITCH = 0.01

const rain = picture(p => {
  // Reduce Motion freezes the fall
  const t = time * (1 - still)
  const x = p.uv.x
  const inMargin = size.x > 1100 && (x < 0.12 || (x > 0.875 && x < 1))
  const cx = x / PITCH
  const col = floor(cx)
  const cell = max(size.x * PITCH, 1)
  const yd = (1 - p.uv.y) * size.y
  const row = floor(yd / cell)
  const rows = size.y / cell

  const speed = 3 + hash(col, 1) * 5
  const total = rows + LENGTH
  const head = mod(t * speed + hash(col, 2) * total, total)
  const d = head - row
  const live = d >= 0 && d < LENGTH && inMargin

  // Each cell shows a 4x6 block of lit and unlit dots that reshuffles a couple of times a second
  const fx = fract(cx)
  const fy = fract(yd / cell)
  const swap = floor(t * 2 + hash(col, row) * 8)
  const dotOn = hash(floor(fx * 4) + hash(col, row) * 91 + swap * 7, floor(fy * 6) + swap)
  const inside = fx > 0.12 && fx < 0.88 && fy > 0.1 && fy < 0.9
  const lit = live && inside && dotOn > 0.5

  const fade = 1 - d / LENGTH
  const isHead = d < 1
  const alpha = lit ? (isHead ? 0.9 : 0.05 + 0.5 * fade * fade) : 0
  const color = isHead ? vec3(0.953, 0.937, 0.894) : vec3(0.204, 0.827, 0.6)

  return vec4(color * alpha, alpha)
})

export default shader({ fps: 30, passes: [rain] })
