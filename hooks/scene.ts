// The backdrop drawn as one SVG: a deep night sky with the Milky Way, three layers of code drifting up at different depths, a soft aurora,
// and three ranges of snowy peaks with mist between them.
// The shader in glow.ts plays over it where the app runs shaders; this SVG is
// the whole scene where it does not, so it is finished on its own.
// Built once at load, kept as a string.

const W = 1600
const H = 1000

// ---- deterministic randomness ----------------------------------------------

let seed = 20261221
function rand(): number {
  seed = (seed * 1664525 + 1013904223) % 4294967296
  return seed / 4294967296
}
function between(a: number, b: number): number {
  return a + (b - a) * rand()
}
function gauss(): number {
  return (rand() + rand() + rand() + rand() - 2) / 2
}
function n1(v: number): string {
  return v.toFixed(1)
}

// ---- code rows ---------------------------------------------------------------

// No '/' or '*': side by side they read as a CSS comment and the scene is refused.
// Letters, digits and a few marks only: other symbols in the text can be
// read as CSS or markup and get the whole scene refused.
const GLYPHS = '0123456789abcdefABCDEF0123456789xyzQRSTUVWKLMNghijkpqrsuvw+=._'

function token(length: number): string {
  let out = ''
  for (let i = 0; i < length; i++) out += GLYPHS[Math.floor(rand() * GLYPHS.length)]
  return out
}

// The commands Claude ran, cleaned for the scene; when there are none yet,
// the rows are made-up code.
let source: string[] = []
let cursor = 0

// Keeps only what is safe inside the scene's text: letters, digits and a few
// plain marks. Anything else (quotes, brackets, '*', '<', '&', '#', '$' ...)
// could read as CSS or markup and get the whole scene refused.
// Words the app may treat as markup or a link even in plain text (it reads the
// scene's words, comments included). Each is broken with a space so it reads
// the same in the sky but never as the word itself.
const RISKY = /(java)?script|href|src|url|import|xlink|iframe|embed|object|foreign|image|style|https?|data|base64|expression|behavio|animate|onload|onerror/gi

export function cleanCommand(text: string): string {
  return cleanChars(text).replace(RISKY, word => `${word.slice(0, 2)} ${word.slice(2)}`)
}

function cleanChars(text: string): string {
  return text
    .replace(/\\/g, '/')
    .replace(/[^A-Za-z0-9 ._+=:,~|\/-]/g, ' ')
    .replace(/-{2,}/g, '-')
    .replace(/\/{2,}/g, '/')
    .replace(/\s+/g, ' ')
    .trim()
}

// A row of runs with uneven gaps, about `chars` long: pieces of commands when
// there are any, else made-up code.
function row(chars: number): string[] {
  const runs: string[] = []
  let used = 0
  while (used < chars) {
    const gap = rand() < 0.18 ? Math.floor(between(6, 18)) : Math.floor(between(1, 3))
    let run: string
    if (source.length > 0) {
      const command = source[cursor % source.length] ?? ''
      cursor += 1
      run = command.slice(0, Math.max(8, chars - used - gap))
    } else {
      run = token(Math.floor(between(3, 15)))
    }
    runs.push(' '.repeat(gap + (source.length > 0 ? 3 : 0)), run)
    used += gap + run.length
  }
  return runs
}

// One layer of rows, written twice (one loop apart) so the drift is seamless.
function layer(rows: number, step: number, chars: number, glints: boolean): string {
  const lines: string[] = []
  for (let i = 0; i < rows; i++) {
    const tone = `r${Math.floor(rand() * 4)}`
    // Two stretches a row, one in each half of the sky, so code fills the whole picture.
    for (const [from, to] of [[-80, W * 0.5 - 300], [W * 0.5 - 60, W - 200]] as const) {
      let body = ''
      for (const part of row(chars)) {
        body += glints && part.trim() !== '' && rand() < 0.06 ? `<tspan class="g">${part}</tspan>` : part
      }
      const x = Math.round(between(from, to))
      lines.push(`<text class="${tone}" x="${x}" y="${(i + 1) * step}">${body}</text>`)
      lines.push(`<text class="${tone}" x="${x}" y="${(i + 1 + rows) * step}">${body}</text>`)
    }
  }

  return lines.join('')
}

// The near layer only runs down the two sides, away from the words.
function sides(rows: number, step: number): string {
  const lines: string[] = []
  for (let i = 0; i < rows; i++) {
    const tone = `r${Math.floor(rand() * 4)}`
    const left = row(26).join('')
    const right = row(26).join('')
    const lx = Math.round(between(-40, 0))
    const rx = Math.round(between(1180, 1230))
    for (const k of [0, rows]) {
      lines.push(`<text class="${tone}" x="${lx}" y="${(i + 1 + k) * step}">${left}</text>`)
      lines.push(`<text class="${tone}" x="${rx}" y="${(i + 1 + k) * step}">${right}</text>`)
    }
  }

  return lines.join('')
}

// ---- stars --------------------------------------------------------------------

function stars(): string {
  const out: string[] = []
  const tints = ['#ffffff', '#d8e6ff', '#cfe0ff', '#fff1dc']
  for (let i = 0; i < 70; i++) {
    const x = n1(rand() * W)
    const y = n1(Math.pow(rand(), 1.3) * H * 0.72)
    const r = n1(between(0.35, 1.05))
    rand() // keeps the picture's random sequence as it was
    out.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="${tints[i % 4]}" opacity="${n1(between(0.35, 0.9))}"/>`)
  }
  // A few bright ones with a soft halo.
  for (let i = 0; i < 11; i++) {
    const x = n1(between(40, W - 40))
    const y = n1(between(30, H * 0.55))
    out.push(`<circle cx="${x}" cy="${y}" r="5" fill="url(#halo)"/><circle cx="${x}" cy="${y}" r="1.4" fill="#f4f8ff"/>`)
  }
  // The Milky Way: a dense drift of tiny stars along a diagonal.
  for (let i = 0; i < 80; i++) {
    const t = rand()
    const cx = 120 + t * 1400
    const cy = 760 - t * 720
    const off = gauss() * 85
    const x = n1(cx + off * 0.45)
    const y = n1(cy + off * 0.89)
    out.push(`<circle class="mw" cx="${x}" cy="${y}" r="${n1(between(0.25, 0.7))}"/>`)
  }

  return out.join('')
}

// ---- mountains -----------------------------------------------------------------

// Fine detail for a ridge: midpoint displacement over 129 points, around 0.
function detail(amplitude: number, roughness: number): number[] {
  const n = 128
  const ys = new Array<number>(n + 1).fill(0)
  let step = n
  let spread = amplitude
  while (step > 1) {
    const half = step / 2
    for (let i = half; i < n; i += step) {
      ys[i] = ((ys[i - half] ?? 0) + (ys[i + half] ?? 0)) / 2 + between(-spread, spread)
    }
    step = half
    spread *= roughness
  }

  return ys
}

// A range: a handful of peaks, each a steep cone with uneven shoulders,
// taken at their highest, with fine detail on top.
type Peak = { x: number; h: number; left: number; right: number }

function ridge(base: number, height: number, peaks: number): { ys: number[]; tops: Peak[] } {
  const n = 128
  const tops = Array.from({ length: peaks }, () => ({
    x: between(-0.05, 1.05) * W,
    h: between(0.45, 1) * height,
    left: between(90, 300),
    right: between(90, 300),
  }))
  const fine = detail(height * 0.2, 0.68)
  const grit = detail(height * 0.07, 0.92) // small crags along the ridge line

  const ys = Array.from({ length: n + 1 }, (_, i) => {
    const x = (i / n) * W
    let rise = 0
    for (const top of tops) {
      const span = x < top.x ? top.left : top.right
      const t = Math.max(0, 1 - Math.abs(x - top.x) / span)
      rise = Math.max(rise, top.h * (0.55 * Math.pow(t, 1.8) + 0.45 * Math.pow(t, 0.9)))
    }
    return base - rise + (fine[i] ?? 0) * (0.35 + rise / height) + (grit[i] ?? 0) * (rise / height)
  })

  return { ys, tops }
}

function ridgePath(ys: number[], drop: (y: number, i: number) => number = () => 0): string {
  const dx = W / (ys.length - 1)
  let d = ''
  ys.forEach((y, i) => {
    d += `${i === 0 ? 'M' : 'L'}${Math.round(i * dx)} ${Math.round(y + drop(y, i))}`
  })

  return `${d}L${W} ${H}L0 ${H}Z`
}

let ranges = 0

// One range: snow over rock, then the shadowed faces. Each peak is split by a
// crooked spine from its summit down; the face away from the light (on the
// right) is in shade, which also turns its snow a cold blue-grey.
function range(base: number, height: number, peaks: number, cap: number, rock: string, snow: string, shade: number): string {
  const { ys, tops } = ridge(base, height, peaks)
  const dx = W / (ys.length - 1)
  const yAt = (x: number) => ys[Math.max(0, Math.min(ys.length - 1, Math.round(x / dx)))] ?? base
  // Snow lies thick on the summits and frays out in gullies below the snow line.
  // The snow's lower edge follows the slope, ragged, with tongues of snow
  // reaching down the gullies.
  const fray = detail(22, 0.8)
  const raw = ys.map(() => (rand() < 0.22 ? between(14, 38) : 0))
  const tongues = raw.map((v, i) => ((raw[i - 1] ?? 0) * 0.5 + v + (raw[i + 1] ?? 0) * 0.5) / 2)
  const depth = (y: number, i: number) => {
    const above = cap - y
    if (above <= 0) return 0
    const reach = Math.min(1, above / 24)
    return Math.max(0, above * 0.42 + ((fray[i] ?? 0) + (tongues[i] ?? 0)) * reach)
  }

  const id = `r${ranges++}`
  const shadows = tops
    .map(top => {
      const sx = top.x
      const sy = yAt(sx)
      // Along the ridge to the right of the summit, while it keeps falling.
      const edge: string[] = []
      let last = sy
      for (let x = sx + dx; x < sx + top.right && x < W + dx; x += dx) {
        const y = yAt(x)
        if (y < last - 2) break
        edge.push(`${Math.round(x)} ${Math.round(y)}`)
        last = y
      }
      if (edge.length < 2) return ''
      // The spine: down from the summit, wandering a little.
      const spine: string[] = []
      let px = sx
      for (let y = sy + 14; y < H + 14; y += 14) {
        px += between(-5, 9)
        spine.push(`${Math.round(px)} ${Math.round(y)}`)
      }
      const far = Number(edge[edge.length - 1]?.split(' ')[0] ?? sx)
      return `M${Math.round(sx)} ${Math.round(sy)}L${edge.join('L')}L${Math.round(far - (far - sx) * 0.35)} ${H + 20}L${spine.reverse().join('L')}Z`
    })
    .join('')

  const top = Math.round(base - height * 1.25)
  const fade = `<linearGradient id="${id}f" gradientUnits="userSpaceOnUse" x1="0" y1="${top}" x2="0" y2="${base + 30}"><stop offset="0" stop-color="#060b16" stop-opacity="1"/><stop offset=".7" stop-color="#060b16" stop-opacity=".55"/><stop offset="1" stop-color="#060b16" stop-opacity="0"/></linearGradient>`

  return `${fade}<clipPath id="${id}"><path d="${ridgePath(ys)}"/></clipPath><path d="${ridgePath(ys)}" fill="${snow}"/><path d="${ridgePath(ys, depth)}" fill="${rock}"/><g clip-path="url(#${id})"><path d="${shadows}" fill="url(#${id}f)" opacity="${shade}"/></g>`
}

// ---- the whole picture ---------------------------------------------------------

function build(): string {
  const far = layer(25, 40, 70, false)
  const mid = layer(25, 40, 60, true)
  const near = sides(20, 50)

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">
<style>
.code{font-family:ui-monospace,'Cascadia Mono',Consolas,'SF Mono',monospace;white-space:pre}
.far{font-size:11px;fill:#6f86a6}
.mid{font-size:13px;fill:#8fa8c8}
.near{font-size:16px;fill:#a9c2e0}
.r0{fill-opacity:.55}.r1{fill-opacity:.75}.r2{fill-opacity:.9}.r3{fill-opacity:1}
.g{fill:#d9f1ff;fill-opacity:1}
.mw{fill:#e6eeff;opacity:.45}
.up1{animation:up1 30s steps(25) infinite}
.up2{animation:up2 20s steps(25) -0.3s infinite}
.up3{animation:up3 12s steps(20) -0.45s infinite}
@keyframes up1{from{transform:translateY(0)}to{transform:translateY(-1000px)}}
@keyframes up2{from{transform:translateY(0)}to{transform:translateY(-1000px)}}
@keyframes up3{from{transform:translateY(0)}to{transform:translateY(-1000px)}}
</style>
<defs>
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#02040a"/>
<stop offset=".42" stop-color="#060b18"/>
<stop offset=".72" stop-color="#0a1629"/>
<stop offset="1" stop-color="#10233a"/>
</linearGradient>
<radialGradient id="halo"><stop offset="0" stop-color="#cfe0ff" stop-opacity=".55"/><stop offset="1" stop-color="#cfe0ff" stop-opacity="0"/></radialGradient>
<radialGradient id="horizon" cx=".5" cy="1" r=".75"><stop offset="0" stop-color="#1f6f7a" stop-opacity=".55"/><stop offset=".5" stop-color="#173f63" stop-opacity=".25"/><stop offset="1" stop-color="#0a1629" stop-opacity="0"/></radialGradient>
<linearGradient id="curtain" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#7a4dff" stop-opacity="0"/>
<stop offset=".35" stop-color="#6a5cff" stop-opacity=".22"/>
<stop offset=".75" stop-color="#2be3a6" stop-opacity=".55"/>
<stop offset=".93" stop-color="#9bffd8" stop-opacity=".8"/>
<stop offset="1" stop-color="#9bffd8" stop-opacity="0"/>
</linearGradient>
<linearGradient id="fadeX" x1="0" y1="0" x2="1" y2="0">
<stop offset="0" stop-color="#fff" stop-opacity=".9"/>
<stop offset=".22" stop-color="#fff" stop-opacity=".62"/>
<stop offset=".5" stop-color="#fff" stop-opacity=".5"/>
<stop offset=".78" stop-color="#fff" stop-opacity=".62"/>
<stop offset="1" stop-color="#fff" stop-opacity=".95"/>
</linearGradient>
<linearGradient id="fadeY" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#fff" stop-opacity=".25"/>
<stop offset=".25" stop-color="#fff" stop-opacity=".85"/>
<stop offset=".62" stop-color="#fff" stop-opacity=".75"/>
<stop offset=".86" stop-color="#fff" stop-opacity="0"/>
</linearGradient>
<linearGradient id="farRock" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a2a42"/><stop offset="1" stop-color="#101b2d"/></linearGradient>
<linearGradient id="midRock" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#111c2e"/><stop offset="1" stop-color="#0a1120"/></linearGradient>
<linearGradient id="nearRock" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0a1019"/><stop offset="1" stop-color="#04070d"/></linearGradient>
<linearGradient id="farSnow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9fb4d2"/><stop offset="1" stop-color="#5b7192"/></linearGradient>
<linearGradient id="midSnow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d6e2f2"/><stop offset="1" stop-color="#7d93b3"/></linearGradient>
<linearGradient id="nearSnow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f2f7ff"/><stop offset="1" stop-color="#9aaecb"/></linearGradient>
<linearGradient id="reading" x1="0" y1="0" x2="1" y2="0">
<stop offset="0" stop-color="#02040a" stop-opacity="0"/>
<stop offset=".24" stop-color="#02040a" stop-opacity=".38"/>
<stop offset=".5" stop-color="#02040a" stop-opacity=".46"/>
<stop offset=".76" stop-color="#02040a" stop-opacity=".38"/>
<stop offset="1" stop-color="#02040a" stop-opacity="0"/>
</linearGradient>
<linearGradient id="readingFade" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#fff" stop-opacity=".7"/>
<stop offset=".55" stop-color="#fff" stop-opacity="1"/>
<stop offset=".8" stop-color="#fff" stop-opacity=".4"/>
<stop offset="1" stop-color="#fff" stop-opacity="0"/>
</linearGradient>
<mask id="mr"><rect width="${W}" height="${H}" fill="url(#readingFade)"/></mask>
<linearGradient id="valley" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#8aa2c4" stop-opacity="0"/>
<stop offset=".6" stop-color="#8aa2c4" stop-opacity=".2"/>
<stop offset="1" stop-color="#8aa2c4" stop-opacity="0"/>
</linearGradient>
<radialGradient id="vignette" cx=".5" cy=".45" r=".85"><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".45"/></radialGradient>
<mask id="mx"><rect width="${W}" height="${H}" fill="url(#fadeX)"/></mask>
<mask id="my"><rect width="${W}" height="${H}" fill="url(#fadeY)"/></mask>
<radialGradient id="glow"><stop offset="0" stop-color="#fff" stop-opacity="1"/><stop offset=".55" stop-color="#fff" stop-opacity=".45"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
<mask id="glowMask" maskContentUnits="objectBoundingBox"><rect width="1" height="1" fill="url(#glow)"/></mask>
</defs>
<rect width="${W}" height="${H}" fill="url(#sky)"/>
<ellipse cx="800" cy="390" rx="1000" ry="150" transform="rotate(-27 800 390)" fill="#6c80bb" opacity=".22" mask="url(#glowMask)"/>
<ellipse cx="760" cy="410" rx="560" ry="70" transform="rotate(-27 760 410)" fill="#b9a6d6" opacity=".12" mask="url(#glowMask)"/>
${stars()}
<g mask="url(#my)"><g mask="url(#mx)">
<g class="code far" opacity=".3"><g class="up1">${far}</g></g>
<g class="code mid" opacity=".42"><g class="up2">${mid}</g></g>
<g class="code near" opacity=".36"><g class="up3">${near}</g></g>
</g></g>
<rect width="${W}" height="${H}" fill="url(#reading)" mask="url(#mr)"/>
<rect y="560" width="${W}" height="440" fill="url(#horizon)"/>
${range(870, 150, 11, 822, 'url(#farRock)', 'url(#farSnow)', 0.24)}
<rect y="800" width="${W}" height="110" fill="url(#valley)"/>
<ellipse cx="800" cy="860" rx="950" ry="60" fill="#a9bfdc" opacity=".1" mask="url(#glowMask)"/>
${range(925, 110, 9, 876, 'url(#midRock)', 'url(#midSnow)', 0.34)}
<rect y="880" width="${W}" height="90" fill="url(#valley)" opacity=".8"/>
<ellipse cx="650" cy="930" rx="850" ry="44" fill="#c3d4ea" opacity=".09" mask="url(#glowMask)"/>
${range(990, 70, 8, 962, 'url(#nearRock)', 'url(#nearSnow)', 0.4)}
<rect width="${W}" height="${H}" fill="url(#vignette)"/>
</svg>`
}

// The scene for a list of commands (newest last); the same list gives the same picture.
export function buildScene(commands: readonly string[]): string {
  seed = 20261221
  ranges = 0
  source = commands.map(cleanCommand).filter(c => c.length > 2)
  cursor = 0
  return build()
}

export const SCENE = buildScene([])
