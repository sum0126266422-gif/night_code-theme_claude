// The living part of the night: an aurora whose curtains sway and ripple,
// snow drifting down at three depths, a press on the sky that spreads like
// water, and a message box whose rim lights up as the pointer comes near.
// Plays over the SVG in scene.ts.
import {
  abs, atan, buffer, clamp, composer, dot, exp, floor, fract, length, max, min, mix, normalize, picture, pointers,
  shader, shapes, sin, size, sqrt, smoothstep, step, still, time, values, vec2, vec3, vec4,
} from 'claude-code/shader'
import type { Buffer } from 'claude-code/shader'

// ---- noise --------------------------------------------------------------------

function hash(p: number): number {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453)
}

function noise(p: number): number {
  const i = vec2(floor(p))
  const f = vec2(fract(p))
  const u = vec2(f * f * (3 - 2 * f))
  const a = hash(i)
  const b = hash(vec2(i + vec2(1, 0)))
  const c = hash(vec2(i + vec2(0, 1)))
  const d = hash(vec2(i + vec2(1, 1)))

  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y)
}

function fbm5(start: number): number {
  let p = vec2(start)
  let v = 0
  let amp = 0.5
  for (let o = 0; o < 5; o++) {
    v += amp * noise(p)
    p = vec2(p * 2.03 + vec2(1.7, 9.2))
    amp *= 0.5
  }

  return v
}

function fbm(start: number): number {
  let p = vec2(start)
  let v = 0
  let amp = 0.5
  for (let o = 0; o < 4; o++) {
    v += amp * noise(p)
    p = vec2(p * 2.03 + vec2(1.7, 9.2))
    amp *= 0.5
  }

  return v
}

// ---- aurora ---------------------------------------------------------------------

// One curtain: a lower edge that ripples like a ribbon in the wind, rays
// running up from it that slide steadily sideways, and brighter patches that
// drift along it. Every motion is slow enough never to flicker.
function curtain(x: number, y: number, lift: number, seed: number): number {
  const t = time
  const ribbon = 0.11 * (fbm(vec2(x * 0.9 + t * 0.045 + seed, seed + t * 0.02)) - 0.5) + 0.04 * sin(x * 1.8 + t * 0.22 + seed) + 0.018 * sin(x * 4.3 - t * 0.37 + seed * 2)
  const edge = 0.6 + lift + ribbon
  const d = y - edge
  const warp = fbm(vec2(x * 2.2 + seed, t * 0.09)) * 3
  const rays = smoothstep(0.3, 0.84, fbm5(vec2(x * 15 + warp - t * 0.55, t * 0.12 + seed)))
  const above = exp(-clamp(d, 0, 4) / 0.17)
  const below = exp(clamp(d / 0.012, -30, 0))
  const profile = mix(below, above, step(0, d))
  const patches = smoothstep(0.26, 0.74, fbm(vec2(x * 0.55 - t * 0.035 + seed, 3 + seed + t * 0.015)))
  const swell = 0.85 + 0.15 * sin(t * 0.3 + seed * 3)

  return profile * (0.22 + 0.78 * rays) * (0.3 + 0.7 * patches) * swell
}

const sky: Buffer = buffer({ scale: 0.5, float: 16, filter: 'linear' }, p => {
  const x = p.point.x / max(size.y, 1)
  const y = p.uv.y
  const near = curtain(x, y, 0, 0)
  const far = curtain(x * 1.3 + 4, y, 0.11, 7.3) * 0.45
  const rise = clamp((y - 0.6) * 4.5, 0, 1)
  const green = vec3(0.16, 1, 0.6)
  const violet = vec3(0.58, 0.32, 1)
  const color = vec3(mix(green, violet, smoothstep(0.1, 0.85, rise)) * near + mix(green, violet, 0.6) * far)

  return vec4(color.x, color.y, color.z, 1)
})

// The comet is soft light, so it is worked out at half resolution.
const cometSky: Buffer = buffer({ scale: 0.5, float: 16, filter: 'linear' }, p => {
  const c = vec3(cometColor(p.point))

  return vec4(c.x, c.y, c.z, 1)
})

// ---- the message box and the pointer -------------------------------------------

// How far a point is outside a rounded box (negative inside), in points.
function boxDistance(point: number, low: number, high: number, radius: number): number {
  const center = vec2((low + high) * 0.5)
  const half = vec2((high - low) * 0.5)
  const q = vec2(abs(point - center) - half + radius)
  const outside = length(vec2(max(q, 0)))

  return outside + min(max(q.x, q.y), 0) - radius
}

// ---- what shows -----------------------------------------------------------------

// Shooting stars: two streams on their own clocks, so one crosses the sky
// every two or three seconds, each a thin streak with a bright head.
function meteor(point: number, period: number, offset: number, seed: number, speed: number, tail: number): number {
  const t = time + offset
  const k = floor(t / period)
  const phase = t - k * period
  const life = 0.85
  const h1 = fract(sin(k * 91.7 + seed) * 43758.5453)
  const h2 = fract(sin(k * 47.3 + seed * 1.7) * 43758.5453)
  const h3 = fract(sin(k * 13.1 + seed * 2.3) * 43758.5453)
  const from = vec2((0.1 + 0.8 * h1) * size.x, (0.62 + 0.33 * h2) * size.y)
  const dir = vec2(normalize(vec2(-0.9 + 1.8 * step(0.5, h3), -0.3 - 0.35 * h2)))
  const head = vec2(from + dir * phase * speed)
  const rel = vec2(point - head)
  const along = clamp(-dot(rel, dir), 0, tail)
  const closest = vec2(head - dir * along)
  const d = length(vec2(point - closest))
  const fadeIn = smoothstep(0, 0.1, phase)
  const fadeOut = 1 - smoothstep(life * 0.5, life, phase)

  return exp(-d * d / 1.5) * (1 - along / tail) * fadeIn * fadeOut * step(phase, life)
}

// A comet crossing slowly, every few minutes: a bright nucleus in a soft coma,
// a straight blue ion tail and a curved, warmer dust tail, both pointing back.
const COMET_PERIOD = 170 // seconds between comets
const COMET_CROSSING = 95 // seconds to cross the sky

function cometColor(point: number): number {
  const t = time + 40
  const phase = t - floor(t / COMET_PERIOD) * COMET_PERIOD
  const p = clamp(phase / COMET_CROSSING, 0, 1)
  const visible = step(phase, COMET_CROSSING) * smoothstep(0, 0.08, p) * (1 - smoothstep(0.9, 1, p))
  const head = vec2((-0.08 + 1.16 * p) * size.x, (0.9 - 0.2 * p + 0.06 * sin(p * 3.1416)) * size.y)
  const dir = vec2(normalize(vec2(1.16 * size.x, -0.2 * size.y)))
  const rel = vec2(point - head)
  const back = dot(rel, vec2(-dir.x, -dir.y))
  const side = dot(rel, vec2(-dir.y, dir.x))
  const behind = step(0, back)
  const r2 = dot(rel, rel)
  const core = exp(-r2 / 10) * 1.3 + exp(-sqrt(r2) / 18) * 0.28
  const ionWidth = 2 + back * 0.025
  const ion = exp(-(side * side) / (2 * ionWidth * ionWidth)) * exp(-back / 300) * behind * 0.55
  const bend = side - back * back * 0.0011
  const dustWidth = 4 + back * 0.07
  const dust = exp(-(bend * bend) / (2 * dustWidth * dustWidth)) * exp(-back / 200) * behind * 0.4
  const rgb = vec3(vec3(0.92, 0.96, 1) * core + vec3(0.45, 0.72, 1) * ion + vec3(1, 0.86, 0.62) * dust)

  return vec3(rgb * visible * (1 - still))
}

// A press sends out two rings, as a drop does on still water: a strong
// leading ring, and a weaker one following close behind it.
const RIPPLE_SPEED = 360 // points a second
const RIPPLE_WIDTH = 16 // points
const RIPPLE_GAP = 38 // points between the two rings


// Set by the hooks module (eased by the app): 1 while Claude works.
const state = values({ working: [0, 1] })

const view = picture(p => {
  let light = 0
  let shade = 0
  let rim = 0

  // The message box, in points (composer: left, bottom, right, top, 0 to 1).
  const low = vec2(composer.x * size.x, composer.y * size.y)
  const high = vec2(composer.z * size.x, composer.w * size.y)
  const hasBox = step(1, high.x - low.x) * step(1, high.y - low.y)
  const edge = boxDistance(p.point, low, high, 18)
  const outline = exp(-abs(edge) / 5) * step(-2, edge)

  for (const ptr of pointers) {
    const d = vec2(p.point - ptr.at)
    const dist = length(d)

    // A press anywhere, the sidebar and the chat included, sends rings out like water.
    const age = ptr.age
    const isSplash = ptr.down * step(age, 1)
    const fade = (1 - age) * (1 - age) * isSplash
    const lead = (dist - age * RIPPLE_SPEED) / RIPPLE_WIDTH
    const follow = (dist - age * RIPPLE_SPEED + RIPPLE_GAP) / RIPPLE_WIDTH
    // Each ring's slope: lit on its inner face, shadowed on its outer one.
    const slope = (-2 * lead * exp(-lead * lead) - 1.1 * follow * exp(-follow * follow)) * fade
    light += max(slope, 0) * 0.14
    shade += max(-slope, 0) * 0.19

    // Near the message box its rim lights up, brightest where the pointer is.
    const there = clamp(1 - ptr.gone, 0, 1)
    const reach = 1 - smoothstep(0, 240, boxDistance(ptr.at, low, high, 18))
    const spot = exp(-dot(d, d) / (300 * 300))
    rim = max(rim, outline * there * reach * (0.18 + 0.82 * spot))
  }

  // The aurora hangs behind the peaks: gone low down, where the ranges are.
  const curtainLight = vec3(sky.sample(p.uv).rgb)
  const aurora = vec3(curtainLight * 0.6 * smoothstep(0.2, 0.38, p.uv.y))
  // Its light falls on the snow below: a faint, broad tint over the ranges.
  const above = vec3(sky.sample(vec2(p.uv.x, 0.62), 3).rgb)
  const reflected = vec3(above * 0.22 * (1 - smoothstep(0.12, 0.34, p.uv.y)))
  const tint = vec3(mix(vec3(0.35, 0.92, 1), vec3(0.68, 0.5, 1), clamp((p.point.x - low.x) / max(high.x - low.x, 1), 0, 1)))
  const glow = vec3(tint * rim * hasBox * (1 - still) * 0.95)

  // While Claude works: two lights chase each other around the message box's
  // rim, trailing tails, in colours that drift with the aurora; around the box
  // a soft halo breathes.
  const centre = vec2((low + high) * 0.5)
  const halfBox = vec2(max(vec2((high - low) * 0.5), 1))
  const rel = vec2((p.point - centre) / halfBox)
  const around = atan(rel.y, rel.x) / 6.2832 + 0.5 // 0 to 1 around the box
  const head = fract(time * 0.36)
  const behind1 = fract(head - around)
  const behind2 = fract(head + 0.5 - around)
  const tails = exp(-behind1 * 9) + exp(-behind2 * 9)
  const hue = fract(around * 0.5 + time * 0.05)
  const chase = vec3(mix(mix(vec3(0.3, 1, 0.7), vec3(0.35, 0.8, 1), smoothstep(0, 0.5, hue)), vec3(0.72, 0.5, 1), smoothstep(0.5, 1, hue)))
  const halo = exp(-max(edge, 0) / 16) * step(-2, edge)
  const breathe = 0.5 + 0.5 * sin(time * 1.9)
  const thinking = vec3(chase * (outline * (0.22 + 1.25 * tails) + halo * (0.06 + 0.07 * breathe)) * state.working * hasBox * (1 - still))
  const shooting = (meteor(p.point, 4.6, 0, 1.3, 860, 180) + meteor(p.point, 6.1, 2.3, 4.1, 720, 150)) * (1 - still)
  const cometLight = vec3(cometSky.sample(p.uv).rgb)

  // A whisper of noise breaks up banding in the dark gradients.
  const grain = (hash(vec2(p.pixel + vec2(fract(time * 7.3) * 97, 0))) - 0.5) / 255
  const rgb = vec3(aurora + reflected + cometLight + glow + thinking + vec3(0.75, 0.9, 1) * light + vec3(0.85, 0.93, 1) * shooting + grain)
  const dark = clamp(shade, 0, 0.5)

  // Premultiplied over the scene: light added, and the swell's far side darkened.
  return vec4(rgb.x, rgb.y, rgb.z, dark)
})

// Snow in one pass: 520 small flakes at three depths, and 46 big, soft ones
// drifting past close to the eye, faster and swaying wider.
const snow = shapes(
  { count: 1, instances: 566, cover: 1, draw: 'points', blend: 'over' },
  (_vertex, i) => {
    const near = step(520, i)
    const h1 = fract(sin(i * 12.9898) * 43758.5453)
    const h2 = fract(sin(i * 78.233) * 43758.5453)
    const h3 = fract(sin(i * 37.719) * 43758.5453)
    const h4 = fract(sin(i * 91.17) * 43758.5453)
    const depth = floor(h3 * 3) / 2
    const speed = mix(0.012 + 0.022 * depth, 0.045 + 0.03 * h3, near)
    const y = 1.15 - 2.3 * fract(h2 + time * speed)
    const sway = mix(0.025, 0.06, near)
    const x = h1 * 2.3 - 1.15 + sway * sin(time * (0.25 + h4 * 0.4) + h1 * 20)
    const alpha = mix(0.18 + 0.42 * depth, 0.16 + 0.18 * h3, near) * (1 - still)
    const size = mix(1.6 + 2.6 * depth, 6 + 7 * h3, near)

    return { at: vec2(x, y), size, a: vec4(alpha, near, 0, 0) }
  },
  spot => {
    const d = vec2(spot.coord - vec2(0.5, 0.5))
    const r = dot(d, d) * 4
    // Small flakes crisp, the near ones out of focus.
    const m = mix(smoothstep(0.5, 0.08, r), smoothstep(1, 0, r), spot.a.y) * spot.a.x
    const white = vec3(vec3(0.9, 0.95, 1) * m)

    return vec4(white.x, white.y, white.z, m)
  },
)

export default shader({ fps: 60, passes: [sky, cometSky, view, snow] })
