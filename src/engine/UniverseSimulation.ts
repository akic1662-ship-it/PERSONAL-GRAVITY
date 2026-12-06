import type { NarrativeFocus } from './rendering/atlasNarrativeRenderer'
import type { VisualProfileV4 } from './profile/universeBindingV4'
import { bindPortraitV4ToUniverse, presentV4UniverseBodies } from './profile/universeBindingV4'
import {
  DEFAULT_SIMULATION_PARAMS,
  DEFAULT_VISUAL_LAYERS,
  PHYSICS_LIMITS,
} from '../data/celestialBodies'
import { COSMIC_SIGNATURE_MAP } from '../data/cosmicSignatures'
import type {
  BodyTelemetryItem,
  CelestialBody,
  CelestialBodyId,
  CosmicSignatureId,
  DimensionScores,
  GravityProfileInput,
  SignatureConfig,
  SimulationParams,
  SimulationTelemetry,
  VisualLayersConfig,
} from '../types/universe'
import { generateUniverse, prewarmPhysicalTrails } from './generator/universeGenerator'
import { CameraController } from './interaction/cameraController'
import { tactileOrbitPull } from './interaction/cursorState'
import { PointerController } from './interaction/pointerController'
import {
  createCompleteRevealEnvelope,
  createTechnogenicClocks,
  DEFAULT_MOTION_CONFIG,
  evaluateRevealEnvelope,
  updateTechnogenicClocks,
  type MotionConfig,
  type RevealEnvelope,
  type RevealMode,
  type TechnogenicClocks,
} from './motion/motionConfig'
import { computeAccelerations } from './physics/gravity'
import { stepVelocityVerlet } from './physics/integrator'
import type { BoundUniverseConfig } from './profile/universeBindingV4'
import { ParticleSystem } from './rendering/particleSystem'
import { PixiCosmicLayer, type CosmicPerfStats } from './rendering/pixiCosmicLayer'
import { UniverseRenderer } from './rendering/renderer'

export type TelemetryListener = (telemetry: SimulationTelemetry) => void

export interface SignaturePreviewRequest {
  signature?: CosmicSignatureId
  dimensionScores?: DimensionScores
  seed?: string
}

/**
 * Self-contained autonomous universe engine for PERSONAL GRAVITY.
 * Orchestrates:
 *   - Unified 8-Signature Universe Generator & SignatureConfig presets
 *   - Unified MotionConfig with independent simulationTimeScale & visual clocks
 *   - 2D N-body Velocity Verlet physics (fixed timestep, decoupled from visual pacing)
 *   - PixiJS v8 WebGL 5-layer GPU particle + GLSL Gravitational Lensing system
 *   - Precision Observatory Canvas 2D vector, zero-jitter cached labels & field overlay
 * All driven by ONE shared requestAnimationFrame loop with visibility pause
 * and prefers-reduced-motion support.
 */
export class UniverseSimulation {
  private canvas: HTMLCanvasElement
  private renderer: UniverseRenderer
  private cosmicLayer: PixiCosmicLayer | null = null
  private camera: CameraController
  private pointer: PointerController
  private fallbackParticles: ParticleSystem
  private resizeObserver: ResizeObserver
  private reducedMotionQuery: MediaQueryList | null = null

  private params: SimulationParams
  private layers: VisualLayersConfig
  private profile?: GravityProfileInput
  private narrativeFocus?: NarrativeFocus
  private portraitV4?: VisualProfileV4
  private activeSignatureConfig: SignatureConfig
  private motionConfig: MotionConfig = { ...DEFAULT_MOTION_CONFIG }
  private technogenicClocks: TechnogenicClocks = createTechnogenicClocks()

  private bodies: CelestialBody[] = []
  private labelLayoutEpoch = 0

  private selectedBodyId: CelestialBodyId | null = null
  private hoveredBodyId: CelestialBodyId | null = null

  private portraitOverview = false
  private isRunning = true
  private isPausedByVisibility = false
  private reducedMotion = false
  private elapsedTime = 0
  private visualTime = 0
  private accumulator = 0

  private revealMode: RevealMode = 'none'
  private revealElapsed = 0
  private revealEnvelope: RevealEnvelope = createCompleteRevealEnvelope()

  private rafId: number | null = null
  private lastFrameMs = 0
  private lastTelemetryMs = 0
  private telemetryListener: TelemetryListener | null = null

  constructor(
    canvas: HTMLCanvasElement,
    containerEl: HTMLElement | null = null,
    initialParams: Partial<SimulationParams> = {},
    initialLayers: Partial<VisualLayersConfig> = {},
    profile?: GravityProfileInput,
  ) {
    this.canvas = canvas
    this.params = {
      ...DEFAULT_SIMULATION_PARAMS,
      ...initialParams,
      dimensionScores: {
        ...DEFAULT_SIMULATION_PARAMS.dimensionScores,
        ...(initialParams.dimensionScores ?? {}),
      },
    }
    this.layers = { ...DEFAULT_VISUAL_LAYERS, ...initialLayers }
    this.portraitV4 = undefined
    this.profile = profile
    this.activeSignatureConfig = COSMIC_SIGNATURE_MAP[this.params.signature]

    this.reducedMotionQuery =
      typeof window !== 'undefined' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null
    this.reducedMotion = this.reducedMotionQuery?.matches ?? false

    this.renderer = new UniverseRenderer(canvas)
    this.camera = new CameraController()
    this.fallbackParticles = new ParticleSystem(this.params.seed, this.params.particleDensity)

    this.pointer = new PointerController(canvas, this.camera, {
      getBodies: () => this.bodies,
      selectBody: (id) => this.selectBody(id),
      setHoveredBody: (id) => this.setHoveredBody(id),
      onCursorStyleChange: (cursor) => {
        this.canvas.style.cursor = cursor
      },
    })

    const rect = canvas.getBoundingClientRect()
    const w = rect.width || window.innerWidth
    const h = rect.height || window.innerHeight
    this.renderer.resize(w, h)
    this.camera.setViewport(w, h)

    this.buildSystem(true)

    // Mount GPU-accelerated PixiJS v8 cosmic layer underneath the transparent observatory canvas
    const hostEl = containerEl ?? canvas.parentElement
    if (hostEl) {
      this.cosmicLayer = new PixiCosmicLayer(
        hostEl,
        this.params.seed,
        w,
        h,
        this.reducedMotion,
        this.activeSignatureConfig,
      )
      const cosmicLayer = this.cosmicLayer
      void cosmicLayer.init(this.bodies).then(() => {
        // The responsive stage may resize while WebGL initializes.
        if (this.cosmicLayer === cosmicLayer) {
          const viewport = this.camera.getViewport()
          cosmicLayer.resize(viewport.width, viewport.height)
        }
      })
    }

    this.resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0]
      if (!entry) return
      const { width, height } = entry.contentRect
      if (width > 0 && height > 0) {
        const previous = this.camera.getViewport()
        this.renderer.resize(width, height)
        this.camera.setViewport(width, height)
        this.cosmicLayer?.resize(width, height)
        // Reframe when the stage moves between the result panel and full screen
        // or rotates. Small browser chrome changes preserve the current view.
        const widthChange = Math.abs(width / previous.width - 1)
        const heightChange = Math.abs(height / previous.height - 1)
        if ((width > height) !== (previous.width > previous.height) ||
          Math.max(widthChange, heightChange) > 0.2) {
          this.resetView()
        }
      }
    })
    this.resizeObserver.observe(canvas)

    document.addEventListener('visibilitychange', this.handleVisibilityChange)
    this.reducedMotionQuery?.addEventListener('change', this.handleReducedMotionChange)

    this.startLoop()
  }

  public setTelemetryListener(listener: TelemetryListener | null): void {
    this.telemetryListener = listener
    if (listener) {
      this.emitTelemetry(true)
    }
  }

  public getParams(): SimulationParams {
    return {
      ...this.params,
      dimensionScores: { ...this.params.dimensionScores },
    }
  }

  public getSignatureConfig(): SignatureConfig {
    return this.activeSignatureConfig
  }

  public getLayers(): VisualLayersConfig {
    return { ...this.layers }
  }

  public getCosmicStats(): CosmicPerfStats | null {
    return this.cosmicLayer?.getStats() ?? null
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId)
      this.rafId = null
    }
    this.pointer.destroy()
    this.resizeObserver.disconnect()
    document.removeEventListener('visibilitychange', this.handleVisibilityChange)
    this.reducedMotionQuery?.removeEventListener('change', this.handleReducedMotionChange)
    this.cosmicLayer?.destroy()
    this.cosmicLayer = null
    this.telemetryListener = null
  }

  // --- Playback & Observational Controls ---

  public togglePlay(): void {
    this.isRunning = !this.isRunning
    this.lastFrameMs = performance.now()
    this.emitTelemetry(true)
  }

  public setNarrative(focus: NarrativeFocus): void { this.narrativeFocus = focus }

  public updateLayers(patch: Partial<VisualLayersConfig>): void {
    this.layers = { ...this.layers, ...patch }
    this.emitTelemetry(true)
  }

  public applyGravityProfile(profile: GravityProfileInput, seed?: string): void {
    this.profile = profile
    if (profile.signature) {
      this.params.signature = profile.signature
    }
    if (profile.dimensionScores) {
      this.params.dimensionScores = {
        ...this.params.dimensionScores,
        ...profile.dimensionScores,
      }
    }
    if (seed) this.params.seed = seed
    this.selectedBodyId = null
    this.buildSystem(false)
    this.emitTelemetry(true)
  }

  /**
   * M2 Signature Preview Lab API:
   * Regenerates the autonomous universe for any of the 8 Cosmic Signatures,
   * 7D gravity scores, or seed using the exact same shared engine and GPU pools.
   */
  public applySignaturePreview(req: SignaturePreviewRequest): void {
    if (this.portraitV4) {
      this.portraitV4 = undefined
      this.profile = undefined
    }
    if (req.signature) {
      this.params.signature = req.signature
    }
    if (req.dimensionScores) {
      this.params.dimensionScores = { ...req.dimensionScores }
      // Clear external override profile so interactive 7D lab scores drive generation directly
      this.profile = undefined
    }
    if (req.seed !== undefined) {
      const cleaned = req.seed.trim()
      if (cleaned.length > 0) {
        this.params.seed = cleaned
      }
    }

    this.buildSystem(false)
    this.emitTelemetry(true)
  }

  /**
   * Atlas V4 Result Binding:
   * Applies a deterministic Atlas visual profile directly into the unified engine
   * while keeping observation state (pan/zoom/inspect) strictly isolated from the result data.
   */
  public applyPortraitV4(result: VisualProfileV4, reveal: RevealMode = 'full'): void {
    this.portraitV4 = result
    this.applyBoundUniverse(bindPortraitV4ToUniverse(result), reveal)
  }

  private applyBoundUniverse(bound: BoundUniverseConfig, reveal: RevealMode): void {
    this.profile = bound.gravityProfileInput
    this.params = { ...this.params, ...bound.simulationParams, dimensionScores: { ...bound.normalizedVisualScores } }
    this.selectedBodyId = null
    this.buildSystem(true)
    this.triggerReveal(reveal)
    this.emitTelemetry(true)
  }

  /**
   * M6.5 · Trigger 5-stage cosmic reveal ceremony ('full' ~6s, 'quick' ~1.35s, or 'none').
   * Respects prefers-reduced-motion automatically.
   */
  public triggerReveal(mode: RevealMode): void {
    this.revealMode = this.reducedMotion ? 'none' : mode
    this.revealElapsed = 0
    evaluateRevealEnvelope(
      0,
      this.revealMode,
      this.motionConfig,
      this.reducedMotion,
      this.revealEnvelope,
    )
    this.emitTelemetry(true)
  }

  public skipReveal(): void {
    this.revealMode = 'none'
    this.revealElapsed = this.motionConfig.revealDuration
    evaluateRevealEnvelope(
      this.revealElapsed,
      'none',
      this.motionConfig,
      this.reducedMotion,
      this.revealEnvelope,
    )
    this.emitTelemetry(true)
  }

  public getMotionConfig(): MotionConfig {
    return { ...this.motionConfig }
  }

  /**
   * Deterministically rebuild the exact same (signature, seed, dimensionScores) universe from t = 0.
   */
  public regenerateCurrent(): void {
    this.buildSystem(false)
    this.emitTelemetry(true)
  }

  private buildSystem(immediateCamera: boolean): void {
    const generated = generateUniverse(this.params, this.profile)
    const sig = generated.signatureConfig
    this.activeSignatureConfig = sig

    this.params.signature = generated.signature
    this.params.dimensionScores = { ...generated.dimensionScores }
    this.params.gravity = sig.motionProfile.gravity
    this.params.softening = sig.motionProfile.softening
    this.params.simulationSpeed = sig.motionProfile.simulationSpeed
    this.params.trailLength = sig.motionProfile.trailLength
    this.params.bodyCount = generated.bodies.length

    this.bodies = generated.bodies
    if (this.portraitV4) presentV4UniverseBodies(this.bodies, this.portraitV4)
    this.labelLayoutEpoch += 1
    this.elapsedTime = 0
    this.accumulator = 0

    // Keep observational selection strictly isolated; drop only if body doesn't exist in this signature
    if (this.selectedBodyId) {
      const stillPresent = this.bodies.some((b) => b.id === this.selectedBodyId)
      if (!stillPresent) {
        this.selectedBodyId = null
      } else {
        for (const b of this.bodies) {
          b.selected = b.id === this.selectedBodyId
        }
      }
    }

    this.fallbackParticles.rebuild(this.params.seed, this.params.particleDensity)

    computeAccelerations(this.bodies, this.getGravityOptions(), null)
    const prewarmSteps =
      this.params.signature === 'DEEP_DRIFT'
        ? 540
        : this.params.signature === 'CHAOTIC_ATTRACTOR'
          ? 460
          : 420
    prewarmPhysicalTrails(this.bodies, this.getGravityOptions(), this.params.trailLength, prewarmSteps)
    this.camera.fitToBodies(this.bodies, immediateCamera, sig.cameraComposition)
    this.cosmicLayer?.reconfigure(this.params.seed, this.bodies, sig)
  }

  // --- Camera / View Controls (Never Alter Physics State) ---

  public zoomIn(): void {
    this.camera.zoomByStep(1)
    this.emitTelemetry(true)
  }

  public zoomOut(): void {
    this.camera.zoomByStep(-1)
    this.emitTelemetry(true)
  }

  public setPortraitOverview(enabled: boolean): void {
    this.portraitOverview = enabled
    this.resetView()
  }

  public resetView(): void {
    this.camera.setCompactOverview(this.portraitOverview && window.innerWidth < 960)
    this.camera.fitToBodies(this.bodies, false, this.activeSignatureConfig.cameraComposition)
    this.emitTelemetry(true)
  }

  // --- Inspection Selection ---

  public selectBody(id: CelestialBodyId | null): void {
    this.selectedBodyId = id
    for (const b of this.bodies) {
      b.selected = b.id === id
    }
    if (id) {
      const target = this.bodies.find((b) => b.id === id)
      if (target) {
        this.camera.state.targetX = this.camera.state.targetX * 0.52 + target.position.x * 0.48
        this.camera.state.targetY = this.camera.state.targetY * 0.52 + target.position.y * 0.48
        this.camera.state.targetZoom = Math.min(2.2, Math.max(this.camera.state.targetZoom, 1.06))
      }
    }
    this.emitTelemetry(true)
  }

  private setHoveredBody(id: CelestialBodyId | null): void {
    if (this.hoveredBodyId === id) return
    this.hoveredBodyId = id
    for (const b of this.bodies) {
      b.hovered = b.id === id
    }
  }

  // --- Autonomous Shared Animation Loop ---

  private getGravityOptions() {
    return {
      gravity: this.params.gravity,
      softening: this.params.softening,
    }
  }

  private handleVisibilityChange = (): void => {
    this.isPausedByVisibility = document.hidden
    this.lastFrameMs = performance.now()
    this.accumulator = 0
    this.emitTelemetry(true)
  }

  private handleReducedMotionChange = (e: MediaQueryListEvent): void => {
    this.reducedMotion = e.matches
    this.cosmicLayer?.setReducedMotion(e.matches)
    if (e.matches && this.revealMode !== 'none') {
      this.skipReveal()
    }
  }

  private startLoop(): void {
    this.lastFrameMs = performance.now()
    const tick = (nowMs: number) => {
      this.rafId = requestAnimationFrame(tick)

      const rawDt = Math.max(0, (nowMs - this.lastFrameMs) / 1000)
      this.lastFrameMs = nowMs
      const frameDt = Math.min(rawDt, PHYSICS_LIMITS.MAX_FRAME_DT)

      this.camera.update(frameDt)

      // Advance 5-stage Cosmic Reveal ceremony smoothly inside the single rAF loop
      // Use wall-clock dt (clamped at 0.35s) so 6s / 1.35s reveals never stretch on low-FPS devices
      if (this.revealMode !== 'none' && !this.isPausedByVisibility) {
        this.revealElapsed += Math.min(rawDt, 0.35)
        evaluateRevealEnvelope(
          this.revealElapsed,
          this.revealMode,
          this.motionConfig,
          this.reducedMotion,
          this.revealEnvelope,
        )
        if (!this.revealEnvelope.isActive) {
          this.revealMode = 'none'
          this.emitTelemetry(true)
        }
      }

      const gravityOpts = this.getGravityOptions()
      const stepping = this.isRunning && !this.isPausedByVisibility
      const motionScale = this.reducedMotion ? 0.35 : 1.0

      // Priority 1: Independent simulationTimeScale (0.20) slows orbital cadence to majestic
      // 120-240s primary / 60-120s secondary visual cycles while keeping fixed dt = 1/120 Verlet exact.
      const simDt = stepping
        ? frameDt * this.params.simulationSpeed * this.motionConfig.simulationTimeScale * motionScale
        : 0

      if (stepping) {
        this.visualTime += frameDt * motionScale
        this.accumulator += simDt

        const fixedDt = PHYSICS_LIMITS.FIXED_DT
        let subSteps = 0
        const maxSubSteps = 12

        while (this.accumulator >= fixedDt && subSteps < maxSubSteps) {
          stepVelocityVerlet(
            this.bodies,
            fixedDt,
            gravityOpts,
            this.params.trailLength,
            null,
          )
          this.elapsedTime += fixedDt
          this.accumulator -= fixedDt
          subSteps++
        }

        if (subSteps >= maxSubSteps) {
          this.accumulator = 0
        }

        if (!this.cosmicLayer?.isReady()) {
          this.fallbackParticles.step(
            Math.min(0.035, frameDt * this.motionConfig.dustTimeScale),
            this.bodies,
            gravityOpts,
          )
        }
      } else {
        this.visualTime += frameDt * (this.reducedMotion ? 0 : 0.14)
      }

      updateTechnogenicClocks(
        this.visualTime,
        this.motionConfig,
        this.reducedMotion,
        this.technogenicClocks,
      )

      // Tactile Orbit Drag & Weightless Damped Spring Return (stiffness 0.018, damping 0.90)
      let pulledBody: CelestialBody | undefined
      let origX = 0
      let origY = 0
      if (tactileOrbitPull.id) {
        if (!tactileOrbitPull.isDragging) {
          const dtScale = Math.min(2.5, Math.max(0.4, frameDt * 60))
          const ax = -0.018 * tactileOrbitPull.offsetX
          const ay = -0.018 * tactileOrbitPull.offsetY
          tactileOrbitPull.velX = (tactileOrbitPull.velX + ax * dtScale) * Math.pow(0.90, dtScale)
          tactileOrbitPull.velY = (tactileOrbitPull.velY + ay * dtScale) * Math.pow(0.90, dtScale)
          tactileOrbitPull.offsetX += tactileOrbitPull.velX * dtScale
          tactileOrbitPull.offsetY += tactileOrbitPull.velY * dtScale
          if (
            Math.hypot(tactileOrbitPull.offsetX, tactileOrbitPull.offsetY) < 0.25 &&
            Math.hypot(tactileOrbitPull.velX, tactileOrbitPull.velY) < 0.08
          ) {
            tactileOrbitPull.offsetX = 0
            tactileOrbitPull.offsetY = 0
            tactileOrbitPull.velX = 0
            tactileOrbitPull.velY = 0
            tactileOrbitPull.id = null
          }
        }
        if (tactileOrbitPull.id) {
          pulledBody = this.bodies.find((b) => b.id === tactileOrbitPull.id)
          if (pulledBody) {
            origX = pulledBody.position.x
            origY = pulledBody.position.y
            pulledBody.position.x += tactileOrbitPull.offsetX
            pulledBody.position.y += tactileOrbitPull.offsetY
          }
        }
      }

      const webglReady = Boolean(this.cosmicLayer?.isReady())
      if (webglReady && this.cosmicLayer) {
        this.cosmicLayer.stepAndRender(
          frameDt * motionScale,
          stepping,
          this.visualTime,
          this.motionConfig,
          this.technogenicClocks,
          this.revealEnvelope,
          this.camera,
          this.bodies,
          gravityOpts,
          this.layers.showField,
        )
      }

      this.renderer.render(this.camera, this.fallbackParticles, {
        signature: this.params.signature,
        signatureConfig: this.activeSignatureConfig,
        bodies: this.bodies,
        layers: this.layers,
        gravityOptions: gravityOpts,
        trailLength: this.params.trailLength,
        timeSec: this.visualTime,
        stellarTimeSec: this.visualTime * this.motionConfig.stellarPulseTimeScale,
        atmosphereTimeSec: this.visualTime * this.motionConfig.atmosphereTimeScale,
        technogenicClocks: this.technogenicClocks,
        labelLayoutEpoch: this.labelLayoutEpoch,
        reveal: this.revealEnvelope,
        hasWebGLBackdrop: webglReady,
        reducedMotion: this.reducedMotion,
        narrative: this.narrativeFocus,
        fieldParameters: this.activeSignatureConfig.fieldParameters,
      })

      if (pulledBody) {
        pulledBody.position.x = origX
        pulledBody.position.y = origY
      }

      if (nowMs - this.lastTelemetryMs >= 66) {
        this.lastTelemetryMs = nowMs
        this.emitTelemetry(false)
      }
    }

    this.rafId = requestAnimationFrame(tick)
  }

  private emitTelemetry(force: boolean): void {
    if (!this.telemetryListener) return
    if (force) {
      this.lastTelemetryMs = performance.now()
    }

    let totalKE = 0
    let maxDist = 0
    const bodyItems: BodyTelemetryItem[] = this.bodies.map((b) => {
      const speed = Math.hypot(b.velocity.x, b.velocity.y)
      totalKE += 0.5 * b.mass * speed * speed
      const dist = Math.hypot(b.position.x, b.position.y)
      if (dist > maxDist) maxDist = dist

      return {
        id: b.id,
        displayCode: b.displayCode,
        nameEn: b.nameEn,
        nameZh: b.nameZh,
        meaning: b.meaning,
        meaningEn: b.meaningEn,
        color: b.color,
        mass: b.mass,
        radius: b.radius,
        luminosity: b.luminosity,
        speed,
        position: { x: b.position.x, y: b.position.y },
        velocity: { x: b.velocity.x, y: b.velocity.y },
        influence: b.influence,
        netPull: b.netPull,
        dominantAttractorId: b.dominantAttractorId,
        influenceState: b.influenceState,
        hierarchyRank: b.hierarchyRank,
      }
    })

    this.telemetryListener({
      isRunning: this.isRunning,
      isPausedByVisibility: this.isPausedByVisibility,
      elapsedTime: this.elapsedTime,
      seed: this.params.seed,
      signature: this.activeSignatureConfig.id,
      zoom: this.camera.state.zoom,
      selectedBodyId: this.selectedBodyId,
      hoveredBodyId: this.hoveredBodyId,
      bodies: bodyItems,
      totalKineticEnergy: totalKE,
      systemBoundsRadius: maxDist,
      reveal: {
        isActive: this.revealEnvelope.isActive,
        stage: this.revealEnvelope.stage,
        stageLabel: this.revealEnvelope.stageLabel,
        progress: this.revealEnvelope.progress,
        uiRevealProgress: this.revealEnvelope.uiRevealProgress,
      },
    })
  }
}
