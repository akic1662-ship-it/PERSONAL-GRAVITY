/**
 * M6.5 · Unified Motion Art Direction & 5-Stage Cosmic Reveal Configuration.
 *
 * All time domains are driven from ONE shared requestAnimationFrame loop in
 * UniverseSimulation, ensuring decoupled artistic pacing without breaking
 * fixed-timestep Velocity Verlet stability.
 */

export interface MotionConfig {
  /** Physics time multiplier (~0.20 -> majestic 120-240s primary & 60-120s secondary visual cycles). */
  readonly simulationTimeScale: number
  /** Layer 1 Deep Space parallax drift & subtle starlight scintillation (45-120s cadence). */
  readonly backgroundTimeScale: number
  /** Layer 2 Mid-ground Simplex/Curl cosmic dust flow & gravitational curvature. */
  readonly dustTimeScale: number
  /** Layer 4 Orbital ring & trajectory micro-particles (10-30s continuous life). */
  readonly orbitalParticleTimeScale: number
  /** Layer 3 Photosphere surface drift, corona breathing & micro-jets. */
  readonly stellarPulseTimeScale: number
  /** Layer 4 GLSL gravitational lensing refraction cadence. */
  readonly lensingTimeScale: number
  /** Layer 5 Atmospheric luminance breathing & subtle depth shift. */
  readonly atmosphereTimeScale: number
  /** Full 5-stage first-time cosmic reveal ceremony duration in seconds (5-7s target). */
  readonly revealDuration: number
  /** Short gentle fade-in duration in seconds when revisiting a saved archive. */
  readonly quickRevealDuration: number
  /** Observatory Intro ceremony duration in ms (3000-4000ms target). */
  readonly introDuration: number
  /** Question title enter duration in ms (350ms spec). */
  readonly questionEnterDuration: number
  /** Question context description enter duration in ms (450ms spec). */
  readonly questionDescriptionDuration: number
  /** Sequential option reveal stagger interval in ms (80ms spec). */
  readonly optionStagger: number
  /** Option selection feedback (border, reticle, radial wave, particles) duration in ms. */
  readonly selectionDuration: number
  /** Uniform inter-question transition duration in ms (400-500ms spec). */
  readonly transitionDuration: number
  /** Orbital progress pulse travel & node glow duration in ms. */
  readonly progressDuration: number
  /** Final Signal Synthesis convergence ceremony duration in ms before handing off to Cosmic Reveal. */
  readonly synthesisDuration: number
  /** Technogenic V2: Independent slow core luminance & plasma breathing cadence. */
  readonly corePulseSpeed: number
  /** Technogenic V2: Independent slow 3D holographic shell axial rotation speed. */
  readonly shellRotationSpeed: number
  /** Technogenic V2: Independent slow surface wireframe & topographic scan wave cadence. */
  readonly gridScanSpeed: number
  /** Technogenic V2: Independent slow segmented mechanical ring rotation multiplier. */
  readonly ringRotationSpeed: number
  /** Technogenic V2: Independent slow internal core & filament energy advection speed. */
  readonly energyFlowSpeed: number
  /** Technogenic V2: Independent slow micro-satellite orbital cadence. */
  readonly satelliteOrbitSpeed: number
  /** Technogenic V2: Independent slow telemetry signal ripple expansion cadence. */
  readonly signalRippleSpeed: number
}

export interface TechnogenicClocks {
  corePulse: number
  shellRotation: number
  gridScan: number
  ringRotation: number
  energyFlow: number
  satelliteOrbit: number
  signalRipple: number
}

export function createTechnogenicClocks(): TechnogenicClocks {
  return {
    corePulse: 0,
    shellRotation: 0,
    gridScan: 0,
    ringRotation: 0,
    energyFlow: 0,
    satelliteOrbit: 0,
    signalRipple: 0,
  }
}

export function updateTechnogenicClocks(
  visualTimeSec: number,
  motion: MotionConfig,
  reducedMotion: boolean,
  out: TechnogenicClocks,
): TechnogenicClocks {
  const scale = reducedMotion ? 0.12 : 1.0
  out.corePulse = visualTimeSec * motion.corePulseSpeed * scale
  out.shellRotation = visualTimeSec * motion.shellRotationSpeed * scale
  out.gridScan = visualTimeSec * motion.gridScanSpeed * scale
  out.ringRotation = visualTimeSec * motion.ringRotationSpeed * scale
  out.energyFlow = visualTimeSec * motion.energyFlowSpeed * scale
  out.satelliteOrbit = visualTimeSec * motion.satelliteOrbitSpeed * scale
  out.signalRipple = visualTimeSec * motion.signalRippleSpeed * scale
  return out
}

export const DEFAULT_MOTION_CONFIG: MotionConfig = {
  simulationTimeScale: 0.2,
  backgroundTimeScale: 0.3,
  dustTimeScale: 0.38,
  orbitalParticleTimeScale: 0.58,
  stellarPulseTimeScale: 0.42,
  lensingTimeScale: 0.32,
  atmosphereTimeScale: 0.26,
  revealDuration: 7.2,
  quickRevealDuration: 1.35,
  introDuration: 3400,
  questionEnterDuration: 350,
  questionDescriptionDuration: 450,
  optionStagger: 80,
  selectionDuration: 340,
  transitionDuration: 440,
  progressDuration: 460,
  synthesisDuration: 1700,
  corePulseSpeed: 0.34,
  shellRotationSpeed: 0.14,
  gridScanSpeed: 0.22,
  ringRotationSpeed: 0.24,
  energyFlowSpeed: 0.28,
  satelliteOrbitSpeed: 0.36,
  signalRippleSpeed: 0.18,
}

export function detectReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * Generates unified CSS custom properties from MotionConfig so all Vue components
 * share one authoritative timing contract without conflicting hardcoded durations.
 */
export function getTestMotionCssVars(
  config: MotionConfig = DEFAULT_MOTION_CONFIG,
  reducedMotion = false,
): Record<string, string> {
  if (reducedMotion) {
    return {
      '--motion-intro': '0ms',
      '--motion-question-enter': '0ms',
      '--motion-desc-enter': '0ms',
      '--motion-option-stagger': '0ms',
      '--motion-selection': '120ms',
      '--motion-transition': '0ms',
      '--motion-progress': '120ms',
      '--motion-synthesis': '0ms',
    }
  }
  return {
    '--motion-intro': `${config.introDuration}ms`,
    '--motion-question-enter': `${config.questionEnterDuration}ms`,
    '--motion-desc-enter': `${config.questionDescriptionDuration}ms`,
    '--motion-option-stagger': `${config.optionStagger}ms`,
    '--motion-selection': `${config.selectionDuration}ms`,
    '--motion-transition': `${config.transitionDuration}ms`,
    '--motion-progress': `${config.progressDuration}ms`,
    '--motion-synthesis': `${config.synthesisDuration}ms`,
  }
}

export type RevealMode = 'none' | 'quick' | 'full'

export type RevealStageId =
  | 'THE_VOID'
  | 'FIRST_LIGHT'
  | 'GRAVITY'
  | 'ORBIT'
  | 'REVELATION'
  | 'COMPLETE'

export interface RevealEnvelope {
  isActive: boolean
  mode: RevealMode
  stage: RevealStageId
  stageLabel: string
  progress: number
  deepSpaceAlpha: number
  dustAlpha: number
  lensingAlpha: number
  primaryBodyAlpha: number
  secondaryBodyAlpha: number
  trailsAlpha: number
  orbitalParticleAlpha: number
  labelsAlpha: number
  uiRevealProgress: number
}

function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v
}

function easeOutCubic(t: number): number {
  const x = clamp01(t)
  return 1 - Math.pow(1 - x, 3)
}

function easeInOutSine(t: number): number {
  const x = clamp01(t)
  return 0.5 - 0.5 * Math.cos(Math.PI * x)
}

function windowEase(progress: number, start: number, end: number): number {
  if (progress <= start) return 0
  if (progress >= end) return 1
  return easeInOutSine((progress - start) / (end - start))
}

export function createCompleteRevealEnvelope(): RevealEnvelope {
  return {
    isActive: false,
    mode: 'none',
    stage: 'COMPLETE',
    stageLabel: '',
    progress: 1,
    deepSpaceAlpha: 1,
    dustAlpha: 1,
    lensingAlpha: 1,
    primaryBodyAlpha: 1,
    secondaryBodyAlpha: 1,
    trailsAlpha: 1,
    orbitalParticleAlpha: 1,
    labelsAlpha: 1,
    uiRevealProgress: 1,
  }
}

/**
 * Zero-allocation in-place evaluator for the 5-stage Cosmic Reveal ceremony:
 *   1. THE VOID      (0.00 - 0.18): deep darkness, sparse distant stars awaken
 *   2. FIRST LIGHT   (0.18 - 0.40): distant dust bands & spatial depth emerge
 *   3. GRAVITY       (0.40 - 0.64): primary gravitational anchors & lensing illuminate
 *   4. ORBIT         (0.64 - 0.84): secondary bodies & orbital calligraphy materialize
 *   5. REVELATION    (0.84 - 1.00): labels, Cosmic Signature & observation UI appear
 */
export function evaluateRevealEnvelope(
  elapsedSec: number,
  mode: RevealMode,
  config: MotionConfig,
  reducedMotion: boolean,
  out: RevealEnvelope,
): RevealEnvelope {
  if (mode === 'none' || reducedMotion) {
    out.isActive = false
    out.mode = 'none'
    out.stage = 'COMPLETE'
    out.stageLabel = ''
    out.progress = 1
    out.deepSpaceAlpha = 1
    out.dustAlpha = 1
    out.lensingAlpha = 1
    out.primaryBodyAlpha = 1
    out.secondaryBodyAlpha = 1
    out.trailsAlpha = 1
    out.orbitalParticleAlpha = 1
    out.labelsAlpha = 1
    out.uiRevealProgress = 1
    return out
  }

  if (mode === 'quick') {
    const p = clamp01(elapsedSec / Math.max(0.25, config.quickRevealDuration))
    const e = easeOutCubic(p)
    const done = p >= 1
    out.isActive = !done
    out.mode = done ? 'none' : 'quick'
    out.stage = done ? 'COMPLETE' : 'REVELATION'
    out.stageLabel = ''
    out.progress = p
    out.deepSpaceAlpha = 0.4 + 0.6 * e
    out.dustAlpha = 0.3 + 0.7 * e
    out.lensingAlpha = e
    out.primaryBodyAlpha = e
    out.secondaryBodyAlpha = windowEase(p, 0.12, 0.85)
    out.trailsAlpha = windowEase(p, 0.18, 0.92)
    out.orbitalParticleAlpha = windowEase(p, 0.15, 0.9)
    out.labelsAlpha = windowEase(p, 0.35, 1.0)
    out.uiRevealProgress = windowEase(p, 0.25, 1.0)
    return out
  }

  // Full 5-stage ~6.0s ceremony
  const p = clamp01(elapsedSec / Math.max(1.0, config.revealDuration))
  const done = p >= 1
  out.isActive = !done
  out.mode = done ? 'none' : 'full'
  out.progress = p

  if (done) {
    out.stage = 'COMPLETE'
    out.stageLabel = ''
  } else if (p < 0.18) {
    out.stage = 'THE_VOID'
    out.stageLabel = 'I · THE VOID'
  } else if (p < 0.4) {
    out.stage = 'FIRST_LIGHT'
    out.stageLabel = 'II · FIRST LIGHT'
  } else if (p < 0.64) {
    out.stage = 'GRAVITY'
    out.stageLabel = 'III · GRAVITY'
  } else if (p < 0.84) {
    out.stage = 'ORBIT'
    out.stageLabel = 'IV · ORBIT'
  } else {
    out.stage = 'REVELATION'
    out.stageLabel = 'V · REVELATION'
  }

  // Smooth overlapping layer envelopes: complete full cosmos by p=0.82,
  // hold pure contemplation for ~1.0s (0.82 -> 0.96), then open portrait UI.
  out.deepSpaceAlpha = 0.08 + 0.92 * windowEase(p, 0.0, 0.30)
  out.dustAlpha = windowEase(p, 0.14, 0.48)
  out.lensingAlpha = windowEase(p, 0.30, 0.58)
  out.primaryBodyAlpha = windowEase(p, 0.32, 0.56)
  out.secondaryBodyAlpha = windowEase(p, 0.48, 0.72)
  out.trailsAlpha = windowEase(p, 0.50, 0.76)
  out.orbitalParticleAlpha = windowEase(p, 0.44, 0.74)
  out.labelsAlpha = windowEase(p, 0.68, 0.82)
  out.uiRevealProgress = windowEase(p, 0.96, 1.0)
  return out
}
