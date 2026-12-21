// The backdrop: a night sky, slow rows of code drifting up, a teal aurora
// low on the horizon and a snowy ridge. Built once, kept as a string.

const W = 1600
const H = 1000
const ROW = 22
const ROWS = 46 // ROWS * ROW = 1012, one loop of the drift
const CHARS = '0123456789abcdefABCDEFxyzQRSTUVWKLMN+/='

let seed = 20261221
function rand(): number {
  seed = (seed * 1664525 + 1013904223) % 4294967296
  return seed / 4294967296
}

function line(length: number): string {
  let out = ''
  for (let i = 0; i < length; i++) {
    out += CHARS[Math.floor(rand() * CHARS.length)]
  }
  return out
}

function rainBlock(offset: number, rows: string[]): string {
  return rows
    .map((text, i) => `<text x="-20" y="${offset + i * ROW}">${text}</text>`)
    .join('')
}

function build(): string {
  const rows: string[] = []
  for (let i = 0; i < ROWS; i++) {
    rows.push(line(220))
  }
  const rain = rainBlock(0, rows) + rainBlock(ROWS * ROW, rows)

  const stars: string[] = []
  for (let i = 0; i < 56; i++) {
    const x = Math.round(rand() * W)
    const y = Math.round(rand() * H * 0.78)
    const r = (0.7 + rand() * 1.1).toFixed(1)
    stars.push(`<circle class="t${i % 5}" cx="${x}" cy="${y}" r="${r}"/>`)
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">
<style>
.rain{animation:rise 140s linear infinite}
@keyframes rise{from{transform:translateY(0)}to{transform:translateY(-${ROWS * ROW}px)}}
.code{font-family:ui-monospace,Consolas,monospace;font-size:13px;letter-spacing:1px;fill:#9fb3c8}
.au{animation:drift 26s ease-in-out infinite alternate}
.au2{animation:drift2 32s ease-in-out infinite alternate}
@keyframes drift{from{opacity:.55;transform:translateX(-60px)}to{opacity:.85;transform:translateX(60px)}}
@keyframes drift2{from{opacity:.4;transform:translateX(50px)}to{opacity:.7;transform:translateX(-50px)}}
circle{fill:#e8f1ff}
.t0{animation:tw 5s ease-in-out infinite alternate}
.t1{animation:tw 6.5s ease-in-out -2s infinite alternate}
.t2{animation:tw 7.5s ease-in-out -4s infinite alternate}
.t3{animation:tw 9s ease-in-out -1s infinite alternate}
.t4{opacity:.5}
@keyframes tw{from{opacity:.2}to{opacity:.9}}
</style>
<defs>
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#05070c"/>
<stop offset=".6" stop-color="#070b14"/>
<stop offset="1" stop-color="#0a1626"/>
</linearGradient>
<linearGradient id="fade" x1="0" y1="0" x2="1" y2="0">
<stop offset="0" stop-color="#fff" stop-opacity=".55"/>
<stop offset=".3" stop-color="#fff" stop-opacity=".12"/>
<stop offset=".6" stop-color="#fff" stop-opacity=".12"/>
<stop offset="1" stop-color="#fff" stop-opacity=".75"/>
</linearGradient>
<linearGradient id="down" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#fff" stop-opacity=".9"/>
<stop offset=".75" stop-color="#fff" stop-opacity=".6"/>
<stop offset="1" stop-color="#fff" stop-opacity="0"/>
</linearGradient>
<mask id="m1"><rect width="${W}" height="${H}" fill="url(#fade)"/></mask>
<mask id="m2"><rect width="${W}" height="${H}" fill="url(#down)"/></mask>
<filter id="soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="70"/></filter>
<filter id="glow" x="-10%" y="-200%" width="120%" height="500%"><feGaussianBlur stdDeviation="3"/></filter>
<linearGradient id="hill" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#0c1d2c"/>
<stop offset="1" stop-color="#060a12"/>
</linearGradient>
</defs>
<rect width="${W}" height="${H}" fill="url(#sky)"/>
<g mask="url(#m2)"><g mask="url(#m1)"><g class="rain code" opacity=".42">${rain}</g></g></g>
<g filter="url(#soft)">
<ellipse class="au" cx="700" cy="930" rx="620" ry="150" fill="#1aa6a0"/>
<ellipse class="au2" cx="1150" cy="960" rx="520" ry="130" fill="#2a63c9"/>
<ellipse class="au2" cx="300" cy="980" rx="420" ry="110" fill="#1b7f8f"/>
</g>
${stars.join('')}
<path d="M0 905 C220 880 420 892 640 884 C860 876 1060 862 1260 872 C1420 880 1520 890 1600 886 L1600 1000 L0 1000 Z" fill="url(#hill)"/>
<path d="M0 905 C220 880 420 892 640 884 C860 876 1060 862 1260 872 C1420 880 1520 890 1600 886" fill="none" stroke="#eef6ff" stroke-width="5" opacity=".55" filter="url(#glow)"/>
<path d="M0 905 C220 880 420 892 640 884 C860 876 1060 862 1260 872 C1420 880 1520 890 1600 886" fill="none" stroke="#f4f9ff" stroke-width="2" opacity=".9"/>
</svg>`
}

export const SCENE = build()
