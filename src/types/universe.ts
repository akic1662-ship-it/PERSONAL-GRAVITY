/**
 * Core domain types for PERSONAL GRAVITY · M1 Universe Playground.
 * Architected to decouple physics simulation, procedural rendering,
 * deterministic generation, and future psychological/signature layers.
 */

export type CelestialBodyId = 'AU' | 'CO' | 'CR' | 'AC' | 'SE' | 'EX' | 'ME'

/**
 * Reserved for future Cosmic Signature system.
 * Each signature acts as a topological initialization rule in the Universe Generator,
 * never as a separate page or renderer.
 */
export type CosmicSignatureId =
  | 'ONE_TRUE_CENTER'
  | 'DOUBLE_GRAVITY'
  | 'MANY_BODY_THEORY'
  | 'DEEP_WELL'
  | 'OFF_AXIS'
  | 'SPIRAL_FIELD'
  | 'DEEP_DRIFT'
  | 'CHAOTIC_ATTRACTOR'

export interface Vec2 {
  x: number
  y: number
}

export interface TrailPoint {
  x: number
  y: number
  speed: number
}

export type InfluenceState =
  | 'ANCHOR'
  | 'COUPLED'
  | 'ORBITING'
  | 'PERTURBED'
  | 'DRIFTING'

export type ReticleStyle = 'caliper' | 'meridian' | 'compass' | 'harmonic' | 'minimal'
export type CoreArchetype = 'beacon' | 'ringed' | 'radiant' | 'astrolabe' | 'banded' | 'comet' | 'lens'

/**
 * Config-driven visual profile shared by the unified procedural body renderer.
 * Differentiates the 7 celestial bodies through structure, photosphere contrast,
 * rings, filaments, lensing arcs, and dust halos rather than separate components.
 */
export interface CelestialVisualProfile {
  coreArchetype: CoreArchetype
  coreColor: string
  midColor: string
  rimColor: string
  trailColor: string
  ringCount: number
  ringEccentricity: number
  ringTilt: number
  ringOpacity: number
  ringSpread: number
  filamentCount: number
  coronaRatio: number
  hasLensingArc: boolean
  hasCometWake: boolean
  particleCount: number
  particleRadiusRatio: number
  reticleStyle: ReticleStyle
  surfaceBands: number
}

/**
 * Static definition for each of the 7 gravitational dimensions.
 */
export interface CelestialBodyConfig {
  id: CelestialBodyId
  /** User-facing short display code (AU / CO / MA / RE / SE / EX / CT), decoupled from stable internal id. */
  displayCode: string
  nameEn: string
  nameZh: string
  meaning: string
  meaningEn: string
  color: string
  baseMassWeight: number
  baseLuminosity: number
  orbitalAffinity: number
  visual: CelestialVisualProfile
}

/**
 * Runtime state of a celestial body inside the N-body simulation.
 */
export interface CelestialBody {
  id: CelestialBodyId
  displayCode: string
  nameEn: string
  nameZh: string
  meaning: string
  meaningEn: string
  mass: number
  radius: number
  luminosity: number
  position: Vec2
  velocity: Vec2
  acceleration: Vec2
  color: string
  visual: CelestialVisualProfile
  trail: TrailPoint[]
  selected: boolean
  hovered: boolean
  /** Normalized gravitational dominance / coupling index in [0, 1]. */
  influence: number
  /** Magnitude of current gravitational acceleration. */
  netPull: number
  /** ID of the body currently exerting the strongest pull on this body. */
  dominantAttractorId: CelestialBodyId | null
  /** Qualitative dynamic state computed from mass share & orbital pull. */
  influenceState: InfluenceState
  /** Relative hierarchy rank (0 = primary anchor mass). */
  hierarchyRank: number
  /** Deterministic per-body phase offset for subtle procedural structure motion. */
  phase: number
}

/**
 * Immutable snapshot of initial body states so RESET restores the exact
 * generated configuration cleanly.
 */
export interface InitialBodySnapshot {
  id: CelestialBodyId
  mass: number
  luminosity: number
  position: Vec2
  velocity: Vec2
  phase: number
}

export type DimensionScores = Record<CelestialBodyId, number>

export type SignatureTopologyMode =
  | 'centered-hierarchy'
  | 'binary-barycenter'
  | 'polycentric-clusters'
  | 'deep-well-lens'
  | 'off-axis-eccentric'
  | 'spiral-arms'
  | 'open-drift'
  | 'chaotic-multi-well'

export type SignatureParticleDistribution =
  | 'centered'
  | 'binary-bridge'
  | 'multi-node'
  | 'well-infall'
  | 'off-axis-shifted'
  | 'spiral-arms'
  | 'sparse-drift'
  | 'chaotic-eddy'

export interface SignatureMassDistribution {
  label: string
  primaryShare: number
  minMass: number
  maxMass: number
}

export interface SignatureOrbitalParameters {
  label: string
  minRadius: number
  maxRadius: number
  eccentricityRange: readonly [number, number]
  velocityFactor: number
  radialKick: number
  retrogradeChance: number
}

export interface SignatureFieldParameters {
  contourEmphasis: number
  streamlineGain: number
}

export interface SignatureCameraComposition {
  offsetX: number
  offsetY: number
  zoomMultiplier: number
}

export interface SignatureMotionProfile {
  gravity: number
  softening: number
  simulationSpeed: number
  trailLength: number
}

/**
 * Unified declarative SignaturePreset / SignatureConfig for all 8 Cosmic Signatures.
 * Every signature shares the exact same physics solver, body renderer, GPU particle
 * system, camera, and observation controls — differentiated purely by this preset.
 */
export interface SignatureConfig {
  id: CosmicSignatureId
  index: string
  nameEn: string
  nameZh: string
  summary: string
  bodyCount: number
  topology: SignatureTopologyMode
  primaryBodyCount: number
  massDistribution: SignatureMassDistribution
  initialPositions: string
  initialVelocities: string
  orbitalParameters: SignatureOrbitalParameters
  particleDistribution: SignatureParticleDistribution
  dustDensity: number
  lensingStrength: number
  fieldParameters: SignatureFieldParameters
  cameraComposition: SignatureCameraComposition
  motionProfile: SignatureMotionProfile
}

/**
 * Input payload passed into the unified Universe Generator.
 */
export interface GravityProfileInput {
  dimensionScores?: Partial<Record<CelestialBodyId, number>>
  idealDistribution?: Partial<Record<CelestialBodyId, number>>
  signature?: CosmicSignatureId
}

/**
 * Parameters controllable via Universe Generator & Signature Engine.
 */
export interface SimulationParams {
  seed: string
  signature: CosmicSignatureId
  dimensionScores: DimensionScores
  gravity: number
  initialVelocity: number
  trailLength: number
  particleDensity: number
  simulationSpeed: number
  bodyCount: number
  softening: number
}

/**
 * Visual layer visibility toggles.
 */
export interface VisualLayersConfig {
  showTrails: boolean
  showField: boolean
  showLabels: boolean
}

/**
 * Camera state in world coordinates.
 */
export interface CameraState {
  x: number
  y: number
  zoom: number
  targetX: number
  targetY: number
  targetZoom: number
}

/**
 * Lightweight massless tracer particle advected by the true N-body field.
 */
export interface FieldParticle {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  maxLife: number
  size: number
  alpha: number
  tint: string
}

/**
 * Distant static observatory background star grain.
 */
export interface BackgroundStar {
  x: number
  y: number
  size: number
  alpha: number
  parallax: number
  tint: string
}

/**
 * Complete snapshot emitted to the UI layer at throttled cadence
 * so Vue components remain completely decoupled from simulation internals.
 */
export interface SimulationRevealTelemetry {
  isActive: boolean
  stage: string
  stageLabel: string
  progress: number
  uiRevealProgress: number
}

export interface SimulationTelemetry {
  isRunning: boolean
  isPausedByVisibility: boolean
  elapsedTime: number
  seed: string
  signature: CosmicSignatureId
  zoom: number
  selectedBodyId: CelestialBodyId | null
  hoveredBodyId: CelestialBodyId | null
  bodies: ReadonlyArray<BodyTelemetryItem>
  totalKineticEnergy: number
  systemBoundsRadius: number
  reveal: SimulationRevealTelemetry
}

export interface BodyTelemetryItem {
  id: CelestialBodyId
  displayCode: string
  nameEn: string
  nameZh: string
  meaning: string
  meaningEn: string
  color: string
  mass: number
  radius: number
  luminosity: number
  speed: number
  position: Vec2
  velocity: Vec2
  influence: number
  netPull: number
  dominantAttractorId: CelestialBodyId | null
  influenceState: InfluenceState
  hierarchyRank: number
}

/**
 * Generator output containing bodies + immutable initial snapshots + resolved SignatureConfig.
 */
export interface GeneratedUniverse {
  seed: string
  signature: CosmicSignatureId
  signatureConfig: SignatureConfig
  dimensionScores: DimensionScores
  bodies: CelestialBody[]
  initialSnapshots: InitialBodySnapshot[]
}
