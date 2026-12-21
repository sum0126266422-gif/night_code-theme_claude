// Clawd, Claude's pixel creature, living on the message box in a winter hat.
// Drawn in the style of Claude's own mascot: our own pixels and our own
// animation, not the app's art or sounds.
//
// It runs on the surface over the whole chat pane, so it answers the pointer
// at once and can be carried anywhere. It has a little world of its own:
// gravity, friction, walls, and a floor along the top of the message box.
// - Grab it and it spreads its arms and legs; drag it about; let go mid-swing
//   and it flies, trailing dotted lines, bounces off the walls and lands in a
//   puff of dust. A hard knock leaves it dizzy.
// - Drop it from high up and it opens a parachute, eyes shut, and drifts down.
// - Leave it at the far side, or let it land far from home, and it straps on
//   two jets and flies back to its spot by the message box.
// - A click without a drag makes it hop with a heart; it waves when the
//   pointer comes near, wanders, dances now and then, and types on a laptop
//   while Claude works. Each moment posts a sound name to the hooks module.
import type { ClientPointerEvent, ClientSurface } from 'claude-code'

type Props = { working: boolean; columns: number; rows: number }

type Dot = { x: number; y: number; age: number }
type Puff = { x: number; y: number; vx: number; life: number }

type State = {
  tick: number
  mode: 'free' | 'held' | 'rocket'
  x: number // centre, in pixels
  y: number // feet above the floor, in pixels
  vx: number
  vy: number
  dir: -1 | 1
  targetX: number
  nextWander: number
  nextDance: number
  danceUntil: number
  squash: number
  dizzyUntil: number
  blinkUntil: number
  heartAt: number
  pointerX: number // in pixels, -1 when away
  pointerY: number // in pixels above the floor
  overClawd: boolean // the pointer rests on Clawd
  waveAt: number
  grabDX: number
  grabDY: number
  downX: number
  downY: number
  chute: boolean
  rocketAt: number // tick to call the jets, or -1
  rocketT: number
  fromX: number
  fromY: number
  trail: Dot[]
  dust: Puff[]
}

// The world steps in units of 50 ms, worked out 30 times a second; a frame is
// redrawn only when its pixels change.
const TICK_MS = 33
const DT = TICK_MS / 50
const GRAVITY = 0.36
const HOP = 2.7
const BOARD = 10 // ticks to strap on the jets
const FLIGHT = 48 // ticks of flight home

const INK: Record<string, string> = {
  L: '#eda587', // lit orange
  O: '#d97757', // orange
  D: '#b25d3d', // shade
  E: '#1b1512', // eyes
  h: '#3f72d6', // hat
  s: '#a8c6ff', // hat band
  p: '#f4f8ff', // pompom, logo
  k: '#ff7a9a', // heart
  m: '#c9d2e0', // laptop lid
  n: '#8e9ab0', // lid edge
  y: '#ffd866', // dizzy stars
  r: '#e5584f', // canopy stripe
  c: '#f6eadb', // canopy cream
  q: '#c8ccd4', // parachute lines
  j: '#9aa6b8', // jets
  J: '#6f7b8f', // jet shade
  f: '#ff9f3a', // flame
  F: '#fff1a6', // flame core
  t: 'rgba(200,214,235,0.55)', // trail dots
  u: 'rgba(170,186,210,0.6)', // dust
  z: 'rgba(0,0,0,0.3)', // shadow
}
const HEART = ['.k.k.', 'kkkkk', '.kkk.', '..k..']



// What the clock needs between redraws: the latest props, the live state,
// and the last frame drawn (with a key to tell when the pixels change).
let isWorking = false
let live: State | undefined
let shown: { key: string; pixels: Map<number, string> } = { key: '', pixels: new Map() }
let W = 72
let H = 44
let lastMove = { x: 0, y: 0, at: 0, vx: 0, vy: 0 }

const home = () => W - 16
const xMin = () => 8
const xMax = () => W - 9
const yMax = () => Math.max(10, H - 14)
const ease = (p: number) => (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2)

function fresh(): State {
  return {
    tick: 0, mode: 'free', x: home(), y: 0, vx: 0, vy: 0, dir: -1, targetX: home(),
    nextWander: 200, nextDance: 900, danceUntil: -1, squash: 0, dizzyUntil: -1, blinkUntil: -1,
    heartAt: -99, pointerX: -1, pointerY: 0, overClawd: false, waveAt: -999, grabDX: 0, grabDY: 0, downX: 0, downY: 0,
    chute: false, rocketAt: -1, rocketT: 0, fromX: 0, fromY: 0, trail: [], dust: [],
  }
}

function launch(n: State, sounds: string[]): void {
  n.mode = 'rocket'
  n.rocketT = 0
  n.fromX = n.x
  n.fromY = n.y
  n.chute = false
  n.vx = 0
  n.vy = 0
  n.rocketAt = -1
  sounds.push('rocket')
}

function kickDust(n: State, strength: number): void {
  const count = strength > 3 ? 3 : 2
  for (let i = 0; i < count; i++) {
    n.dust.push({ x: n.x - 6 - i * 2, y: 0, vx: -0.35 - i * 0.15, life: 12 + i * 3 })
    n.dust.push({ x: n.x + 6 + i * 2, y: 0, vx: 0.35 + i * 0.15, life: 12 + i * 3 })
  }
}

// One step of the world. Returns the next state and any sounds it made.
function step(s: State): { next: State; sounds: string[] } {
  const sounds: string[] = []
  const n: State = { ...s, tick: s.tick + DT }
  const t = n.tick
  const crossed = (every: number) => Math.floor(t / every) !== Math.floor(s.tick / every)

  // Particles age whatever else happens.
  n.trail = s.trail.map(d => ({ ...d, age: d.age + DT })).filter(d => d.age < 15)
  n.dust = s.dust.map(p => ({ ...p, x: p.x + p.vx * DT, y: p.y + 0.12 * DT, life: p.life - DT })).filter(p => p.life > 0)

  if (t > n.blinkUntil + 30 && Math.random() < 0.02 * DT) n.blinkUntil = t + 2
  if (n.squash > 0) n.squash = Math.max(0, n.squash - DT)
  if (n.mode === 'held') return { next: n, sounds }

  // Flying home on the jets: strap them on, then an arc back to the message box.
  if (n.mode === 'rocket') {
    n.rocketT += DT
    const k = n.rocketT
    if (k <= BOARD) {
      n.y = n.fromY + Math.min(8, k)
    } else if (k <= BOARD + FLIGHT) {
      const p = ease((k - BOARD) / FLIGHT)
      const startY = n.fromY + 8
      const arc = Math.min(yMax() - 8, 26 + Math.abs(home() - n.fromX) * 0.12)
      n.x = n.fromX + (home() - n.fromX) * p
      n.y = startY + (8 - startY) * p + Math.sin(Math.PI * p) * arc
      n.dir = home() >= n.fromX ? 1 : -1
    } else {
      n.mode = 'free'
      n.vy = 0.6
      n.targetX = n.x
    }
    if (k > 2 && crossed(1)) n.trail = [...n.trail, { x: n.x, y: n.y, age: 0 }]
    return { next: n, sounds }
  }

  const onGround = n.y === 0 && n.vy === 0
  const dizzy = t < n.dizzyUntil
  const dancing = t < n.danceUntil
  const near = n.pointerX >= 0

  if (onGround && n.rocketAt >= 0 && t >= n.rocketAt && !dizzy) launch(n, sounds)
  if (n.mode !== 'free') return { next: n, sounds }

  // Wandering near home, and the odd dance, when nothing else is going on.
  if (onGround && !isWorking && !near && !dizzy && !dancing && Math.abs(n.vx) < 0.05 && n.rocketAt < 0) {
    if (t > n.nextDance) {
      n.danceUntil = t + 48
      n.nextDance = t + 700 + Math.floor(Math.random() * 900)
      sounds.push('dance')
    } else if (t > n.nextWander) {
      n.targetX = Math.max(xMin() + 2, home() - 46 + Math.random() * 52)
      n.nextWander = t + 160 + Math.floor(Math.random() * 260)
    }
  }
  if (isWorking || dizzy || dancing || n.rocketAt >= 0) n.targetX = n.x

  // Walking: toward the target, a small bounce every few steps.
  const gap = n.targetX - n.x
  if (onGround && Math.abs(gap) > 0.4 && n.squash === 0 && Math.abs(n.vx) < 0.05) {
    n.dir = gap > 0 ? 1 : -1
    n.x += Math.sign(gap) * Math.min(0.32 * DT, Math.abs(gap))
    if (crossed(7)) n.vy = 0.9
  } else if (near && onGround) {
    n.dir = n.pointerX >= n.x ? 1 : -1
  }

  // Flight: gravity, the parachute, walls, ceiling, floor.
  if (n.y > 0 || n.vy !== 0 || n.vx !== 0) {
    n.vy -= GRAVITY * DT
    if (!n.chute && n.vy < -1.2 && n.y > 24) {
      n.chute = true
      sounds.push('chute')
    }
    if (n.chute) {
      n.vy = Math.max(n.vy, -0.5)
      n.vx *= Math.pow(0.9, DT)
      n.x += Math.sin(t * 0.12) * 0.14 * DT
    }
    n.x += n.vx * DT
    n.y += n.vy * DT
    // A fast flight leaves dotted lines behind.
    if (!n.chute && Math.hypot(n.vx, n.vy) > 1.8 && crossed(1)) n.trail = [...n.trail, { x: n.x, y: n.y, age: 0 }]
    if (n.x < xMin() || n.x > xMax()) {
      const hard = Math.abs(n.vx) > 3.4
      n.x = n.x < xMin() ? xMin() : xMax()
      n.vx = -n.vx * 0.45
      n.squash = 2
      sounds.push(hard ? 'bonk' : 'land')
      if (hard) n.dizzyUntil = t + 34
    }
    if (n.y > yMax()) {
      n.y = yMax()
      n.vy = -Math.abs(n.vy) * 0.3
    }
    if (n.y <= 0) {
      const impact = -n.vy
      n.y = 0
      if (n.chute) {
        n.chute = false
        n.vy = 0
        n.squash = 2
        kickDust(n, 1)
        sounds.push('land')
      } else if (impact > 2.1) {
        n.vy = impact * 0.36
        n.squash = 3
        kickDust(n, impact)
        sounds.push('land')
        if (impact > 5.2) {
          n.dizzyUntil = t + 34
          sounds.push('bonk')
        }
      } else {
        if (impact > 0.9) n.squash = 2
        n.vy = 0
      }
      n.vx *= 0.55
    }
    if (n.y === 0 && n.vy === 0) {
      n.vx *= Math.pow(0.7, DT)
      if (Math.abs(n.vx) < 0.12) n.vx = 0
      if (n.vx === 0) {
        // Settled: far from home, the jets come; near it, Clawd walks back.
        const away = Math.abs(n.x - home())
        if (away > W * 0.3 && n.rocketAt < 0) n.rocketAt = t + 22
        else n.targetX = away > 3 ? home() : n.x
      }
    }
  }

  return { next: n, sounds }
}

// Everything Clawd draws, as pixels over the whole region (x across, y down).
function draw(s: State, still: boolean): Map<number, string> {
  const px = new Map<number, string>()
  const put = (x: number, y: number, ch: string) => {
    const xi = Math.round(x)
    const yi = Math.round(y)
    if (xi >= 0 && xi < W && yi >= 0 && yi < H) px.set(yi * W + xi, ch)
  }
  const floor = H - 1

  const t = s.tick
  const held = s.mode === 'held'
  const riding = s.mode === 'rocket'
  const dizzy = t < s.dizzyUntil && !held && !riding
  const dancing = t < s.danceUntil && !held && !riding && !still
  const lift = Math.round(s.y)
  const stretched = !still && !riding && !s.chute && !held && s.vy > 1.2
  const squashed = !still && s.squash > 0 && !held && !riding
  const sway = dancing ? (Math.floor(t) % 8 < 4 ? -1 : 1) : 0
  const left = Math.round(s.x) - 5 + sway
  const at = (dx: number, up: number, ch: string) => put(left + dx, floor - lift - up, ch)

  // Dotted trails: two lines, from where the feet (or the jets) were.
  if (!still) {
    s.trail.forEach(d => {
      // Every other sample, so the lines read as dots; older dots fall away first.
      if (Math.floor(d.age) % 2 === 1 || d.age > 13) return
      const y = floor - Math.round(d.y)
      const spread = riding ? 7 : 3
      put(d.x - spread, y, 't')
      put(d.x + spread, y, 't')
    })
    for (const p of s.dust) {
      if (Math.floor(p.life) % 3 !== 0) put(p.x, floor - p.y, 'u')
    }
  }

  // Shadow on the floor while just above it.
  if (lift > 0 && lift <= 14) {
    const half = Math.max(1, 5 - Math.floor(lift / 3))
    for (let dx = -half; dx < half; dx++) put(Math.round(s.x) + dx, floor, 'z')
  }

  const legs = riding ? 1 : stretched ? 3 : squashed ? 1 : 2
  const bodyH = squashed ? 4 : 5
  const wide = squashed ? 1 : 0
  const typing = isWorking && lift === 0 && !held && !dizzy && !dancing && !riding

  // Legs: splayed and kicking while held, stepping in the dance, else standing.
  if (held) {
    const k = !still && Math.floor(t) % 6 < 3 ? 1 : 0
    at(0, 1, 'D')
    at(-1, 0 + k, 'D')
    at(3, 1, 'D')
    at(3, 0, 'D')
    at(6, 1, 'D')
    at(6, 0, 'D')
    at(9, 1, 'D')
    at(10, 1 - k, 'D')
  } else {
    ;[1, 3, 6, 8].forEach((lx, i) => {
      let len = legs
      if (dancing) len = (i % 2 === 0) === Math.floor(t) % 8 < 4 ? 2 : 1
      for (let up = legs - len; up < legs; up++) at(lx, up, 'D')
    })
  }

  // Body.
  for (let up = 0; up < bodyH; up++) {
    const ch = up === 0 ? 'D' : up === bodyH - 1 ? 'L' : 'O'
    for (let dx = -wide; dx <= 9 + wide; dx++) at(dx, legs + up, ch)
  }

  // Eyes: following the pointer; shut and calm under the parachute; crosses when dizzy.
  const look = still || held ? 0 : s.pointerX >= 0 ? (s.pointerX < s.x - 3 ? -1 : s.pointerX > s.x + 3 ? 1 : 0) : riding || Math.abs(s.targetX - s.x) > 0.4 ? s.dir : 0
  const blinking = t < s.blinkUntil
  for (const ex of [2, 7]) {
    if (dizzy) {
      at(ex - 1, legs + 2, 'E')
      at(ex + 1, legs + 2, 'E')
      at(ex, legs + 3, 'E')
      at(ex - 1, legs + 4, 'E')
      at(ex + 1, legs + 4, 'E')
    } else if (s.chute) {
      at(ex - 1, legs + 2, 'E')
      at(ex, legs + 3, 'E')
      at(ex + 1, legs + 2, 'E')
    } else if (held) {
      at(ex - 1, legs + 3, 'E')
      at(ex, legs + 2, 'E')
      at(ex + 1, legs + 3, 'E')
    } else {
      at(ex + look, legs + 2, 'E')
      if (!blinking && !squashed) at(ex + look, legs + 3, 'E')
    }
  }

  // Arms.
  const armY = legs + 1
  if (held || s.chute) {
    // Up and out: flailing when held, holding the lines under the parachute.
    const f = held && !still && Math.floor(t) % 6 < 3 ? 1 : 0
    at(-1, armY + 3, 'O')
    at(-2, armY + 4 + f, 'O')
    at(10, armY + 3, 'O')
    at(11, armY + 4 + (1 - f), 'O')
  } else if (typing) {
    const tap = Math.floor(t) % 6 < 3
    at(-1, armY + (tap ? 1 : 0), 'O')
    at(10, armY + (tap ? 0 : 1), 'O')
  } else if (dancing) {
    const up = Math.floor(t) % 8 < 4
    at(-1 - wide, armY + (up ? 2 : 0), 'O')
    at(-2 - wide, armY + (up ? 3 : 0), 'O')
    at(10 + wide, armY + (up ? 0 : 2), 'O')
    at(11 + wide, armY + (up ? 0 : 3), 'O')
  } else if (!riding) {
    at(-2 - wide, armY, 'O')
    at(-1 - wide, armY, 'O')
    if (s.pointerX >= 0 && !still && !dizzy) {
      const up = Math.floor(t) % 8 < 4
      at(10 + wide, armY + 2, 'O')
      at(11 + wide, armY + (up ? 4 : 3), 'O')
    } else {
      at(10 + wide, armY, 'O')
      at(11 + wide, armY, 'O')
    }
  }

  // Hat.
  const hat = legs + bodyH
  for (let dx = -wide; dx <= 9 + wide; dx++) at(dx, hat, 's')
  for (let dx = 1; dx <= 8; dx++) at(dx, hat + 1, 'h')
  for (let dx = 2; dx <= 7; dx++) at(dx, hat + 2, 'h')
  at(4, hat + 3, 'p')
  at(5, hat + 3, 'p')

  // Stars circling a dizzy head.
  if (dizzy && !still) {
    const orbit = [[-1, 5], [3, 6], [8, 6], [11, 5], [8, 4], [3, 4]]
    for (const k of [0, 3]) {
      const o = orbit[(Math.floor(t / 2) + k) % orbit.length] ?? [0, 0]
      at(o[0] ?? 0, hat + (o[1] ?? 0), 'y')
    }
  }

  // The parachute: a striped canopy and two lines down to the hands.
  if (s.chute) {
    const top = hat + 10
    const spans: [number, number, number][] = [[top, 2, 7], [top - 1, 0, 9], [top - 2, -2, 11], [top - 3, -3, 12]]
    for (const [up, from, to] of spans) {
      for (let dx = from; dx <= to; dx++) at(dx, up, Math.floor((dx + 4) / 3) % 2 === 0 ? 'r' : 'c')
    }
    for (let up = armY + 5; up < top - 3; up++) {
      at(-3, up, 'q')
      at(12, up, 'q')
    }
  }

  // Two jets strapped to the sides, flames flickering under them.
  if (riding) {
    for (const side of [-3, 11]) {
      for (let up = 1; up <= 5; up++) {
        at(side, legs + up, up === 1 ? 'J' : 'j')
        at(side + 1, legs + up, up === 1 ? 'J' : 'j')
      }
      const flying = s.rocketT > 2
      const len = flying ? 2 + (Math.floor(t * 7 + side) % 3) : 1
      for (let k = 0; k < len; k++) {
        at(side, legs - k, k === 0 ? 'F' : 'f')
        at(side + 1, legs - k, k === 0 ? 'F' : 'f')
      }
    }
  }

  // The laptop while Claude works.
  if (typing) {
    for (let dx = 1; dx <= 8; dx++) {
      at(dx, 0, 'n')
      at(dx, 1, 'm')
      at(dx, 2, 'm')
    }
    at(4, 1, 'p')
    at(5, 1, 'p')
  }

  // A heart rising after a click.
  const since = t - s.heartAt
  if (since >= 0 && since < 18 && !still) {
    const rise = Math.floor(since / 3)
    HEART.forEach((line, row) => {
      ;[...line].forEach((ch, col) => {
        if (ch !== '.') put(left + 9 + col, floor - lift - (hat + 9) + row - rise, ch)
      })
    })
  }

  return px
}

// Where the pointer is, in pixels: x across, and height above the floor.
function where(event: ClientPointerEvent): { px: number; py: number } {
  const fx = event.fine?.x ?? event.x + 0.5
  const fy = event.fine?.y ?? event.y + 0.5
  return { px: fx * 2, py: H - 1 - fy * 4 }
}

function isOnClawd(s: State, px: number, py: number): boolean {
  return px >= s.x - 7 && px <= s.x + 7 && py >= s.y - 1 && py <= s.y + 13
}

export default function Clawd(props: Props, surface: ClientSurface<State>) {
  const { Box } = surface.elements
  isWorking = props.working
  W = Math.max(40, Math.floor(props.columns) * 2)
  H = Math.max(40, Math.floor(props.rows) * 4)

  // Keep a new state, and redraw only if its pixels differ from the frame on screen.
  const commit = (next: State) => {
    live = next
    const pixels = draw(next, surface.isMotionReduced)
    let key = ''
    for (const [at, ch] of pixels) key += `${at}${ch}`
    if (key !== shown.key) {
      shown = { key, pixels }
      surface.setState(next)
    }
  }

  // After a reload of this module the surface still holds the last state.
  if (live === undefined && surface.state !== undefined) live = surface.state

  if (surface.state === undefined) {
    surface.every(TICK_MS, () => {
      const s = live
      if (s === undefined || !surface.isWindowFocused) return
      const { next, sounds } = step(s)
      const first = sounds[0]
      if (first !== undefined) surface.post({ sfx: first })
      commit(next)
    })

    surface.onPointer((event: ClientPointerEvent) => {
      const s = live
      if (s === undefined) return
      const { px, py } = where(event)
      const now = Date.now()

      if (event.type === 'down') {
        if (!isOnClawd(s, px, py)) return
        lastMove = { x: px, y: py, at: now, vx: 0, vy: 0 }
        commit({ ...s, mode: 'held', chute: false, rocketAt: -1, vx: 0, vy: 0, grabDX: s.x - px, grabDY: s.y - py, downX: px, downY: py, pointerX: px, pointerY: py, overClawd: true, trail: [] })
        surface.post({ sfx: 'grab' })
        return
      }

      if (event.type === 'move' && s.mode === 'held') {
        const x = Math.min(xMax(), Math.max(xMin(), px + s.grabDX))
        const y = Math.min(yMax(), Math.max(0, py + s.grabDY))
        const dt = Math.max(1, now - lastMove.at)
        const vx = ((px - lastMove.x) / dt) * 50
        const vy = ((py - lastMove.y) / dt) * 50
        lastMove = { x: px, y: py, at: now, vx: lastMove.vx * 0.4 + vx * 0.6, vy: lastMove.vy * 0.4 + vy * 0.6 }
        commit({ ...s, x, y, dir: vx >= 0 ? 1 : -1, pointerX: px, pointerY: py })
        return
      }

      if (event.type === 'up' && s.mode === 'held') {
        const moved = Math.hypot(px - s.downX, py - s.downY)
        if (moved < 1.5) {
          commit({ ...s, mode: 'free', vy: HOP, vx: 0, heartAt: s.tick })
          surface.post({ sfx: 'hop', then: 'heart' })
          return
        }
        // Left at the far side: straight onto the jets home.
        if (s.x <= xMin() + 8) {
          const n: State = { ...s, mode: 'free' }
          launch(n, [])
          commit(n)
          surface.post({ sfx: 'rocket' })
          return
        }
        const stale = Date.now() - lastMove.at > 120
        const vx = stale ? 0 : Math.max(-7, Math.min(7, lastMove.vx))
        const vy = stale ? 0 : Math.max(-7, Math.min(7, lastMove.vy))
        commit({ ...s, mode: 'free', vx, vy, targetX: s.x })
        if (Math.hypot(vx, vy) > 1.6) surface.post({ sfx: 'toss' })
        return
      }

      if (event.type === 'leave') {
        if (s.mode !== 'held') commit({ ...s, pointerX: -1, overClawd: false })
        return
      }

      // Hovering: Clawd watches the pointer, and waves when it comes close.
      const close = Math.abs(px - s.x) < 18 && py < s.y + 22 && py > s.y - 6
      const over = isOnClawd(s, px, py)
      if (close && s.tick - s.waveAt > 60 && s.pointerX < 0) {
        surface.post({ sfx: 'wave' })
        commit({ ...s, pointerX: px, pointerY: py, overClawd: over, waveAt: s.tick })
      } else if (close || s.pointerX >= 0) {
        commit({ ...s, pointerX: close ? px : -1, pointerY: py, overClawd: close && over })
      }
    })

    commit(fresh())
  }

  const pixels = shown.key !== '' ? shown.pixels : draw(live ?? fresh(), surface.isMotionReduced)

  // Only the rows and columns that hold something are drawn: a spacer above
  // and to the left, then each row as runs of one color.
  let minX = W
  let maxX = -1
  let minY = H
  let maxY = -1
  for (const key of pixels.keys()) {
    const x = key % W
    const y = Math.floor(key / W)
    if (x < minX) minX = x
    if (x > maxX) maxX = x
    if (y < minY) minY = y
    if (y > maxY) maxY = y
  }
  const lines: string[] = []
  for (let y = minY; y <= maxY; y++) {
    let line = ''
    for (let x = minX; x <= maxX; x++) line += pixels.get(y * W + x) ?? '.'
    lines.push(line)
  }

  return (
    <Box flexDirection="column" width={props.columns} height={props.rows}>
      <Box height={maxY < 0 ? 0 : minY * 0.25} />
      {lines.map((line, i) => {
        const runs: { ch: string; n: number }[] = []
        for (const ch of line) {
          const last = runs[runs.length - 1]
          if (last !== undefined && last.ch === ch) last.n += 1
          else runs.push({ ch, n: 1 })
        }
        let x = 0
        return (
          <Box key={`r${i}`} flexDirection="row" height={0.25}>
            <Box width={minX * 0.5} height={0.25} />
            {runs.map(run => {
              const color = INK[run.ch]
              const key = `${x}`
              x += run.n
              return color === undefined ? (
                <Box key={key} width={run.n * 0.5} height={0.25} />
              ) : (
                <Box key={key} width={run.n * 0.5} height={0.25} backgroundColor={color} />
              )
            })}
          </Box>
        )
      })}
    </Box>
  )
}
