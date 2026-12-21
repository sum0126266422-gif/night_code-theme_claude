// Synthesizes the little sounds Clawd makes. Original, made from scratch.
import { writeFileSync } from 'node:fs'
const RATE = 22050
const out = process.argv[2]
let seed = 7
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) * 2 - 1

function wav(samples) {
  const data = Buffer.alloc(samples.length * 2)
  samples.forEach((v, i) => data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), i * 2))
  const h = Buffer.alloc(44)
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8); h.write('fmt ', 12)
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(RATE, 24)
  h.writeUInt32LE(RATE * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(data.length, 40)
  return Buffer.concat([h, data])
}
// A voice: frequency over time f(t), envelope env(t), shape.
function voice(seconds, f, env, shape = 'sine') {
  const n = Math.round(seconds * RATE); const s = new Float64Array(n); let ph = 0
  for (let i = 0; i < n; i++) {
    const t = i / RATE; ph += (2 * Math.PI * f(t)) / RATE
    let v = Math.sin(ph)
    if (shape === 'tri') v = (2 / Math.PI) * Math.asin(Math.sin(ph))
    if (shape === 'soft') v = Math.tanh(2.2 * Math.sin(ph)) / Math.tanh(2.2)
    s[i] = v * env(t)
  }
  return s
}
function noise(seconds, env, cutoff) {
  const n = Math.round(seconds * RATE); const s = new Float64Array(n); let lp = 0
  for (let i = 0; i < n; i++) { const t = i / RATE; const a = Math.min(1, (2 * Math.PI * cutoff(t)) / RATE); lp += a * (rnd() - lp); s[i] = lp * env(t) }
  return s
}
const mix = (...parts) => { const n = Math.max(...parts.map(p => p[0].length + Math.round((p[2] ?? 0) * RATE))); const s = new Float64Array(n); for (const [p, g, at = 0] of parts) { const o = Math.round(at * RATE); for (let i = 0; i < p.length && i + o < n + o; i++) if (i + o < n) s[i + o] += p[i] * g } return s }
const pad = (s, seconds) => { const n = Math.round(seconds * RATE); const o = new Float64Array(Math.max(n, s.length)); o.set(s); return o }
const ad = (a, d) => t => (t < a ? t / a : Math.exp(-(t - a) / d))
const fade = (s, gain) => { const n = s.length; return Array.from(s, (v, i) => v * gain * Math.min(1, (n - i) / 200)) }

const sounds = {
  // A springy rising chirp for a hop.
  hop: mix([voice(0.22, t => 380 + 900 * t / 0.22, ad(0.008, 0.07), 'soft'), 0.55]),
  // A soft padded thump on landing.
  land: mix([voice(0.25, t => 150 * Math.exp(-t * 9) + 55, ad(0.003, 0.06)), 0.8], [noise(0.12, ad(0.002, 0.025), () => 900), 0.35]),
  // A little pluck when picked up.
  grab: mix([voice(0.18, () => 660, ad(0.004, 0.05), 'tri'), 0.45], [voice(0.18, () => 990, ad(0.004, 0.035)), 0.2]),
  // A whoosh when thrown.
  toss: mix([noise(0.32, t => Math.sin(Math.PI * t / 0.32) ** 2, t => 500 + 3500 * t / 0.32), 0.7]),
  // A boing on a hard bump.
  bonk: mix([voice(0.42, t => 210 + 40 * Math.sin(2 * Math.PI * 18 * t) * Math.exp(-t * 6), ad(0.004, 0.15), 'soft'), 0.6], [noise(0.05, ad(0.001, 0.012), () => 2500), 0.3]),
  // Two bright bell notes for the heart.
  heart: mix([voice(0.5, () => 1319, ad(0.004, 0.16)), 0.35], [voice(0.5, () => 1760, ad(0.004, 0.2)), 0.3, 0.09], [voice(0.5, () => 2637, ad(0.004, 0.08)), 0.08, 0.09]),
  // A short friendly two-note chirp for a wave.
  wave: mix([voice(0.12, () => 988, ad(0.005, 0.04), 'tri'), 0.35], [voice(0.16, () => 1319, ad(0.005, 0.05), 'tri'), 0.35, 0.09]),
  // A soft fabric pop as the parachute opens.
  chute: mix([noise(0.3, t => (t < 0.02 ? t / 0.02 : Math.exp(-(t - 0.02) / 0.07)), t => 700 + 1800 * Math.exp(-t * 12)), 0.8], [voice(0.2, t => 300 - 120 * t, ad(0.01, 0.06), 'tri'), 0.15]),
  // A rocket: a rumble that swells while a tone climbs.
  rocket: mix([noise(1.3, t => Math.min(1, t / 0.15) * Math.exp(-Math.max(0, t - 0.9) / 0.15), t => 260 + 900 * t / 1.3), 0.85], [voice(1.3, t => 180 + 520 * t / 1.3, t => Math.min(1, t / 0.2) * Math.exp(-Math.max(0, t - 0.9) / 0.15) * 0.6, 'soft'), 0.18]),
  // A lively little run of notes for the dance.
  dance: mix(...[523, 659, 784, 659, 880, 784].map((f, i) => [voice(0.16, () => f, ad(0.004, 0.06), 'tri'), 0.3, i * 0.13])),
}
for (const [name, s] of Object.entries(sounds)) {
  const buf = wav(fade(pad(s, 0.05), 0.9))
  writeFileSync(`${out}/${name}.wav`, buf)
  console.log(name, buf.length, 'bytes')
}
