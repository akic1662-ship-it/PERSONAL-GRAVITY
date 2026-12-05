import {
  Application,
  Container,
  Graphics,
  Particle,
  ParticleContainer,
  Rectangle,
  Sprite,
  Texture,
} from 'pixi.js'
import { createSeededRandom } from '../generator/seedRandom'
import type { CameraController } from '../interaction/cameraController'
import { cursorMassPoint } from '../interaction/cursorState'
import { SeededSimplex2D } from '../math/noise'
import type { MotionConfig, RevealEnvelope, TechnogenicClocks } from '../motion/motionConfig'
import { sampleFieldAcceleration, type GravityOptions } from '../physics/gravity'
import type {
  CelestialBody,
  SignatureConfig,
  SignatureParticleDistribution,
  Vec2,
} from '../../types/universe'
import {
  createGravitationalLensingFilter,
  type GravitationalLensingHandle,
  type LensingWellUniform,
} from './shaders/gravitationalLensingFilter'
import { TechnogenicGpuBodyRig } from './shaders/technogenicBodyShader'

interface SculptStreamImpulse {
  screenX: number
  screenY: number
  colorHex: string
  count: number
}

const pendingSculptStreams: SculptStreamImpulse[] = []

export function emitCosmicSculptStream(
  screenX: number,
  screenY: number,
  colorHex: string,
  count = 34,
): void {
  pendingSculptStreams.push({ screenX, screenY, colorHex, count })
  if (pendingSculptStreams.length > 16) pendingSculptStreams.shift()
}

export interface CosmicQualityTier {
  name: 'high' | 'balanced' | 'mobile'
  maxDpr: number
  deepSpaceCount: number
  cosmicDustCount: number
  flowFieldCount: number
  orbitalRingCount: number
  orbitalWakeCount: number
  stellarEnergyCount: number
  enableLensingShader: boolean
}

export interface CosmicPerfStats {
  tier: CosmicQualityTier['name']
  totalParticles: number
  rendererBackend: string
  lensingActive: boolean
  reducedMotion: boolean
}

const STAR_PALETTE = [0xf7efe2, 0xf0a8be, 0xf0964e, 0x9ec9ae, 0x7fa8d9, 0xa99ce0] as const
const DUST_PALETTE = [0x9ec9ae, 0xf0a8be, 0x7fa8d9, 0xa99ce0, 0xf0964e] as const
const FLOW_PALETTE = [0xf0a8be, 0xf0964e, 0xf7efe2, 0x9ec9ae, 0x7fa8d9, 0xeb9a82, 0xa99ce0] as const

function parseHexColor(hex: string): number {
  return parseInt(hex.replace('#', ''), 16) || 0xeae7e0
}

/**
 * Determine optimal particle density & shader tier from viewport area,
 * touch capability, and CPU core count to guarantee smooth mobile performance.
 */
export function resolveCosmicQualityTier(width: number, height: number): CosmicQualityTier {
  const isTouch =
    typeof window !== 'undefined' &&
    (window.matchMedia('(pointer: coarse)').matches || width < 720)
  const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4
  const area = width * height

  if (isTouch || width < 720 || cores <= 2) {
    return {
      name: 'mobile',
      maxDpr: 1.25,
      deepSpaceCount: 480,
      cosmicDustCount: 150,
      flowFieldCount: 300,
      orbitalRingCount: 200,
      orbitalWakeCount: 90,
      stellarEnergyCount: 80,
      enableLensingShader: true,
    }
  }

  if (area < 900_000 || cores <= 4) {
    return {
      name: 'balanced',
      maxDpr: 1.5,
      deepSpaceCount: 820,
      cosmicDustCount: 260,
      flowFieldCount: 520,
      orbitalRingCount: 340,
      orbitalWakeCount: 150,
      stellarEnergyCount: 130,
      enableLensingShader: true,
    }
  }

  return {
    name: 'high',
    maxDpr: 1.5,
    deepSpaceCount: 1180,
    cosmicDustCount: 340,
    flowFieldCount: 680,
    orbitalRingCount: 460,
    orbitalWakeCount: 200,
    stellarEnergyCount: 170,
    enableLensingShader: true,
  }
}

/**
 * GPU-accelerated PixiJS v8 WebGL Cosmic Particle & Gravitational Lensing Engine.
 * Runs with autoStart: false and is stepped & rendered strictly from the single
 * shared UniverseSimulation requestAnimationFrame loop.
 */
export class PixiCosmicLayer {
  private hostEl: HTMLElement
  private app: Application | null = null
  private ready = false
  private destroyed = false

  private width = 1280
  private height = 800
  private tier: CosmicQualityTier
  private reducedMotion = false
  private noise: SeededSimplex2D

  // Textures owned and freed on destroy
  private starTex: Texture | null = null
  private dustTex: Texture | null = null
  private streakTex: Texture | null = null
  private orbTex: Texture | null = null
  private nebulaTex: Texture | null = null

  // Scene containers
  private lensedGroup: Container | null = null
  private backdropGfx: Graphics | null = null
  private nebulaSprite: Sprite | null = null
  private starContainer: ParticleContainer<Particle> | null = null
  private dustContainer: ParticleContainer<Particle> | null = null
  private flowContainer: ParticleContainer<Particle> | null = null
  private orbitalContainer: ParticleContainer<Particle> | null = null
  private technogenicRig: TechnogenicGpuBodyRig | null = null
  private energyContainer: ParticleContainer<Particle> | null = null
  private lensing: GravitationalLensingHandle | null = null

  // System 1: Deep Space 3-layer Parallax Starfield pools
  private starParticles: Particle[] = []
  private starX = new Float32Array(0)
  private starY = new Float32Array(0)
  private starParallax = new Float32Array(0)
  private starDriftX = new Float32Array(0)
  private starDriftY = new Float32Array(0)
  private starBaseAlpha = new Float32Array(0)
  private starTwinkleFreq = new Float32Array(0)
  private starTwinklePhase = new Float32Array(0)

  // System 2: Cosmic Dust pools (world space)
  private dustParticles: Particle[] = []
  private dustX = new Float32Array(0)
  private dustY = new Float32Array(0)
  private dustVx = new Float32Array(0)
  private dustVy = new Float32Array(0)
  private dustBaseAlpha = new Float32Array(0)
  private dustPhase = new Float32Array(0)

  // System 6: Generative Flow Field pools (world space, Curl Noise)
  private flowParticles: Particle[] = []
  private flowX = new Float32Array(0)
  private flowY = new Float32Array(0)
  private flowVx = new Float32Array(0)
  private flowVy = new Float32Array(0)
  private flowLife = new Float32Array(0)
  private flowMaxLife = new Float32Array(0)
  private flowBaseAlpha = new Float32Array(0)

  // System 3: Orbital Particles (Ring Orbiters + Wake Trail Motes)
  private orbParticles: Particle[] = []
  private ringCount = 0
  private ringBodyIdx = new Uint8Array(0)
  private ringAngle = new Float32Array(0)
  private ringAngSpeed = new Float32Array(0)
  private ringRadiusMul = new Float32Array(0)
  private ringEcc = new Float32Array(0)
  private ringTilt = new Float32Array(0)
  private ringBaseAlpha = new Float32Array(0)
  private ringBaseScale = new Float32Array(0)

  private wakeHead = 0
  private wakeX = new Float32Array(0)
  private wakeY = new Float32Array(0)
  private wakeVx = new Float32Array(0)
  private wakeVy = new Float32Array(0)
  private wakeLife = new Float32Array(0)
  private wakeMaxLife = new Float32Array(0)
  private wakeBaseAlpha = new Float32Array(0)
  private wakeBaseScale = new Float32Array(0)
  private wakeEmitAccum = new Float32Array(8)
  private prevBodyX = new Float32Array(8)
  private prevBodyY = new Float32Array(8)
  private hasPrevBodyPos = false

  // System 4: Stellar Energy GPU Eruptions & Corona Embers
  private energyParticles: Particle[] = []
  private enBodyIdx = new Uint8Array(0)
  private enX = new Float32Array(0)
  private enY = new Float32Array(0)
  private enVx = new Float32Array(0)
  private enVy = new Float32Array(0)
  private enLife = new Float32Array(0)
  private enMaxLife = new Float32Array(0)
  private enBaseScale = new Float32Array(0)
  private enBaseAlpha = new Float32Array(0)

  // Reusable scratch objects (zero per-frame allocations)
  private curlScratch: Vec2 = { x: 0, y: 0 }
  private gravScratch: Vec2 = { x: 0, y: 0 }
  private wellsScratch: LensingWellUniform[] = [
    { normX: 0.5, normY: 0.5, strength: 0, radius: 0.05 },
    { normX: 0.5, normY: 0.5, strength: 0, radius: 0.05 },
    { normX: 0.5, normY: 0.5, strength: 0, radius: 0.05 },
    { normX: 0.5, normY: 0.5, strength: 0, radius: 0.05 },
  ]
  private seed: string
  private particleDist: SignatureParticleDistribution = 'centered'
  private dustDensityMul = 1.0
  private lensingStrengthMul = 1.0
  private distCenter: Vec2 = { x: 0, y: 0 }

  constructor(
    hostEl: HTMLElement,
    seed: string,
    width: number,
    height: number,
    reducedMotion: boolean,
    signature?: SignatureConfig,
  ) {
    this.hostEl = hostEl
    this.seed = seed
    this.width = Math.max(1, Math.floor(width))
    this.height = Math.max(1, Math.floor(height))
    this.reducedMotion = reducedMotion
    this.tier = resolveCosmicQualityTier(this.width, this.height)
    this.noise = new SeededSimplex2D(signature ? `${seed}::${signature.id}` : seed)
    if (signature) {
      this.particleDist = signature.particleDistribution
      this.dustDensityMul = signature.dustDensity
      this.lensingStrengthMul = signature.lensingStrength
    }
  }

  public isReady(): boolean {
    return this.ready && !this.destroyed
  }

  /**
   * Re-seed and reconfigure existing GPU ParticleContainer pools cleanly when
   * switching Cosmic Signatures, 7D scores, or seed — zero WebGL context rebuilds.
   */
  public reconfigure(seed: string, bodies: readonly CelestialBody[], signature: SignatureConfig): void {
    this.seed = `${seed}::${signature.id}`
    this.noise = new SeededSimplex2D(this.seed)
    this.particleDist = signature.particleDistribution
    this.dustDensityMul = signature.dustDensity
    this.lensingStrengthMul = signature.lensingStrength

    const primary = bodies[0]
    this.distCenter =
      signature.particleDistribution === 'off-axis-shifted' && primary
        ? { x: primary.position.x * 0.65, y: primary.position.y * 0.65 }
        : { x: 0, y: 0 }

    if (!this.ready || !this.app) return

    this.dustContainer?.removeParticles()
    this.flowContainer?.removeParticles()
    this.orbitalContainer?.removeParticles()
    this.energyContainer?.removeParticles()

    this.initCosmicDustPool(bodies)
    this.initFlowFieldPool(bodies)
    this.initOrbitalPool(bodies)
    this.initStellarEnergyPool(bodies)
  }

  public setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced
    if (this.lensing) {
      this.lensing.filter.enabled = !reduced && this.tier.enableLensingShader
    }
  }

  public getStats(): CosmicPerfStats {
    const total =
      this.starParticles.length +
      this.dustParticles.length +
      this.flowParticles.length +
      this.orbParticles.length +
      this.energyParticles.length
    return {
      tier: this.tier.name,
      totalParticles: total,
      rendererBackend: this.app?.renderer?.name ?? 'fallback-2d',
      lensingActive: Boolean(this.lensing?.filter.enabled),
      reducedMotion: this.reducedMotion,
    }
  }

  /**
   * Initialize PixiJS v8 WebGL Application asynchronously.
   * Gracefully no-ops if WebGL is unavailable so the Canvas 2D layer stays 100% functional.
   */
  public async init(bodies: readonly CelestialBody[]): Promise<boolean> {
    if (this.destroyed) return false

    try {
      const app = new Application()
      const resolution = Math.min(window.devicePixelRatio || 1, this.tier.maxDpr)
      await app.init({
        width: this.width,
        height: this.height,
        resolution,
        autoDensity: true,
        backgroundColor: 0x06070a,
        antialias: false,
        preference: 'webgl',
        autoStart: false,
        powerPreference: 'high-performance',
      })

      if (this.destroyed) {
        app.destroy(true, { children: true, texture: true, textureSource: true })
        return false
      }

      this.app = app
      const view = app.canvas
      view.id = 'cosmic-webgl-canvas'
      view.setAttribute('aria-hidden', 'true')
      view.style.position = 'fixed'
      view.style.inset = '0'
      view.style.width = '100%'
      view.style.height = '100%'
      view.style.display = 'block'
      view.style.pointerEvents = 'none'
      view.style.zIndex = '0'
      view.addEventListener('webglcontextlost', this.handleContextLost, false)
      view.addEventListener('webglcontextrestored', this.handleContextRestored, false)
      this.hostEl.prepend(view)

      this.createSpriteTextures()
      this.buildSceneGraph(bodies)
      this.ready = true
      return true
    } catch {
      // Graceful fallback: Canvas 2D renderer paints dark void if WebGL fails
      this.ready = false
      return false
    }
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault()
    this.ready = false
  }

  private handleContextRestored = (): void => {
    if (!this.destroyed && this.app) {
      this.ready = true
      this.redrawBackdrop()
    }
  }

  private createSpriteTextures(): void {
    // 1. Crisp astronomical star pinpoint with subtle airy diffraction disc
    this.starTex = this.bakeRadialTexture(24, [
      [0, 'rgba(255,255,255,1)'],
      [0.22, 'rgba(255,255,255,0.85)'],
      [0.52, 'rgba(255,255,255,0.2)'],
      [1, 'rgba(255,255,255,0)'],
    ])

    // 2. Silky volumetric cosmic mist wisp (soft feathered glow, zero confetti)
    this.dustTex = this.bakeRadialTexture(72, [
      [0, 'rgba(255,255,255,0.38)'],
      [0.36, 'rgba(255,255,255,0.16)'],
      [0.72, 'rgba(255,255,255,0.04)'],
      [1, 'rgba(255,255,255,0)'],
    ])

    // 3. Delicate fine luminous stardust speck (clean ethereal glow, zero messy confetti)
    this.streakTex = this.bakeRadialTexture(16, [
      [0, 'rgba(255,255,255,0.96)'],
      [0.28, 'rgba(255,255,255,0.52)'],
      [0.65, 'rgba(255,255,255,0.12)'],
      [1, 'rgba(255,255,255,0)'],
    ])

    // 4. Crisp luminous orbital stardust mote
    this.orbTex = this.bakeRadialTexture(18, [
      [0, 'rgba(255,255,255,1)'],
      [0.35, 'rgba(255,255,255,0.65)'],
      [0.72, 'rgba(255,255,255,0.14)'],
      [1, 'rgba(255,255,255,0)'],
    ])
  }

  private bakeRadialTexture(size: number, stops: readonly [number, string][]): Texture {
    const c = document.createElement('canvas')
    c.width = size
    c.height = size
    const ctx = c.getContext('2d')!
    const half = size * 0.5
    const g = ctx.createRadialGradient(half, half, 0, half, half, half)
    for (const [offset, color] of stops) {
      g.addColorStop(offset, color)
    }
    ctx.fillStyle = g
    ctx.fillRect(0, 0, size, size)
    return Texture.from(c)
  }

  private buildSceneGraph(bodies: readonly CelestialBody[]): void {
    const app = this.app
    if (!app || !this.starTex || !this.dustTex || !this.streakTex || !this.orbTex) return

    const screenRect = new Rectangle(0, 0, this.width, this.height)

    // Deep obsidian base inside lensedGroup so background stars & dust warp over true dark void
    this.lensedGroup = new Container()
    this.lensedGroup.filterArea = screenRect

    this.backdropGfx = new Graphics()
    this.lensedGroup.addChild(this.backdropGfx)

    this.nebulaTex = this.createNebulaTexture()
    this.nebulaSprite = new Sprite(this.nebulaTex)
    this.nebulaSprite.blendMode = 'screen'
    this.lensedGroup.addChild(this.nebulaSprite)
    this.redrawBackdrop()

    // 1. Deep Space 3-Layer Parallax Starfield
    this.starContainer = new ParticleContainer<Particle>({
      texture: this.starTex,
      boundsArea: screenRect,
      dynamicProperties: { position: true, color: true, vertex: false, rotation: false, uvs: false },
    })
    this.starContainer.blendMode = 'add'
    this.initDeepSpacePool()
    this.lensedGroup.addChild(this.starContainer)

    // 2. Cosmic Dust (Soft noise-driven clouds & gravity-influenced wisps)
    this.dustContainer = new ParticleContainer<Particle>({
      texture: this.dustTex,
      boundsArea: screenRect,
      dynamicProperties: { position: true, color: true, vertex: false, rotation: false, uvs: false },
    })
    this.dustContainer.blendMode = 'screen'
    this.initCosmicDustPool(bodies)
    this.lensedGroup.addChild(this.dustContainer)

    // 6. Generative Flow Field (Curl-Noise velocity-aligned streams)
    this.flowContainer = new ParticleContainer<Particle>({
      texture: this.streakTex,
      boundsArea: screenRect,
      dynamicProperties: { position: true, color: true, vertex: false, rotation: true, uvs: false },
    })
    this.flowContainer.blendMode = 'add'
    this.initFlowFieldPool(bodies)
    this.lensedGroup.addChild(this.flowContainer)

    // 5. Real GLSL Gravitational Lensing Filter applied to background + stars + dust + flow field!
    if (this.tier.enableLensingShader) {
      this.lensing = createGravitationalLensingFilter()
      this.lensing.filter.enabled = !this.reducedMotion
      this.lensedGroup.filters = [this.lensing.filter]
    }
    app.stage.addChild(this.lensedGroup)

    // 3. Orbital Particles (Foreground rings & wake trails — rendered above lensing so orbits stay crisp)
    this.orbitalContainer = new ParticleContainer<Particle>({
      texture: this.orbTex,
      boundsArea: screenRect,
      dynamicProperties: { position: true, color: true, vertex: true, rotation: false, uvs: false },
    })
    this.orbitalContainer.blendMode = 'add'
    this.initOrbitalPool(bodies)
    app.stage.addChild(this.orbitalContainer)

    // 3b. Technogenic Celestial Bodies V2 GPU Shader Layer (Layers 1-3: Core, Dual-Shell, Digital Grid)
    this.technogenicRig = new TechnogenicGpuBodyRig()
    app.stage.addChild(this.technogenicRig.container)

    // 4. Stellar Energy GPU Eruptions & Corona Embers
    this.energyContainer = new ParticleContainer<Particle>({
      texture: this.orbTex,
      boundsArea: screenRect,
      dynamicProperties: { position: true, color: true, vertex: true, rotation: false, uvs: false },
    })
    this.energyContainer.blendMode = 'add'
    this.initStellarEnergyPool(bodies)
    app.stage.addChild(this.energyContainer)
  }

  /**
   * Layer 1 · DEEP SPACE: Feathered long-exposure galactic dust band & subtle distant nebula.
   * Uses smooth multi-stop radial gradients (zero hard vector edges, strictly obsidian/ash/slate).
   */
  private createNebulaTexture(): Texture {
    const gw = 320
    const gh = 220
    const off = document.createElement('canvas')
    off.width = gw
    off.height = gh
    const octx = off.getContext('2d')!
    const img = octx.createImageData(gw, gh)
    const data = img.data

    const smoothstep = (e0: number, e1: number, x: number): number => {
      const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)))
      return t * t * (3 - 2 * t)
    }

    for (let y = 0; y < gh; y++) {
      const v = y / gh
      for (let x = 0; x < gw; x++) {
        const u = x / gw
        const edgeDist = Math.hypot((u - 0.5) * 1.08, (v - 0.5) * 1.08)
        const edgeFalloff = Math.exp(-edgeDist * edgeDist * 1.65)

        // Smooth domain-warped atmospheric silk (no ridge creases, no pixelated stipple)
        const warpX = this.noise.fbm2D(u * 1.6 + 1.1, v * 1.6 - 0.8, 2) * 0.22
        const warpY = this.noise.fbm2D(u * 1.6 - 3.4, v * 1.6 + 2.7, 2) * 0.22
        const wu = u + warpX
        const wv = v + warpY

        const macro = 0.5 + 0.5 * this.noise.fbm2D(wu * 1.45, wv * 1.45, 3)
        const softVeil = 0.5 + 0.5 * this.noise.fbm2D(wu * 2.6 + 4.2, wv * 2.6 - 2.1, 2)

        // Diagonal sweeping silk ribbon across the canvas for immediate artistic composition
        const diag = (u - 0.5) * 0.72 + (v - 0.5) * 0.68
        const silkBand = Math.exp(-diag * diag * 7.5) * (0.45 + 0.55 * softVeil)

        const cloudDensity =
          (smoothstep(0.32, 0.86, macro) * 0.65 + silkBand * 0.62) * edgeFalloff

        // Rich romantic hue blending: Velvet Indigo <-> Dusty Rose-Plum <-> Twilight Teal <-> Warm Gold
        const hueA = smoothstep(0.20, 0.82, 0.5 + 0.5 * this.noise.fbm2D(wu * 1.5 + 6.1, wv * 1.5 - 2.3, 2))
        const warmGold = smoothstep(0.56, 0.92, silkBand * 0.8 + softVeil * 0.32)

        const r = Math.min(255, Math.round(7 + cloudDensity * (24 + hueA * 46) + warmGold * 26))
        const g = Math.min(255, Math.round(8 + cloudDensity * (15 + (1 - hueA) * 28) + warmGold * 18))
        const b = Math.min(255, Math.round(18 + cloudDensity * (44 + (1 - hueA) * 24) + warmGold * 10))
        const a = Math.min(255, Math.round(cloudDensity * 0.42 * 255))

        const idx = (y * gw + x) * 4
        data[idx] = r
        data[idx + 1] = g
        data[idx + 2] = b
        data[idx + 3] = a
      }
    }
    octx.putImageData(img, 0, 0)

    const sizeW = 960
    const sizeH = 660
    const c = document.createElement('canvas')
    c.width = sizeW
    c.height = sizeH
    const ctx = c.getContext('2d')!
    ctx.clearRect(0, 0, sizeW, sizeH)
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(off, 0, 0, sizeW, sizeH)

    // Soft multi-hued atmospheric blooms so the background feels luminous & painterly
    const rng = createSeededRandom(`${this.seed}-galaxies`)
    const blooms = [
      { x: 0.28, y: 0.34, rx: 240, ry: 170, rot: -0.35, color: '112, 74, 158', alpha: 0.14 },
      { x: 0.72, y: 0.64, rx: 250, ry: 175, rot: 0.42, color: '158, 76, 128', alpha: 0.12 },
      { x: 0.52, y: 0.48, rx: 280, ry: 210, rot: 0.12, color: '54, 112, 148', alpha: 0.10 },
      { x: 0.46, y: 0.56, rx: 190, ry: 140, rot: -0.22, color: '188, 136, 86', alpha: 0.08 },
    ]
    ctx.save()
    ctx.globalCompositeOperation = 'screen'
    for (const b of blooms) {
      const bx = (b.x + rng.range(-0.05, 0.05)) * sizeW
      const by = (b.y + rng.range(-0.05, 0.05)) * sizeH
      ctx.save()
      ctx.translate(bx, by)
      ctx.rotate(b.rot)
      ctx.scale(1, b.ry / b.rx)
      const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, b.rx)
      grad.addColorStop(0, `rgba(${b.color}, ${b.alpha})`)
      grad.addColorStop(0.5, `rgba(${b.color}, ${b.alpha * 0.38})`)
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)')
      ctx.fillStyle = grad
      ctx.beginPath()
      ctx.arc(0, 0, b.rx, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }

    // Scatter 14 delicate 4-point astronomical fine-art diffraction hero stars
    const starTints = ['255, 240, 224', '214, 228, 255', '246, 206, 232', '255, 228, 184']
    for (let s = 0; s < 14; s++) {
      const sx = rng.range(0.06, 0.94) * sizeW
      const sy = rng.range(0.06, 0.94) * sizeH
      const len = rng.range(3.8, 7.8)
      const tint = starTints[s % starTints.length]!
      const alpha = rng.range(0.20, 0.42)

      const halo = ctx.createRadialGradient(sx, sy, 0, sx, sy, len * 0.75)
      halo.addColorStop(0, `rgba(${tint}, ${alpha * 0.75})`)
      halo.addColorStop(1, 'rgba(0, 0, 0, 0)')
      ctx.fillStyle = halo
      ctx.beginPath()
      ctx.arc(sx, sy, len * 0.75, 0, Math.PI * 2)
      ctx.fill()

      ctx.strokeStyle = `rgba(${tint}, ${alpha * 0.55})`
      ctx.lineWidth = 0.42
      ctx.beginPath()
      ctx.moveTo(sx - len, sy)
      ctx.lineTo(sx + len, sy)
      ctx.moveTo(sx, sy - len)
      ctx.lineTo(sx, sy + len)
      ctx.stroke()
    }
    ctx.restore()

    return Texture.from(c)
  }

  private redrawBackdrop(): void {
    if (this.backdropGfx) {
      this.backdropGfx.clear()
      this.backdropGfx.rect(0, 0, this.width, this.height).fill(0x080b13)
    }
    if (this.nebulaSprite) {
      this.nebulaSprite.width = this.width
      this.nebulaSprite.height = this.height
    }
  }

  /**
   * System 1: DEEP SPACE PARTICLES
   * 3 depth layers (far / mid / near) with natural Simplex galactic band clustering,
   * varied drift velocities, subtle parallax, and slow independent starlight scintillation.
   */
  private initDeepSpacePool(): void {
    if (!this.starContainer || !this.starTex) return
    const n = this.tier.deepSpaceCount
    const rng = createSeededRandom(`${this.seed}-deepspace`)

    this.starParticles = []
    this.starX = new Float32Array(n)
    this.starY = new Float32Array(n)
    this.starParallax = new Float32Array(n)
    this.starDriftX = new Float32Array(n)
    this.starDriftY = new Float32Array(n)
    this.starBaseAlpha = new Float32Array(n)
    this.starTwinkleFreq = new Float32Array(n)
    this.starTwinklePhase = new Float32Array(n)

    for (let i = 0; i < n; i++) {
      // Rejection-sample using Simplex FBM + subtle diagonal galactic plane for natural density clusters
      let nx = rng.next()
      let ny = rng.next()
      for (let attempt = 0; attempt < 4; attempt++) {
        const bandDist = Math.abs((nx - 0.5) * 0.72 + (ny - 0.5) * 0.95)
        const galacticBand = Math.exp(-bandDist * bandDist * 6.5)
        const cluster = 0.5 + 0.5 * this.noise.fbm2D(nx * 3.8 + 1.2, ny * 3.8 - 0.7, 3)
        const densityProb = 0.22 + galacticBand * 0.45 + cluster * 0.45
        if (rng.next() < densityProb) break
        nx = rng.next()
        ny = rng.next()
      }

      // Layer distribution: 68% far, 24% mid, 8% near anchor stars
      const u = i / n
      let layer: 0 | 1 | 2 = 0
      if (u > 0.92) layer = 2
      else if (u > 0.68) layer = 1

      const parallax = layer === 0 ? rng.range(0.015, 0.04) : layer === 1 ? rng.range(0.07, 0.13) : rng.range(0.18, 0.28)
      const driftMag = layer === 0 ? rng.range(0.3, 1.0) : layer === 1 ? rng.range(1.4, 3.4) : rng.range(3.8, 7.6)
      const driftAng = -0.45 + rng.range(-0.35, 0.35)
      const scale = layer === 0 ? rng.range(0.05, 0.105) : layer === 1 ? rng.range(0.105, 0.18) : rng.range(0.17, 0.27)
      const baseAlpha = layer === 0 ? rng.range(0.09, 0.24) : layer === 1 ? rng.range(0.18, 0.38) : rng.range(0.28, 0.52)

      this.starX[i] = nx * this.width
      this.starY[i] = ny * this.height
      this.starParallax[i] = parallax
      this.starDriftX[i] = Math.cos(driftAng) * driftMag
      this.starDriftY[i] = Math.sin(driftAng) * driftMag
      this.starBaseAlpha[i] = baseAlpha
      this.starTwinkleFreq[i] = rng.range(0.28, 1.15)
      this.starTwinklePhase[i] = rng.range(0, Math.PI * 2)

      const p = new Particle({
        texture: this.starTex,
        x: this.starX[i]!,
        y: this.starY[i]!,
        scaleX: scale,
        scaleY: scale,
        anchorX: 0.5,
        anchorY: 0.5,
        tint: STAR_PALETTE[rng.int(0, STAR_PALETTE.length - 1)]!,
        alpha: baseAlpha,
      })
      this.starParticles.push(p)
    }

    this.starContainer.addParticle(...this.starParticles)
  }

  /**
   * System 2: COSMIC DUST
   * Soft, localized mineral dust veils shaped by the active signature's
   * particleDistribution (spiral arms, binary bridge, off-axis shift, deep well, sparse drift).
   */
  private initCosmicDustPool(bodies: readonly CelestialBody[]): void {
    if (!this.dustContainer || !this.dustTex) return
    const n = Math.max(24, Math.round(this.tier.cosmicDustCount * this.dustDensityMul))
    const rng = createSeededRandom(`${this.seed}-cosmicdust`)

    this.dustParticles = []
    this.dustX = new Float32Array(n)
    this.dustY = new Float32Array(n)
    this.dustVx = new Float32Array(n)
    this.dustVy = new Float32Array(n)
    this.dustBaseAlpha = new Float32Array(n)
    this.dustPhase = new Float32Array(n)

    const distMode = this.particleDist
    const cx = this.distCenter.x
    const cy = this.distCenter.y

    for (let i = 0; i < n; i++) {
      let wx = 0
      let wy = 0
      let armDensityBoost = 1.0

      if (distMode === 'spiral-arms') {
        // Large-scale 2 primary + 2 secondary logarithmic galactic dust arms spanning up to 680 world units
        const uArm = rng.next()
        const arm = uArm < 0.36 ? 0 : uArm < 0.72 ? 1 : uArm < 0.86 ? 2 : 3
        const isPrimaryArm = arm < 2
        armDensityBoost = isPrimaryArm ? 1.38 : 0.78
        const maxArmR = isPrimaryArm ? 670 : 510
        const r = 68 + Math.pow(rng.next(), 0.88) * (maxArmR - 68)
        const frac = (r - 68) / (maxArmR - 68)
        const armOffset = arm * (Math.PI * 0.5) + (isPrimaryArm ? 0 : 0.34)
        const pitch = frac * 3.25
        const spread = (isPrimaryArm ? 0.20 : 0.32) * (0.55 + frac * 0.75)
        const ang = armOffset + pitch + rng.range(-spread, spread)
        wx = Math.cos(ang) * r
        wy = Math.sin(ang) * r
      } else if (distMode === 'binary-bridge' && bodies.length >= 2 && rng.chance(0.68)) {
        // Twin local halos + S-curved tidal dust bridge across the shared barycenter
        const t = rng.next()
        const b0 = bodies[0]!
        const b1 = bodies[1]!
        const dx = b1.position.x - b0.position.x
        const dy = b1.position.y - b0.position.y
        const dist = Math.hypot(dx, dy) || 1
        const nx = -dy / dist
        const ny = dx / dist
        const curveOff = Math.sin(t * Math.PI * 2) * dist * 0.16
        const jitterR = rng.range(12, 138)
        const ja = rng.range(0, Math.PI * 2)
        wx = b0.position.x * (1 - t) + b1.position.x * t + nx * curveOff + Math.cos(ja) * jitterR
        wy = b0.position.y * (1 - t) + b1.position.y * t + ny * curveOff + Math.sin(ja) * jitterR
      } else if (distMode === 'multi-node' && bodies.length >= 3 && rng.chance(0.72)) {
        const host = bodies[i % Math.min(3, bodies.length)]!
        const r = rng.range(34, 215)
        const ang = rng.range(0, Math.PI * 2)
        wx = host.position.x + Math.cos(ang) * r
        wy = host.position.y + Math.sin(ang) * r
      } else if (distMode === 'well-infall') {
        const ang = rng.range(0, Math.PI * 2)
        const r = 48 + Math.pow(rng.next(), 1.3) * 370
        wx = Math.cos(ang) * r
        wy = Math.sin(ang) * r
      } else if (distMode === 'off-axis-shifted') {
        // Concentrated focal cloud around displaced primary + directional tail sweeping into negative space
        const tailFrac = Math.pow(rng.next(), 1.25)
        const axis = -0.32 + rng.range(-0.48, 0.48) * (0.4 + tailFrac)
        const r = 42 + tailFrac * 560
        wx = cx + Math.cos(axis) * r
        wy = cy + Math.sin(axis) * r
      } else if (distMode === 'sparse-drift') {
        const ang = rng.range(0, Math.PI * 2)
        const r = 160 + Math.pow(rng.next(), 0.72) * 820
        wx = Math.cos(ang) * r
        wy = Math.sin(ang) * r
      } else {
        // Standard Simplex FBM clustered distribution (centered / chaotic)
        for (let a = 0; a < 5; a++) {
          const ang = rng.range(0, Math.PI * 2)
          const rad = 75 + Math.pow(rng.next(), 0.78) * 740
          wx = cx + Math.cos(ang) * rad
          wy = cy + Math.sin(ang) * rad
          const nVal = 0.5 + 0.5 * this.noise.fbm2D(wx * 0.0022, wy * 0.0022, 3)
          if (rng.next() < nVal * 1.15) break
        }
      }

      const isVeil = i < n * 0.3
      const scale = isVeil ? rng.range(0.75, 1.55) : rng.range(0.14, 0.44)
      const aspect = isVeil ? rng.range(0.75, 1.35) : rng.range(0.45, 1.55)
      const alpha =
        (isVeil ? rng.range(0.018, 0.045) : rng.range(0.052, 0.135)) *
        armDensityBoost *
        (distMode === 'sparse-drift' ? 0.72 : 1.0)

      this.dustX[i] = wx
      this.dustY[i] = wy
      this.dustVx[i] = rng.range(-4, 4)
      this.dustVy[i] = rng.range(-4, 4)
      this.dustBaseAlpha[i] = alpha
      this.dustPhase[i] = rng.range(0, Math.PI * 2)

      const p = new Particle({
        texture: this.dustTex,
        x: 0,
        y: 0,
        scaleX: scale * aspect,
        scaleY: scale / Math.sqrt(aspect),
        rotation: rng.range(0, Math.PI * 2),
        anchorX: 0.5,
        anchorY: 0.5,
        tint: DUST_PALETTE[rng.int(0, DUST_PALETTE.length - 1)]!,
        alpha,
      })
      this.dustParticles.push(p)
    }

    this.dustContainer.addParticle(...this.dustParticles)
  }

  /**
   * System 6: GENERATIVE FLOW FIELD
   * Non-repeating divergence-free Curl-Noise particle streams shaped by the
   * active signature topology (multi-arm spiral currents, deep-well curvature, etc.).
   */
  private initFlowFieldPool(bodies: readonly CelestialBody[]): void {
    if (!this.flowContainer || !this.streakTex) return
    const densityScale = this.particleDist === 'sparse-drift' ? 0.65 : this.particleDist === 'spiral-arms' ? 1.18 : 1.0
    const n = Math.max(40, Math.round(this.tier.flowFieldCount * densityScale))
    const rng = createSeededRandom(`${this.seed}-flowfield`)

    this.flowParticles = []
    this.flowX = new Float32Array(n)
    this.flowY = new Float32Array(n)
    this.flowVx = new Float32Array(n)
    this.flowVy = new Float32Array(n)
    this.flowLife = new Float32Array(n)
    this.flowMaxLife = new Float32Array(n)
    this.flowBaseAlpha = new Float32Array(n)

    const distMode = this.particleDist
    const cx = this.distCenter.x
    const cy = this.distCenter.y

    for (let i = 0; i < n; i++) {
      let wx = 0
      let wy = 0
      let ivx = 0
      let ivy = 0

      let hostTint: number | null = null
      if (distMode === 'spiral-arms') {
        const uArm = rng.next()
        const arm = uArm < 0.5 ? 0 : uArm < 0.82 ? 1 : 2
        const r = 64 + Math.pow(rng.next(), 0.96) * 480
        const ang = arm * ((Math.PI * 2) / 3) + 2.25 * Math.log(r / 55) + rng.range(-0.28, 0.28)
        wx = Math.cos(ang) * r
        wy = Math.sin(ang) * r
        ivx = -Math.sin(ang) * 18
        ivy = Math.cos(ang) * 18
      } else if (distMode === 'well-infall') {
        const ang = rng.range(0, Math.PI * 2)
        const r = 52 + Math.pow(rng.next(), 1.15) * 410
        wx = Math.cos(ang) * r
        wy = Math.sin(ang) * r
        ivx = -Math.sin(ang) * 14
        ivy = Math.cos(ang) * 14
      } else if (distMode === 'multi-node' && bodies.length >= 3 && rng.chance(0.58)) {
        const host = bodies[i % Math.min(4, bodies.length)]!
        const ang = rng.range(0, Math.PI * 2)
        const r = 24 + Math.pow(rng.next(), 1.3) * 165
        wx = host.position.x + Math.cos(ang) * r
        wy = host.position.y + Math.sin(ang) * r
        hostTint = parseHexColor(rng.chance(0.5) ? host.visual.coreColor : host.visual.midColor)
      } else if (bodies.length > 0 && rng.chance(0.78)) {
        // Dedicated asymmetric particle clouds centered on each of the 7 foreground bodies
        const pickPrimary = rng.chance(0.38)
        const host = pickPrimary ? bodies[0]! : bodies[1 + (i % Math.max(1, bodies.length - 1))] ?? bodies[0]!
        const ang = rng.range(0, Math.PI * 2)
        const isMain = host.hierarchyRank === 0
        // Asymmetric petal/cloud lobe modulation unique per body
        const lobe = 0.72 + 0.35 * Math.sin(ang * (2 + (host.hierarchyRank % 3)) + host.phase)
        const r = (isMain ? 24 + Math.pow(rng.next(), 1.45) * 195 : 16 + Math.pow(rng.next(), 1.35) * 105) * lobe
        wx = host.position.x + Math.cos(ang) * r
        wy = host.position.y + Math.sin(ang) * r
        const dir = host.hierarchyRank % 2 === 0 ? 1 : -1
        ivx = -Math.sin(ang) * (isMain ? 9 : 6) * dir
        ivy = Math.cos(ang) * (isMain ? 9 : 6) * dir
        hostTint = parseHexColor(rng.chance(0.58) ? host.visual.coreColor : host.visual.midColor)
      } else if (bodies.length >= 2) {
        // Loose stardust bridges flowing organically between foreground bodies
        const a = bodies[i % bodies.length]!
        const b = bodies[(i + 1 + (i % 2)) % bodies.length]!
        const t = rng.next()
        const dx = b.position.x - a.position.x
        const dy = b.position.y - a.position.y
        const dist = Math.hypot(dx, dy) || 1
        const nx = -dy / dist
        const ny = dx / dist
        const arc = Math.sin(t * Math.PI) * rng.range(-48, 48)
        wx = a.position.x * (1 - t) + b.position.x * t + nx * arc + rng.range(-28, 28)
        wy = a.position.y * (1 - t) + b.position.y * t + ny * arc + rng.range(-28, 28)
        hostTint = parseHexColor(t < 0.5 ? a.visual.midColor : b.visual.midColor)
      } else {
        // FBM-clustered outer clouds preserving dark negative space
        for (let a = 0; a < 4; a++) {
          const ang = rng.range(0, Math.PI * 2)
          const rad = 110 + Math.pow(rng.next(), 0.85) * 480
          wx = cx + Math.cos(ang) * rad
          wy = cy + Math.sin(ang) * rad
          const nVal = 0.5 + 0.5 * this.noise.fbm2D(wx * 0.0024, wy * 0.0024, 3)
          if (rng.next() < nVal * 1.1) break
        }
      }

      this.flowX[i] = wx
      this.flowY[i] = wy
      this.flowVx[i] = ivx
      this.flowVy[i] = ivy
      const maxL = rng.range(8.5, 18.0)
      this.flowMaxLife[i] = maxL
      this.flowLife[i] = rng.range(0, maxL)
      this.flowBaseAlpha[i] =
        (hostTint ? rng.range(0.30, 0.62) : rng.range(0.14, 0.32)) *
        (distMode === 'spiral-arms' ? 1.12 : distMode === 'sparse-drift' ? 0.85 : 1.0)

      const baseScale = hostTint ? rng.range(0.18, 0.46) : rng.range(0.12, 0.32)
      const aspect = rng.range(0.65, 1.45)
      const tint =
        hostTint && rng.chance(0.75)
          ? hostTint
          : FLOW_PALETTE[rng.int(0, FLOW_PALETTE.length - 1)]!

      const p = new Particle({
        texture: this.streakTex,
        x: 0,
        y: 0,
        scaleX: baseScale * aspect,
        scaleY: baseScale / Math.sqrt(aspect),
        rotation: rng.range(0, Math.PI * 2),
        anchorX: 0.5,
        anchorY: 0.5,
        tint,
        alpha: 0,
      })
      this.flowParticles.push(p)
    }

    this.flowContainer.addParticle(...this.flowParticles)
  }

  /**
   * System 3: ORBITAL PARTICLES
   * Mass-weighted planetary dust rings & orbiting micro-particles bound to each body,
   * plus a recycled wake-mote ring buffer trailing along live trajectories.
   */
  private initOrbitalPool(bodies: readonly CelestialBody[]): void {
    if (!this.orbitalContainer || !this.orbTex || bodies.length === 0) return
    const rng = createSeededRandom(`${this.seed}-orbital`)

    this.ringCount = this.tier.orbitalRingCount
    const wakeCount = this.tier.orbitalWakeCount
    const total = this.ringCount + wakeCount

    this.orbParticles = []
    this.ringBodyIdx = new Uint8Array(this.ringCount)
    this.ringAngle = new Float32Array(this.ringCount)
    this.ringAngSpeed = new Float32Array(this.ringCount)
    this.ringRadiusMul = new Float32Array(this.ringCount)
    this.ringEcc = new Float32Array(this.ringCount)
    this.ringTilt = new Float32Array(this.ringCount)
    this.ringBaseAlpha = new Float32Array(this.ringCount)
    this.ringBaseScale = new Float32Array(this.ringCount)

    // Distribute ring particles proportionally to body mass^1.15 so primary anchor gathers the richest dedicated halo
    // while each of the other 6 bodies retains its own clear particle gathering zone
    let massSum = 0
    for (const b of bodies) massSum += Math.pow(b.mass, 1.15)
    const cdf: number[] = []
    let accum = 0
    for (const b of bodies) {
      accum += Math.pow(b.mass, 1.15) / Math.max(1, massSum)
      cdf.push(accum)
    }

    for (let i = 0; i < this.ringCount; i++) {
      const pick = rng.next()
      let bIdx = cdf.findIndex((c) => pick <= c)
      if (bIdx < 0) bIdx = bodies.length - 1
      const host = bodies[bIdx]!
      const isPrimary = host.hierarchyRank === 0

      this.ringBodyIdx[i] = bIdx
      this.ringAngle[i] = rng.range(0, Math.PI * 2)
      const dir = host.hierarchyRank % 2 === 0 ? 1 : -1
      // Keplerian-inspired faster inner orbital dust, slower outer dust
      const rMul = isPrimary ? rng.range(1.22, 3.65) : rng.range(1.32, 2.85)
      this.ringRadiusMul[i] = rMul
      this.ringAngSpeed[i] = (dir * (1.15 / Math.pow(rMul, 1.15))) * rng.range(0.75, 1.25)
      this.ringEcc[i] = Math.max(0.28, 1 - host.visual.ringEccentricity * rng.range(0.65, 1.05))
      this.ringTilt[i] = host.visual.ringTilt + rng.range(-0.12, 0.12)
      this.ringBaseAlpha[i] = isPrimary
        ? rng.range(0.38, 0.78)
        : rng.range(0.24, 0.52) * (host.hierarchyRank === 1 ? 1.12 : 0.96)
      this.ringBaseScale[i] = isPrimary ? rng.range(0.09, 0.26) : rng.range(0.08, 0.21)

      const tint = parseHexColor(rng.chance(0.45) ? host.visual.coreColor : host.visual.midColor)
      this.orbParticles.push(
        new Particle({
          texture: this.orbTex,
          x: 0,
          y: 0,
          scaleX: this.ringBaseScale[i]!,
          scaleY: this.ringBaseScale[i]!,
          anchorX: 0.5,
          anchorY: 0.5,
          tint,
          alpha: 0,
        }),
      )
    }

    // Wake trail ring-buffer slots (initially dormant until bodies travel)
    this.wakeHead = 0
    this.wakeX = new Float32Array(wakeCount)
    this.wakeY = new Float32Array(wakeCount)
    this.wakeVx = new Float32Array(wakeCount)
    this.wakeVy = new Float32Array(wakeCount)
    this.wakeLife = new Float32Array(wakeCount)
    this.wakeMaxLife = new Float32Array(wakeCount)
    this.wakeBaseAlpha = new Float32Array(wakeCount)
    this.wakeBaseScale = new Float32Array(wakeCount)
    this.wakeLife.fill(99)
    this.wakeMaxLife.fill(1)
    this.hasPrevBodyPos = false

    for (let i = 0; i < wakeCount; i++) {
      this.orbParticles.push(
        new Particle({
          texture: this.orbTex,
          x: -9999,
          y: -9999,
          scaleX: 0.14,
          scaleY: 0.14,
          anchorX: 0.5,
          anchorY: 0.5,
          tint: 0xeae7e0,
          alpha: 0,
        }),
      )
    }

    if (this.orbParticles.length === total) {
      this.orbitalContainer.addParticle(...this.orbParticles)
    }
  }

  /**
   * System 4: STELLAR ENERGY (GPU Particle Eruptions & Corona Embers)
   * Emits restrained directional solar bursts & luminous corona motes tailored
   * to each celestial body's luminosity and energy archetype.
   */
  private initStellarEnergyPool(bodies: readonly CelestialBody[]): void {
    if (!this.energyContainer || !this.orbTex || bodies.length === 0) return
    const n = this.tier.stellarEnergyCount
    const rng = createSeededRandom(`${this.seed}-stellarenergy`)

    this.energyParticles = []
    this.enBodyIdx = new Uint8Array(n)
    this.enX = new Float32Array(n)
    this.enY = new Float32Array(n)
    this.enVx = new Float32Array(n)
    this.enVy = new Float32Array(n)
    this.enLife = new Float32Array(n)
    this.enMaxLife = new Float32Array(n)
    this.enBaseScale = new Float32Array(n)
    this.enBaseAlpha = new Float32Array(n)

    // Weight emissions toward luminous/energetic bodies (CR, AU, CO, ME)
    const weights = bodies.map((b) => {
      const archBoost =
        b.visual.coreArchetype === 'radiant'
          ? 2.4
          : b.visual.coreArchetype === 'beacon'
            ? 1.7
            : b.visual.coreArchetype === 'comet'
              ? 1.5
              : 1.0
      return b.luminosity * Math.sqrt(b.mass) * archBoost
    })
    const wSum = weights.reduce((a, b) => a + b, 0) || 1
    const cdf: number[] = []
    let accW = 0
    for (const w of weights) {
      accW += w / wSum
      cdf.push(accW)
    }

    for (let i = 0; i < n; i++) {
      const pick = rng.next()
      let bIdx = cdf.findIndex((c) => pick <= c)
      if (bIdx < 0) bIdx = 0
      const host = bodies[bIdx]!

      this.enBodyIdx[i] = bIdx
      const maxL = rng.range(1.4, 3.8)
      this.enMaxLife[i] = maxL
      this.enLife[i] = rng.range(0, maxL)
      this.enBaseScale[i] = rng.range(0.11, 0.28)
      this.enBaseAlpha[i] = rng.range(0.24, 0.58)
      this.respawnEnergyMote(i, host, rng.next(), rng.next(), true)

      const tint = parseHexColor(rng.chance(0.55) ? host.visual.coreColor : host.visual.midColor)
      this.energyParticles.push(
        new Particle({
          texture: this.orbTex,
          x: 0,
          y: 0,
          scaleX: this.enBaseScale[i]!,
          scaleY: this.enBaseScale[i]!,
          anchorX: 0.5,
          anchorY: 0.5,
          tint,
          alpha: 0,
        }),
      )
    }

    this.energyContainer.addParticle(...this.energyParticles)
  }

  private respawnEnergyMote(
    i: number,
    host: CelestialBody,
    u1: number,
    u2: number,
    initialPreAdvance = false,
  ): void {
    const isComet = host.visual.coreArchetype === 'comet'
    let angle = u1 * Math.PI * 2
    if (isComet) {
      // Comet sheds crystalline motes backward along its wake cone
      const backAng = Math.atan2(-host.velocity.y, -host.velocity.x)
      angle = backAng + (u1 - 0.5) * 0.72
    }

    const rStart = host.radius * (0.95 + u2 * 0.25)
    const speed =
      host.visual.coreArchetype === 'radiant'
        ? 18 + u2 * 26
        : isComet
          ? 24 + u2 * 32
          : 9 + u2 * 15

    this.enX[i] = host.position.x + Math.cos(angle) * rStart
    this.enY[i] = host.position.y + Math.sin(angle) * rStart
    this.enVx[i] = host.velocity.x * 0.45 + Math.cos(angle) * speed
    this.enVy[i] = host.velocity.y * 0.45 + Math.sin(angle) * speed

    if (initialPreAdvance) {
      const age = this.enLife[i]!
      this.enX[i]! += this.enVx[i]! * age * 0.6
      this.enY[i]! += this.enVy[i]! * age * 0.6
    } else {
      this.enLife[i] = 0
    }
  }

  public resize(width: number, height: number): void {
    this.width = Math.max(1, Math.floor(width))
    this.height = Math.max(1, Math.floor(height))
    if (!this.app || !this.ready) return

    this.app.renderer.resize(this.width, this.height)
    const screenRect = new Rectangle(0, 0, this.width, this.height)
    if (this.lensedGroup) this.lensedGroup.filterArea = screenRect
    if (this.starContainer) this.starContainer.boundsArea = screenRect
    if (this.dustContainer) this.dustContainer.boundsArea = screenRect
    if (this.flowContainer) this.flowContainer.boundsArea = screenRect
    if (this.orbitalContainer) this.orbitalContainer.boundsArea = screenRect
    if (this.energyContainer) this.energyContainer.boundsArea = screenRect
    this.redrawBackdrop()
  }

  /**
   * Step all GPU particle & shader systems in lockstep with the single shared
   * requestAnimationFrame loop, using decoupled MotionConfig time scales and
   * 5-stage RevealEnvelope opacity curves.
   */
  public stepAndRender(
    frameDt: number,
    isSimRunning: boolean,
    visualTimeSec: number,
    motion: MotionConfig,
    technogenicClocks: TechnogenicClocks,
    reveal: RevealEnvelope,
    camera: CameraController,
    bodies: readonly CelestialBody[],
    gravityOpts: GravityOptions,
    fieldModeActive: boolean,
  ): void {
    if (!this.ready || !this.app) return

    const baseActiveDt = isSimRunning && !this.reducedMotion ? Math.min(0.04, frameDt) : 0
    const bgDt = baseActiveDt * motion.backgroundTimeScale
    const dustDt = baseActiveDt * motion.dustTimeScale
    const orbitalDt = baseActiveDt * motion.orbitalParticleTimeScale
    const stellarDt = baseActiveDt * motion.stellarPulseTimeScale

    const bgTime = visualTimeSec * motion.backgroundTimeScale
    const dustTime = visualTimeSec * motion.dustTimeScale
    const lensingTime = visualTimeSec * motion.lensingTimeScale

    // Apply smooth 5-stage Reveal opacity envelopes + 32s organic nebula breathing & parallax
    if (this.nebulaSprite) {
      const nebBreathe = this.reducedMotion ? 1.0 : 0.90 + 0.10 * Math.sin(bgTime * 0.19)
      this.nebulaSprite.alpha = reveal.deepSpaceAlpha * nebBreathe
      const padW = this.width * 0.04
      const padH = this.height * 0.04
      const px = Math.max(-padW, Math.min(padW, -camera.state.x * 0.015))
      const py = Math.max(-padH, Math.min(padH, -camera.state.y * 0.015))
      this.nebulaSprite.x = -padW + px
      this.nebulaSprite.y = -padH + py
      this.nebulaSprite.width = this.width * 1.08
      this.nebulaSprite.height = this.height * 1.08
    }
    if (this.starContainer) this.starContainer.alpha = reveal.deepSpaceAlpha
    if (this.dustContainer) this.dustContainer.alpha = reveal.dustAlpha
    if (this.flowContainer) this.flowContainer.alpha = reveal.dustAlpha * 0.92
    if (this.orbitalContainer) this.orbitalContainer.alpha = reveal.orbitalParticleAlpha
    if (this.energyContainer) this.energyContainer.alpha = reveal.primaryBodyAlpha

    // Update GPU WebGL2 Technogenic Celestial Bodies (Layers 1-3) with device-tier & zoom LOD
    if (this.technogenicRig) {
      const tierDetailScale =
        this.tier.name === 'mobile' ? 0.78 : this.tier.name === 'balanced' ? 0.92 : 1.0
      this.technogenicRig.updateBodies(camera, bodies, technogenicClocks, reveal, tierDetailScale)
    }

    const w = this.width
    const h = this.height
    const camX = camera.state.x
    const camY = camera.state.y
    const zoom = camera.state.zoom
    const halfW = w * 0.5
    const halfH = h * 0.5

    // --- LAYER 1: DEEP SPACE (3-layer slow parallax + serene scintillation) ---
    for (let i = 0; i < this.starParticles.length; i++) {
      const p = this.starParticles[i]!
      if (bgDt > 0) {
        this.starX[i] = (this.starX[i]! + this.starDriftX[i]! * bgDt + w) % w
        this.starY[i] = (this.starY[i]! + this.starDriftY[i]! * bgDt + h) % h
      }

      const par = this.starParallax[i]!
      let sx = (this.starX[i]! - camX * par) % w
      let sy = (this.starY[i]! - camY * par) % h
      if (sx < 0) sx += w
      if (sy < 0) sy += h

      p.x = sx
      p.y = sy

      const twinkle = this.reducedMotion
        ? 1.0
        : 0.78 + 0.22 * Math.sin(bgTime * this.starTwinkleFreq[i]! + this.starTwinklePhase[i]!)
      p.alpha = this.starBaseAlpha[i]! * twinkle
    }

    // --- LAYER 2: COSMIC DUST (Simplex Curl-Noise slow clouds + gravitational deflection) ---
    const dustDamp = dustDt > 0 ? Math.pow(0.988, dustDt * 60) : 1
    for (let i = 0; i < this.dustParticles.length; i++) {
      const p = this.dustParticles[i]!
      let wx = this.dustX[i]!
      let wy = this.dustY[i]!

      if (dustDt > 0) {
        this.noise.curl2D(wx * 0.0018, wy * 0.0018, dustTime * 0.06, this.curlScratch)
        let vx = (this.dustVx[i]! + this.curlScratch.x * 14 * dustDt) * dustDamp
        let vy = (this.dustVy[i]! + this.curlScratch.y * 14 * dustDt) * dustDamp

        // Gentle gravitational deflection near primary wells without collapsing
        sampleFieldAcceleration(wx, wy, bodies, gravityOpts, this.gravScratch)
        vx += this.gravScratch.x * 0.16 * dustDt
        vy += this.gravScratch.y * 0.16 * dustDt

        const spd = Math.hypot(vx, vy)
        if (spd > 34) {
          vx = (vx / spd) * 34
          vy = (vy / spd) * 34
        }

        wx += vx * dustDt
        wy += vy * dustDt

        const r = Math.hypot(wx, wy)
        if (r > 860) {
          wx *= -0.94
          wy *= -0.94
        }
        this.dustX[i] = wx
        this.dustY[i] = wy
        this.dustVx[i] = vx
        this.dustVy[i] = vy
      }

      const sx = (wx - camX) * zoom + halfW
      const sy = (wy - camY) * zoom + halfH
      if (sx < -64 || sx > w + 64 || sy < -64 || sy > h + 64) {
        p.alpha = 0
      } else {
        p.x = sx
        p.y = sy
        const breathe = this.reducedMotion ? 1 : 0.84 + 0.16 * Math.sin(dustTime * 0.24 + this.dustPhase[i]!)
        p.alpha = this.dustBaseAlpha[i]! * breathe * (fieldModeActive ? 1.18 : 1.0)
      }
    }

    // --- LAYER 2B: GENERATIVE FLOW FIELD (Continuous Curl-Noise, Sculpt Streams & Cursor Mass) ---
    if (pendingSculptStreams.length > 0 && this.flowParticles.length > 0) {
      let writeCursor = Math.floor((dustTime * 37) % this.flowParticles.length)
      while (pendingSculptStreams.length > 0) {
        const impulse = pendingSculptStreams.shift()!
        const originWx = (impulse.screenX - halfW) / zoom + camX
        const originWy = (impulse.screenY - halfH) / zoom + camY
        const tint = parseInt(impulse.colorHex.replace('#', ''), 16) || 0xdfc496
        for (let k = 0; k < impulse.count; k++) {
          const idx = (writeCursor + k) % this.flowParticles.length
          const ang = (k / impulse.count) * Math.PI * 2 + dustTime
          const spread = 12 + (k % 7) * 5
          this.flowX[idx] = originWx + Math.cos(ang) * spread
          this.flowY[idx] = originWy + Math.sin(ang) * spread
          const toCenterX = this.distCenter.x - originWx
          const toCenterY = this.distCenter.y - originWy
          const d = Math.max(1, Math.hypot(toCenterX, toCenterY))
          this.flowVx[idx] = (toCenterX / d) * 48 + Math.cos(ang) * 24
          this.flowVy[idx] = (toCenterY / d) * 48 + Math.sin(ang) * 24
          this.flowLife[idx] = 0.2
          this.flowBaseAlpha[idx] = 0.62
          this.flowParticles[idx]!.tint = tint
        }
        writeCursor = (writeCursor + impulse.count) % this.flowParticles.length
      }
    }

    const cursorActive = cursorMassPoint.active && !this.reducedMotion
    const cursorWx = cursorActive ? (cursorMassPoint.x - halfW) / zoom + camX : 0
    const cursorWy = cursorActive ? (cursorMassPoint.y - halfH) / zoom + camY : 0
    const cursorRadius = 210 / Math.max(0.45, zoom)
    const cursorStrength = cursorMassPoint.isHolding ? 150 : 48

    const flowDamp = dustDt > 0 ? Math.pow(0.978, dustDt * 60) : 1
    for (let i = 0; i < this.flowParticles.length; i++) {
      const p = this.flowParticles[i]!
      let wx = this.flowX[i]!
      let wy = this.flowY[i]!

      if (dustDt > 0) {
        this.flowLife[i]! += dustDt
        this.noise.curl2D(wx * 0.0028, wy * 0.0028, dustTime * 0.09, this.curlScratch)
        sampleFieldAcceleration(wx, wy, bodies, gravityOpts, this.gravScratch)

        const gravMix = this.particleDist === 'well-infall' ? 0.44 : this.particleDist === 'chaotic-eddy' ? 0.34 : 0.24
        const curlMix = this.particleDist === 'chaotic-eddy' ? 54 : this.particleDist === 'spiral-arms' ? 24 : 40
        let swirlX = 0
        let swirlY = 0
        if (this.particleDist === 'spiral-arms') {
          const rDist = Math.max(40, Math.hypot(wx, wy))
          swirlX = (-wy / rDist) * 38 - (wx / rDist) * 6
          swirlY = (wx / rDist) * 38 - (wy / rDist) * 6
        }

        // Cursor as Mass: gently bend nearby stardust toward/around cursor
        let curForceX = 0
        let curForceY = 0
        if (cursorActive) {
          const dx = cursorWx - wx
          const dy = cursorWy - wy
          const dist = Math.hypot(dx, dy)
          if (dist > 6 && dist < cursorRadius) {
            const falloff = 1 - dist / cursorRadius
            const pull = cursorStrength * falloff * falloff
            curForceX = (dx / dist) * pull + (-dy / dist) * pull * 0.35
            curForceY = (dy / dist) * pull + (dx / dist) * pull * 0.35
          }
        }

        let vx =
          (this.flowVx[i]! + (this.curlScratch.x * curlMix + this.gravScratch.x * gravMix + swirlX + curForceX) * dustDt) *
          flowDamp
        let vy =
          (this.flowVy[i]! + (this.curlScratch.y * curlMix + this.gravScratch.y * gravMix + swirlY + curForceY) * dustDt) *
          flowDamp

        const spd = Math.hypot(vx, vy)
        if (spd > 76) {
          vx = (vx / spd) * 76
          vy = (vy / spd) * 76
        }
        wx += vx * dustDt
        wy += vy * dustDt

        const r = Math.hypot(wx, wy)
        if (this.flowLife[i]! >= this.flowMaxLife[i]! || r > 860) {
          const u1 = ((i * 0.6180339 + dustTime * 0.071) % 1 + 1) % 1
          const u2 = ((i * 0.381966 + r * 0.0013) % 1 + 1) % 1
          if (this.particleDist === 'spiral-arms') {
            const arm = i % 3
            const rad = 70 + Math.pow(u2, 0.85) * 470
            const ang = arm * ((Math.PI * 2) / 3) + 2.25 * Math.log(rad / 55) + (u1 - 0.5) * 0.42
            wx = Math.cos(ang) * rad
            wy = Math.sin(ang) * rad
            vx = -Math.sin(ang) * 26
            vy = Math.cos(ang) * 26
          } else {
            const ang = u1 * Math.PI * 2
            const rad = 95 + Math.pow(u2, 0.72) * 680
            wx = this.distCenter.x + Math.cos(ang) * rad
            wy = this.distCenter.y + Math.sin(ang) * rad
            vx = -Math.sin(ang) * 14
            vy = Math.cos(ang) * 14
          }
          this.flowLife[i] = 0
        }

        this.flowX[i] = wx
        this.flowY[i] = wy
        this.flowVx[i] = vx
        this.flowVy[i] = vy
      }

      const sx = (wx - camX) * zoom + halfW
      const sy = (wy - camY) * zoom + halfH
      if (sx < -24 || sx > w + 24 || sy < -24 || sy > h + 24) {
        p.alpha = 0
      } else {
        p.x = sx
        p.y = sy
        const vx = this.flowVx[i]!
        const vy = this.flowVy[i]!
        const spd = Math.hypot(vx, vy)
        p.rotation = spd > 1 ? Math.atan2(vy, vx) : 0
        const lifeFrac = Math.min(1, Math.max(0, this.flowLife[i]! / this.flowMaxLife[i]!))
        const env = this.reducedMotion ? 0.65 : Math.sin(lifeFrac * Math.PI)
        p.alpha = this.flowBaseAlpha[i]! * env * (fieldModeActive ? 1.3 : 0.9)
      }
    }

    // --- LAYER 4: ORBITAL PARTICLES (10-30s continuous ring orbiters & trajectory wake motes) ---
    for (let i = 0; i < this.ringCount; i++) {
      const p = this.orbParticles[i]!
      const host = bodies[this.ringBodyIdx[i]!]
      if (!host) {
        p.alpha = 0
        continue
      }

      if (orbitalDt > 0) {
        this.ringAngle[i]! += this.ringAngSpeed[i]! * orbitalDt
      }
      const a = this.ringAngle[i]!
      const rWorld = host.radius * this.ringRadiusMul[i]!
      const lx = Math.cos(a) * rWorld
      const ly = Math.sin(a) * rWorld * this.ringEcc[i]!
      const tilt = this.ringTilt[i]!
      const cosT = Math.cos(tilt)
      const sinT = Math.sin(tilt)

      const wx = host.position.x + lx * cosT - ly * sinT
      const wy = host.position.y + lx * sinT + ly * cosT
      const sx = (wx - camX) * zoom + halfW
      const sy = (wy - camY) * zoom + halfH

      if (sx < -20 || sx > w + 20 || sy < -20 || sy > h + 20) {
        p.alpha = 0
      } else {
        p.x = sx
        p.y = sy
        const sc = this.ringBaseScale[i]! * Math.max(0.55, Math.min(1.6, zoom))
        p.scaleX = sc
        p.scaleY = sc
        const depthFade = 0.62 + 0.38 * Math.sin(a)
        p.alpha = this.ringBaseAlpha[i]! * depthFade
      }
    }

    // Emit wake motes with finer spacing tuned for majestic 20% celestial speed
    const wakeCount = this.wakeX.length
    if (orbitalDt > 0 && wakeCount > 0) {
      if (!this.hasPrevBodyPos) {
        for (let bIdx = 0; bIdx < bodies.length && bIdx < 8; bIdx++) {
          this.prevBodyX[bIdx] = bodies[bIdx]!.position.x
          this.prevBodyY[bIdx] = bodies[bIdx]!.position.y
        }
        this.hasPrevBodyPos = true
      } else {
        for (let bIdx = 0; bIdx < bodies.length && bIdx < 8; bIdx++) {
          const host = bodies[bIdx]!
          const moved = Math.hypot(
            host.position.x - this.prevBodyX[bIdx]!,
            host.position.y - this.prevBodyY[bIdx]!,
          )
          this.prevBodyX[bIdx] = host.position.x
          this.prevBodyY[bIdx] = host.position.y
          this.wakeEmitAccum[bIdx]! += moved

          const spacing = host.hierarchyRank <= 1 ? 3.2 : 5.5
          let emitted = 0
          while (this.wakeEmitAccum[bIdx]! >= spacing && emitted < 2) {
            this.wakeEmitAccum[bIdx]! -= spacing
            emitted++
            const slot = this.wakeHead
            this.wakeHead = (this.wakeHead + 1) % wakeCount
            const jitterAng = (slot * 2.39996 + visualTimeSec * 1.4) % (Math.PI * 2)
            const spread = host.radius * 0.55
            this.wakeX[slot] = host.position.x + Math.cos(jitterAng) * spread
            this.wakeY[slot] = host.position.y + Math.sin(jitterAng) * spread
            this.wakeVx[slot] = host.velocity.x * 0.08 + Math.cos(jitterAng) * 3.0
            this.wakeVy[slot] = host.velocity.y * 0.08 + Math.sin(jitterAng) * 3.0
            this.wakeLife[slot] = 0
            this.wakeMaxLife[slot] = host.hierarchyRank <= 1 ? 4.8 : 3.6
            this.wakeBaseAlpha[slot] = host.hierarchyRank <= 1 ? 0.5 : 0.34
            this.wakeBaseScale[slot] = host.hierarchyRank <= 1 ? 0.18 : 0.12
            const wp = this.orbParticles[this.ringCount + slot]!
            wp.tint = parseHexColor(host.visual.trailColor)
          }
        }
      }
    }

    for (let s = 0; s < wakeCount; s++) {
      const p = this.orbParticles[this.ringCount + s]!
      if (this.wakeLife[s]! >= this.wakeMaxLife[s]!) {
        p.alpha = 0
        continue
      }
      if (orbitalDt > 0) {
        this.wakeLife[s]! += orbitalDt
        this.wakeX[s]! += this.wakeVx[s]! * orbitalDt
        this.wakeY[s]! += this.wakeVy[s]! * orbitalDt
        this.wakeVx[s]! *= 0.988
        this.wakeVy[s]! *= 0.988
      }
      const lifeFrac = this.wakeLife[s]! / this.wakeMaxLife[s]!
      if (lifeFrac >= 1) {
        p.alpha = 0
        continue
      }
      const sx = (this.wakeX[s]! - camX) * zoom + halfW
      const sy = (this.wakeY[s]! - camY) * zoom + halfH
      if (sx < -16 || sx > w + 16 || sy < -16 || sy > h + 16) {
        p.alpha = 0
      } else {
        p.x = sx
        p.y = sy
        const fade = Math.pow(1 - lifeFrac, 1.55)
        const sc = this.wakeBaseScale[s]! * (0.45 + 0.55 * fade) * Math.max(0.55, Math.min(1.5, zoom))
        p.scaleX = sc
        p.scaleY = sc
        p.alpha = this.wakeBaseAlpha[s]! * fade
      }
    }

    // --- LAYER 3B: STELLAR ENERGY (Slow corona motes & micro-bursts) ---
    for (let i = 0; i < this.energyParticles.length; i++) {
      const p = this.energyParticles[i]!
      const host = bodies[this.enBodyIdx[i]!]
      if (!host) {
        p.alpha = 0
        continue
      }

      if (stellarDt > 0) {
        this.enLife[i]! += stellarDt
        this.enX[i]! += this.enVx[i]! * stellarDt
        this.enY[i]! += this.enVy[i]! * stellarDt
        this.enVx[i]! *= 0.992
        this.enVy[i]! *= 0.992

        if (this.enLife[i]! >= this.enMaxLife[i]!) {
          const u1 = ((i * 0.6180339 + visualTimeSec * 0.19) % 1 + 1) % 1
          const u2 = ((i * 0.381966 + host.position.x * 0.0023) % 1 + 1) % 1
          this.respawnEnergyMote(i, host, u1, u2, false)
        }
      }

      const sx = (this.enX[i]! - camX) * zoom + halfW
      const sy = (this.enY[i]! - camY) * zoom + halfH
      if (sx < -24 || sx > w + 24 || sy < -24 || sy > h + 24) {
        p.alpha = 0
      } else {
        p.x = sx
        p.y = sy
        const u = Math.min(1, Math.max(0, this.enLife[i]! / this.enMaxLife[i]!))
        const env = Math.sin(u * Math.PI) * (1 - u * 0.35)
        const sc = this.enBaseScale[i]! * (0.55 + 0.65 * (1 - u)) * Math.max(0.6, Math.min(1.5, zoom))
        p.scaleX = sc
        p.scaleY = sc
        p.alpha = this.enBaseAlpha[i]! * env
      }
    }

    // --- LAYER 4B: GRAVITATIONAL LENSING SHADER UNIFORMS (Top 4 Massive Bodies) ---
    if (this.lensing && this.lensing.filter.enabled) {
      const ranked = [...bodies].sort((a, b) => {
        const wA = a.mass * (a.visual.hasLensingArc ? 1.35 : 1)
        const wB = b.mass * (b.visual.hasLensingArc ? 1.35 : 1)
        return wB - wA
      })

      const revealLens = reveal.lensingAlpha
      for (let k = 0; k < 4; k++) {
        const slot = this.wellsScratch[k]!
        const b = ranked[k]
        if (!b || b.mass < 35 || revealLens <= 0.01) {
          slot.strength = 0
          continue
        }
        const sx = (b.position.x - camX) * zoom + halfW
        const sy = (b.position.y - camY) * zoom + halfH
        slot.normX = sx / w
        slot.normY = sy / h
        const eRadiusPx = (b.radius * (b.visual.coreArchetype === 'lens' ? 2.5 : 2.05) + Math.sqrt(b.mass) * 1.45) * zoom
        slot.radius = Math.max(0.018, Math.min(0.18, eRadiusPx / Math.max(1, h)))
        const massNorm = Math.min(1, b.mass / 320)
        const boost = (fieldModeActive ? 1.35 : 1.0) * this.lensingStrengthMul * revealLens
        slot.strength = (0.22 + massNorm * 0.4) * (b.visual.coreArchetype === 'lens' ? 1.25 : 1.0) * boost
      }

      this.lensing.updateWells(
        this.wellsScratch,
        w / Math.max(1, h),
        fieldModeActive ? 1.0 : 0.0,
        lensingTime,
      )
    }

    // Single synchronized GPU render pass
    this.app.render()
  }

  public destroy(): void {
    this.destroyed = true
    this.ready = false

    if (this.lensedGroup) {
      this.lensedGroup.filters = null
    }
    this.lensing?.filter.destroy()
    this.lensing = null

    this.technogenicRig?.destroy()
    this.technogenicRig = null

    this.starTex?.destroy(true)
    this.dustTex?.destroy(true)
    this.streakTex?.destroy(true)
    this.orbTex?.destroy(true)
    this.nebulaTex?.destroy(true)
    this.starTex = this.dustTex = this.streakTex = this.orbTex = this.nebulaTex = null
    this.nebulaSprite = null

    if (this.app) {
      this.app.canvas.removeEventListener('webglcontextlost', this.handleContextLost)
      this.app.canvas.removeEventListener('webglcontextrestored', this.handleContextRestored)
      this.app.canvas.remove()
      this.app.destroy(true, { children: true })
      this.app = null
    }
  }
}
