import { fract, picture, shader, still, size, time, vec3, vec4 } from 'claude-code/shader'

// TEMPORARY DIAGNOSTIC (0.5.1). Left margin, three bands:
//   x 0.00-0.04: white bars that depend only on uv.y        -> do we get vertical variation?
//   x 0.04-0.08: white bars that scroll down with time       -> does time advance?
//   x 0.08-0.12: solid green when `still` is 1, solid red when 0 -> is Reduce Motion on?
// Right margin: pink bar at the top that grows with size.y/1000 and a cyan bar that grows with size.x/2000.
const diag = picture(p => {
  const x = p.uv.x
  const y = p.uv.y
  const bars = fract(y * 8) < 0.5 ? 1 : 0
  const moving = fract(y * 8 - time * 0.5) < 0.5 ? 1 : 0
  const left = x < 0.04 ? bars : x < 0.08 ? moving : 0
  const stillBand = x >= 0.08 && x < 0.12
  const r = stillBand ? (still > 0.5 ? 0 : 1) : left
  const g = stillBand ? (still > 0.5 ? 1 : 0) : left
  const b = stillBand ? 0 : left
  const inLeft = x < 0.12 ? 1 : 0

  const rightPink = x > 0.9 && x < 0.95 && y > 1 - size.y / 1000 * 0.5 ? 1 : 0
  const rightCyan = x > 0.95 && y > 1 - size.x / 2000 * 0.5 ? 1 : 0
  const a = inLeft + rightPink + rightCyan > 0 ? 1 : 0

  const rgb = rightPink > 0 ? vec3(1, 0.2, 0.6) : rightCyan > 0 ? vec3(0, 1, 1) : vec3(r, g, b)

  return vec4(rgb * a, a)
})

export default shader({ fps: 30, passes: [diag] })
