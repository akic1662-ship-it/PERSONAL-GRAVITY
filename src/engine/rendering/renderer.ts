import { renderAtlasNarrative, type NarrativeFocus } from './atlasNarrativeRenderer'
import type { CameraController } from '../interaction/cameraController'
import type { RevealEnvelope, TechnogenicClocks } from '../motion/motionConfig'
import type { GravityOptions } from '../physics/gravity'
import type {
  CelestialBody,
  CosmicSignatureId,
  SignatureConfig,
  SignatureFieldParameters,
  VisualLayersConfig,
} from '../../types/universe'
import {
  createLabelLayoutCache,
  renderBodyLabels,
  renderCelestialBody,
  type LabelLayoutCache,
} from './bodyRenderer'
import { renderCosmicTopologyAndOrbits } from './cosmicTopologyRenderer'
import { renderGravitationalField } from './fieldRenderer'
import type { ParticleSystem } from './particleSystem'
import { renderOrbitTrails } from './trailRenderer'

export interface RenderFrameState {
  narrative?: NarrativeFocus
  signature: CosmicSignatureId
  signatureConfig: SignatureConfig
  bodies: readonly CelestialBody[]
  layers: VisualLayersConfig
  gravityOptions: GravityOptions
  trailLength: number
  timeSec: number
  stellarTimeSec: number
  atmosphereTimeSec: number
  technogenicClocks: TechnogenicClocks
  labelLayoutEpoch: number
  reveal: RevealEnvelope
  hasWebGLBackdrop: boolean
  reducedMotion: boolean
  fieldParameters?: SignatureFieldParameters
}

/**
 * Precision Observatory Canvas 2D Overlay Renderer.
 * Composites transparently above the GPU-accelerated PixiJS WebGL cosmic layer
 * (or renders the complete fallback void + stars when WebGL is unavailable).
 */
export class UniverseRenderer {
  private canvas: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D
  private grainPattern: CanvasPattern | null = null
  private labelCache: LabelLayoutCache = createLabelLayoutCache()
  private dpr = 1
  private cssWidth = 1
  private cssHeight = 1

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    const context = canvas.getContext('2d', { alpha: true })
    if (!context) {
      throw new Error('Failed to initialize 2D rendering context for UniverseRenderer.')
    }
    this.ctx = context
    this.grainPattern = this.createFilmGrainPattern()
  }

  public getLabelCache(): LabelLayoutCache {
    return this.labelCache
  }

  public resize(width: number, height: number): void {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.0)
    this.cssWidth = Math.max(1, Math.floor(width))
    this.cssHeight = Math.max(1, Math.floor(height))

    this.canvas.width = Math.floor(this.cssWidth * this.dpr)
    this.canvas.height = Math.floor(this.cssHeight * this.dpr)
  }

  public render(
    camera: CameraController,
    particles: ParticleSystem,
    frame: RenderFrameState,
  ): void {
    const ctx = this.ctx
    const w = this.cssWidth
    const h = this.cssHeight
    const rev = frame.reveal

    ctx.save()
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)

    if (frame.hasWebGLBackdrop) {
      // Transparent pass over the GPU WebGL PixiJS cosmic particle & lensing layer
      ctx.clearRect(0, 0, w, h)
      this.renderLayer5Atmosphere(ctx, w, h, frame.atmosphereTimeSec, rev.deepSpaceAlpha, frame.reducedMotion)
    } else {
      // Complete fallback dark void + 2D particles if WebGL is unavailable or lost
      this.renderFallbackBackground(ctx, w, h)
      ctx.save()
      ctx.globalAlpha = rev.deepSpaceAlpha
      particles.renderBackgroundStars(ctx, camera)
      ctx.globalAlpha = rev.dustAlpha
      particles.renderFieldParticles(ctx, camera, frame.layers.showField)
      ctx.restore()
      this.renderLayer5Atmosphere(ctx, w, h, frame.atmosphereTimeSec, rev.deepSpaceAlpha, frame.reducedMotion)
    }

    // Whisper-subtle observatory origin crosshair (minimized clutter so the cosmos is hero)
    if (rev.dustAlpha > 0.05) {
      this.renderObservatoryReference(ctx, camera, rev.dustAlpha)
    }

    // Gravitational field visualization (equipotentials + RK2 streamlines + curvature)
    if (frame.layers.showField && rev.lensingAlpha > 0.05) {
      ctx.save()
      ctx.globalAlpha = rev.lensingAlpha
      renderGravitationalField(
        ctx,
        camera,
        frame.bodies,
        frame.gravityOptions,
        frame.stellarTimeSec,
        frame.fieldParameters,
      )
      ctx.restore()
    }

    // Macro Cosmic Topology: Galactic Dust Bands + Layer A/B Orbit Guides + Layer C RK2 Streamlines
    renderCosmicTopologyAndOrbits(ctx, camera, {
      signature: frame.signature,
      signatureConfig: frame.signatureConfig,
      bodies: frame.bodies,
      gravityOptions: frame.gravityOptions,
      timeSec: frame.timeSec,
      showTrails: frame.layers.showTrails,
      trailsAlpha: rev.trailsAlpha,
      dustAlpha: rev.dustAlpha,
      reducedMotion: frame.reducedMotion,
    })

    // Physical Trails: C1-continuous true Velocity Verlet N-body history
    if (frame.layers.showTrails && rev.trailsAlpha > 0.01) {
      renderOrbitTrails(ctx, camera, frame.bodies, frame.trailLength, rev.trailsAlpha)
    }

    if (frame.narrative) renderAtlasNarrative(ctx,camera,frame.bodies,frame.narrative,frame.timeSec)

    // Layer 3: Celestial bodies ordered minor -> primary -> hovered -> selected
    const drawOrder = [...frame.bodies].sort((a, b) => {
      const scoreA = (a.selected ? 2000 : a.hovered ? 1000 : 0) + a.mass
      const scoreB = (b.selected ? 2000 : b.hovered ? 1000 : 0) + b.mass
      return scoreA - scoreB
    })

    const anySelected = drawOrder.some((b) => b.selected)

    for (let i = 0; i < drawOrder.length; i++) {
      const body = drawOrder[i]!
      const baseAlpha = body.hierarchyRank <= 1 ? rev.primaryBodyAlpha : rev.secondaryBodyAlpha
      const focusScale = anySelected && !body.selected && !body.hovered ? 0.48 : 1
      const bodyAlpha = baseAlpha * focusScale
      renderCelestialBody(
        ctx,
        camera,
        body,
        frame.stellarTimeSec,
        frame.reducedMotion,
        bodyAlpha,
        frame.hasWebGLBackdrop,
        frame.technogenicClocks,
      )
    }

    // Priority 2: Zero-jitter cached-anchor celestial labels
    renderBodyLabels(
      ctx,
      camera,
      frame.bodies,
      frame.layers.showLabels,
      this.labelCache,
      frame.labelLayoutEpoch,
      rev.labelsAlpha,
    )

    ctx.restore()
  }

  /**
   * M6.5 Layer 5 · ATMOSPHERIC EFFECTS:
   * Ultra-slow ambient spatial luminance breathing, soft depth vignette, and fine astrophotography grain.
   */
  private renderLayer5Atmosphere(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    atmoTimeSec: number,
    revealAlpha: number,
    reducedMotion: boolean,
  ): void {
    const breathe = reducedMotion ? 0 : Math.sin(atmoTimeSec * 0.22) * 0.5 + 0.5
    const driftX = reducedMotion ? 0 : Math.cos(atmoTimeSec * 0.11) * w * 0.035
    const driftY = reducedMotion ? 0 : Math.sin(atmoTimeSec * 0.09) * h * 0.025

    // Soft distant warm-obsidian luminance breath (zero blue/purple cliché)
    const cx = w * 0.5 + driftX
    const cy = h * 0.48 + driftY
    const maxR = Math.max(w, h) * 0.78

    if (revealAlpha > 0.05) {
      const lumAlpha = (0.028 + breathe * 0.016) * revealAlpha
      const atmoGlow = ctx.createRadialGradient(cx, cy, maxR * 0.06, cx, cy, maxR * 0.68)
      atmoGlow.addColorStop(0, `rgba(98, 76, 134, ${lumAlpha.toFixed(4)})`)
      atmoGlow.addColorStop(0.45, `rgba(118, 78, 108, ${(lumAlpha * 0.42).toFixed(4)})`)
      atmoGlow.addColorStop(1, 'rgba(8, 10, 20, 0)')
      ctx.fillStyle = atmoGlow
      ctx.fillRect(0, 0, w, h)
    }

    // Soft dreamy edge vignette preserving deep-space negative space
    const vig = ctx.createRadialGradient(w * 0.5, h * 0.48, maxR * 0.32, w * 0.5, h * 0.48, maxR)
    vig.addColorStop(0, 'rgba(8, 10, 20, 0)')
    vig.addColorStop(1, 'rgba(6, 7, 14, 0.54)')
    ctx.fillStyle = vig
    ctx.fillRect(0, 0, w, h)

    if (this.grainPattern) {
      ctx.save()
      ctx.globalAlpha = 0.022
      ctx.fillStyle = this.grainPattern
      ctx.fillRect(0, 0, w, h)
      ctx.restore()
    }
  }

  private renderFallbackBackground(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    ctx.fillStyle = '#080A14'
    ctx.fillRect(0, 0, w, h)

    const cx = w * 0.48
    const cy = h * 0.46
    const maxR = Math.max(w, h) * 0.82
    const bgGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, maxR)
    bgGrad.addColorStop(0, 'rgba(34, 26, 52, 0.56)')
    bgGrad.addColorStop(0.55, 'rgba(18, 22, 38, 0.34)')
    bgGrad.addColorStop(1, 'rgba(8, 10, 20, 0.86)')
    ctx.fillStyle = bgGrad
    ctx.fillRect(0, 0, w, h)
  }

  private renderObservatoryReference(
    ctx: CanvasRenderingContext2D,
    camera: CameraController,
    alphaScale: number,
  ): void {
    const origin = camera.worldToScreen(0, 0)
    const zoom = camera.state.zoom

    ctx.save()
    ctx.globalAlpha = alphaScale

    // Ultra-restrained single astrolabe horizon circle + tiny origin crosshair (minimized clutter)
    const sr = 260 * zoom
    if (sr >= 36 && sr <= 2200) {
      ctx.beginPath()
      ctx.arc(origin.x, origin.y, sr, 0, Math.PI * 2)
      ctx.strokeStyle = 'rgba(234, 231, 224, 0.028)'
      ctx.lineWidth = 0.65
      ctx.setLineDash([2, 14])
      ctx.stroke()
      ctx.setLineDash([])
    }

    const tick = 4.5
    ctx.beginPath()
    ctx.moveTo(origin.x - tick, origin.y)
    ctx.lineTo(origin.x + tick, origin.y)
    ctx.moveTo(origin.x, origin.y - tick)
    ctx.lineTo(origin.x, origin.y + tick)
    ctx.strokeStyle = 'rgba(234, 231, 224, 0.12)'
    ctx.lineWidth = 0.65
    ctx.stroke()

    ctx.restore()
  }

  private createFilmGrainPattern(): CanvasPattern | null {
    const tile = document.createElement('canvas')
    tile.width = 160
    tile.height = 160
    const tCtx = tile.getContext('2d')
    if (!tCtx) return null

    const img = tCtx.createImageData(tile.width, tile.height)
    const data = img.data
    let s = 918273645
    for (let i = 0; i < data.length; i += 4) {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0
      const v = (s >>> 24) & 255
      data[i] = v
      data[i + 1] = v
      data[i + 2] = v
      data[i + 3] = 255
    }
    tCtx.putImageData(img, 0, 0)
    return this.ctx.createPattern(tile, 'repeat')
  }
}
