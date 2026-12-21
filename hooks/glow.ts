// The pointer lights up the code under it and leaves a slow-fading trail.
import { buffer, clamp, vec2, dt, exp, max, picture, pointers, scene, shader, smoothstep, still, vec3, vec4 } from 'claude-code/shader'
import type { Buffer } from 'claude-code/shader'

const RADIUS = 130 // points

// How lit each spot is, 0 to 1, kept between frames and fading out.
const trail: Buffer = buffer({ scale: 0.25, float: 16 }, p => {
  let lit = trail.sample(p.uv).r * exp(-1.6 * dt)
  for (const ptr of pointers) {
    const d = vec2(p.point - ptr.at)
    const near = exp(-(d.x * d.x + d.y * d.y) / (RADIUS * RADIUS))
    const fading = clamp(1 - ptr.gone, 0, 1)
    lit = max(lit, near * fading * 0.9)
  }

  return vec4(lit, lit, lit, 1)
})

const glow = picture(p => {
  const lit = trail.sample(p.uv).r * (1 - still)
  const c = scene.sample(p.uv)
  const brightness = max(c.r, max(c.g, c.b))
  // Only the characters light up, not the sky between them.
  const isText = smoothstep(0.07, 0.22, brightness)
  const tint = vec3(0.45, 0.85, 1)
  const rgb = vec3(tint * (isText * lit * 1.1 + lit * 0.05))

  // Alpha 0: the light adds to what is beneath.
  return vec4(rgb.x, rgb.y, rgb.z, 0)
})

export default shader({ fps: 30, passes: [trail, glow] })
