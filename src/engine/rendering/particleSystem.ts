import type { CameraController } from '../interaction/cameraController'
import { createSeededRandom } from '../generator/seedRandom'
import { sampleFieldAcceleration, type GravityOptions } from '../physics/gravity'
import type { BackgroundStar, CelestialBody, FieldParticle, Vec2 } from '../../types/universe'
import { hexToRgba } from './fieldRenderer'

const STAR_TINTS = ['#EAE7E0', '#D7DFEA', '#E8D9C5', '#C7D3D1'] as const
const DUST_TINTS = ['#DDD8CE', '#C8D2DA', '#DFC7AB', '#B7C6C2'] as const

/**
 * Manages two restrained particle layers:
 *   1. Deep Observatory Stars — sparse, calm, micro-parallax dust points (no frantic twinkling).
 *   2. Gravitational Field Dust — massless tracer particles advected by real N-body gravity,
 *      revealing orbital currents and tidal bridges cleanly.
 */
export class ParticleSystem {
  private stars: BackgroundStar[] = []
  private fieldParticles: FieldParticle[] = []
  private accScratch: Vec2 = { x: 0, y: 0 }
  private targetFieldCount = 110

  constructor(seed: string, density: number) {
    this.rebuild(seed, density)
  }

  public rebuild(seed: string, density: number): void {
    const rng = createSeededRandom(`${seed}-particles`)

    // Sparse background observatory stars (calm negative space)
    const starCount = 115
    this.stars = []
    for (let i = 0; i < starCount; i++) {
      this.stars.push({
        x: rng.range(-1, 1),
        y: rng.range(-1, 1),
        size: rng.chance(0.14) ? rng.range(1.1, 1.55) : rng.range(0.45, 1.0),
        alpha: rng.range(0.08, 0.34),
        parallax: rng.range(0.015, 0.065),
        tint: STAR_TINTS[rng.int(0, STAR_TINTS.length - 1)]!,
      })
    }

    this.fieldParticles = []
    this.setDensity(density, seed)
  }

  public setDensity(density: number, seed = 'PG-0418'): void {
    const clamped = Math.max(0, Math.min(1, density))
    this.targetFieldCount = Math.round(clamped * 220)

    if (this.fieldParticles.length > this.targetFieldCount) {
      this.fieldParticles.length = this.targetFieldCount
      return
    }

    const rng = createSeededRandom(`${seed}-dust-${this.fieldParticles.length}`)
    while (this.fieldParticles.length < this.targetFieldCount) {
      this.fieldParticles.push(this.spawnParticle(rng.next(), rng.next(), rng.next(), rng.next()))
    }
  }

  private spawnParticle(u1: number, u2: number, u3: number, u4: number): FieldParticle {
    const angle = u1 * Math.PI * 2
    const radius = 85 + Math.pow(u2, 0.72) * 440
    const x = Math.cos(angle) * radius
    const y = Math.sin(angle) * radius

    // Gentle tangential orbital seed velocity so dust sweeps around gravity wells
    const tangentSpeed = 24 + (1 - radius / 580) * 48
    const dir = u3 > 0.25 ? 1 : -1
    const vx = -Math.sin(angle) * tangentSpeed * dir
    const vy = Math.cos(angle) * tangentSpeed * dir

    const maxLife = 6 + u4 * 12
    return {
      x,
      y,
      vx,
      vy,
      life: u3 * maxLife,
      maxLife,
      size: 0.7 + u4 * 1.05,
      alpha: 0.24 + u2 * 0.28,
      tint: DUST_TINTS[Math.floor(u1 * DUST_TINTS.length) % DUST_TINTS.length]!,
    }
  }

  /**
   * Advect gravitational tracer particles through the live N-body field.
   */
  public step(dt: number, bodies: readonly CelestialBody[], options: GravityOptions): void {
    if (this.fieldParticles.length === 0 || bodies.length === 0) return

    const damping = Math.pow(0.996, dt * 60)
    const maxParticleSpeed = 230

    for (let i = 0; i < this.fieldParticles.length; i++) {
      const p = this.fieldParticles[i]!
      p.life += dt

      sampleFieldAcceleration(p.x, p.y, bodies, options, this.accScratch)
      p.vx = (p.vx + this.accScratch.x * dt * 0.78) * damping
      p.vy = (p.vy + this.accScratch.y * dt * 0.78) * damping

      const spd = Math.hypot(p.vx, p.vy)
      if (spd > maxParticleSpeed) {
        p.vx = (p.vx / spd) * maxParticleSpeed
        p.vy = (p.vy / spd) * maxParticleSpeed
      }

      p.x += p.vx * dt
      p.y += p.vy * dt

      const distFromOrigin = Math.hypot(p.x, p.y)
      const swallowed = bodies.some(
        (b) => Math.hypot(p.x - b.position.x, p.y - b.position.y) < b.radius * 0.9,
      )

      if (p.life >= p.maxLife || distFromOrigin > 760 || swallowed) {
        // Respawn smoothly on an outer orbital shell using deterministic pseudo-cycling
        const u1 = ((i * 0.6180339 + p.life * 0.131) % 1 + 1) % 1
        const u2 = ((i * 0.381966 + distFromOrigin * 0.0017) % 1 + 1) % 1
        const u3 = ((p.x * 0.0037 + i * 0.17) % 1 + 1) % 1
        const u4 = ((p.y * 0.0029 + i * 0.29) % 1 + 1) % 1
        const next = this.spawnParticle(u1, u2, u3, u4)
        next.life = 0
        this.fieldParticles[i] = next
      }
    }
  }

  public renderBackgroundStars(ctx: CanvasRenderingContext2D, camera: CameraController): void {
    const { width, height } = camera.getViewport()
    const camX = camera.state.x
    const camY = camera.state.y

    ctx.save()
    for (let i = 0; i < this.stars.length; i++) {
      const s = this.stars[i]!
      // Subtle wrap-around parallax relative to camera position
      let sx = ((s.x * 0.5 + 0.5) * width - camX * s.parallax) % width
      let sy = ((s.y * 0.5 + 0.5) * height - camY * s.parallax) % height
      if (sx < 0) sx += width
      if (sy < 0) sy += height

      ctx.fillStyle = hexToRgba(s.tint, s.alpha)
      ctx.beginPath()
      ctx.arc(sx, sy, s.size, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  }

  public renderFieldParticles(
    ctx: CanvasRenderingContext2D,
    camera: CameraController,
    fieldModeActive: boolean,
  ): void {
    if (this.fieldParticles.length === 0) return

    const { width, height } = camera.getViewport()
    ctx.save()
    ctx.lineCap = 'round'

    for (let i = 0; i < this.fieldParticles.length; i++) {
      const p = this.fieldParticles[i]!
      const pos = camera.worldToScreen(p.x, p.y)
      if (pos.x < -20 || pos.x > width + 20 || pos.y < -20 || pos.y > height + 20) continue

      // Smooth fade-in and fade-out envelope over particle life
      const lifeRatio = p.life / p.maxLife
      const envelope = Math.sin(Math.min(1, Math.max(0, lifeRatio)) * Math.PI)
      const alpha = p.alpha * envelope * (fieldModeActive ? 1.25 : 0.85)
      if (alpha < 0.015) continue

      // Short velocity-aligned micro-streak gives a refined scientific flow aesthetic
      const speed = Math.hypot(p.vx, p.vy)
      const streak = Math.min(fieldModeActive ? 10 : 5.5, speed * 0.055 * camera.state.zoom)

      if (streak > 1.3 && speed > 4) {
        const nx = p.vx / speed
        const ny = p.vy / speed
        ctx.beginPath()
        ctx.moveTo(pos.x - nx * streak, pos.y - ny * streak)
        ctx.lineTo(pos.x, pos.y)
        ctx.strokeStyle = hexToRgba(p.tint, alpha)
        ctx.lineWidth = p.size * 0.85
        ctx.stroke()
      } else {
        ctx.fillStyle = hexToRgba(p.tint, alpha)
        ctx.beginPath()
        ctx.arc(pos.x, pos.y, p.size, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    ctx.restore()
  }
}
