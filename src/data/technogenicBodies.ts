import type { CelestialBodyId } from '../types/universe'

/**
 * PERSONAL GRAVITY · Technogenic Celestial Bodies V2 Material & Architecture Spec.
 *
 * Every celestial body shares a unified 6-layer procedural architecture:
 *   1. CORE      — Internal luminous energy core & pulsing filaments
 *   2. SHELL     — Translucent metallic, crystalline, or nested holographic dual-shell
 *   3. GRID      — 3D spherical wireframe, digital topography & slow scanlines
 *   4. RINGS     — Multi-plane segmented mechanical orbital rings with graduations
 *   5. SIGNAL    — Precision telemetry nodes, crosshairs & slow signal ripples
 *   6. PARTICLES — Orbiting micro-satellites & localized harmonic particle clusters
 *
 * Palette adheres strictly to futuristic scientific instrumentation & astrophotography
 * mineral/metallic tones (platinum, champagne amber, oxide terracotta, brushed gold,
 * celadon slate, glacial ice-blue, pale rose-silver) — avoiding cheap cyberpunk neon.
 */

export type RgbTuple = readonly [number, number, number]

export interface MechanicalRingSpec {
  /** Radius relative to celestial body radius. */
  readonly radiusRatio: number
  /** Elliptical foreshortening factor in [0.18, 0.96] (lower = more edge-on tilt). */
  readonly eccentricity: number
  /** Inclination angle in radians. */
  readonly tiltRad: number
  /** Angular rotation rate (positive CCW, negative CW). */
  readonly angularSpeed: number
  /** Segment arc ranges in radians [start, end]; single [0, 2π] means closed ring. */
  readonly arcs: readonly (readonly [number, number])[]
  /** Number of fine mechanical tick marks around the full circumference (0 = none). */
  readonly tickCount: number
  /** Major tick interval (e.g. every 4th tick is longer). */
  readonly majorTickEvery: number
  /** Whether to draw a twin parallel vernier track. */
  readonly doubleTrack: boolean
  /** Stroke thickness multiplier. */
  readonly widthMul: number
  /** Base alpha opacity. */
  readonly alpha: number
  /** Minimum LOD level [0..1] required to render this ring. */
  readonly minLod: number
}

export interface MicroSatelliteSpec {
  /** Orbit radius relative to celestial body radius. */
  readonly radiusRatio: number
  /** Elliptical foreshortening factor. */
  readonly eccentricity: number
  /** Orbital plane tilt in radians. */
  readonly tiltRad: number
  /** Initial orbital phase in radians. */
  readonly phase: number
  /** Angular orbital speed. */
  readonly speed: number
  /** Visual radius in px (scaled softly by zoom). */
  readonly size: number
  /** Wake arc length in radians. */
  readonly trailArc: number
  /** Optional twin cluster marker (used by CONNECTION coupled nodes). */
  readonly coupledTwin?: boolean
}

export interface TechnogenicBodySpec {
  readonly id: CelestialBodyId
  /** Integer index [0..6] passed to WebGL2 fragment shader uBodyType. */
  readonly shaderIndex: number
  readonly codeLabel: string
  readonly materialLabelEn: string
  readonly materialLabelZh: string
  readonly specSummary: string

  // Refined mineral-holographic RGB [0..1] palettes for GPU shader + hex for 2D vector layer
  readonly coreRgb: RgbTuple
  readonly shellRgb: RgbTuple
  readonly gridRgb: RgbTuple
  readonly accentRgb: RgbTuple
  readonly coreHex: string
  readonly shellHex: string
  readonly ringHex: string
  readonly signalHex: string

  // Layer 1 · CORE
  readonly coreRadius: number
  readonly coreIntensity: number
  readonly corePulseAmp: number
  readonly corePulseFreq: number
  readonly nestedShells: number

  // Layer 2 · SHELL
  readonly shellOpacity: number
  readonly fresnelPower: number
  readonly axialTiltRad: number
  readonly shellRotSpeed: number
  /** Shader topography style: 0=open-geodesic, 1=harmonic-wave, 2=fractured-tectonic, 3=machined-bands, 4=armored-hex, 5=cartographic-dots, 6=nested-iris */
  readonly topoStyle: number

  // Layer 3 · GRID & SCAN
  readonly latCount: number
  readonly lonCount: number
  readonly gridOpacity: number
  readonly scanSpeed: number
  readonly scanWidth: number

  // Layer 4 · RINGS
  readonly rings: readonly MechanicalRingSpec[]

  // Layer 5 · SIGNAL
  readonly signalNodeCount: number
  readonly rippleCount: number
  readonly rippleMaxRatio: number
  readonly crosshairStyle: 'open-caliper' | 'harmonic-twin' | 'radial-jet' | 'compass-vernier' | 'shield-lock' | 'polar-axis' | 'concentric-iris'
  readonly hasEnergyJets: boolean

  // Layer 6 · PARTICLES / MICRO-SATELLITES
  readonly satellites: readonly MicroSatelliteSpec[]
}

const TAU = Math.PI * 2

export const TECHNOGENIC_BODY_SPECS: Record<CelestialBodyId, TechnogenicBodySpec> = {
  /**
   * 0 · AUTONOMY
   * Cool platinum-white metallic core, open segmented rings, incomplete outer tracks,
   * subtle translucent holographic shell.
   */
  AU: {
    id: 'AU',
    shaderIndex: 0,
    codeLabel: 'AU-01 · SOVEREIGN CORE',
    materialLabelEn: 'PLATINUM HOLOGRAPHIC SHELL',
    materialLabelZh: '冷白金属核心 · 开放式全息环结构',
    specSummary: '冷白色金属核心 / 开放式分段环 / 不完整外轨 / 轻全息透壳',
    coreRgb: [0.92, 0.91, 0.98],
    shellRgb: [0.60, 0.58, 0.82],
    gridRgb: [0.76, 0.74, 0.93],
    accentRgb: [0.95, 0.93, 1.0],
    coreHex: '#EBE8FA',
    shellHex: '#9A94D2',
    ringHex: '#B6B1E6',
    signalHex: '#DDD9F7',
    coreRadius: 0.44,
    coreIntensity: 1.18,
    corePulseAmp: 0.10,
    corePulseFreq: 0.9,
    nestedShells: 1,
    shellOpacity: 0.56,
    fresnelPower: 2.35,
    axialTiltRad: -0.34,
    shellRotSpeed: 0.85,
    topoStyle: 0,
    latCount: 6,
    lonCount: 10,
    gridOpacity: 0.44,
    scanSpeed: 0.82,
    scanWidth: 0.08,
    rings: [
      // Open split primary gimbal ring (two crisp 130° arcs with open sovereignty gaps)
      {
        radiusRatio: 1.62,
        eccentricity: 0.46,
        tiltRad: -0.38,
        angularSpeed: 0.36,
        arcs: [
          [0.18, 2.38],
          [3.32, 5.52],
        ],
        tickCount: 36,
        majorTickEvery: 6,
        doubleTrack: true,
        widthMul: 1.05,
        alpha: 0.62,
        minLod: 0.15,
      },
      // Incomplete drifting outer calibration arc
      {
        radiusRatio: 2.18,
        eccentricity: 0.58,
        tiltRad: -0.38,
        angularSpeed: -0.22,
        arcs: [
          [0.45, 1.92],
          [3.65, 4.78],
        ],
        tickCount: 24,
        majorTickEvery: 4,
        doubleTrack: false,
        widthMul: 0.8,
        alpha: 0.42,
        minLod: 0.35,
      },
      // Fine tilted meridian open caliper
      {
        radiusRatio: 1.34,
        eccentricity: 0.78,
        tiltRad: 0.74,
        angularSpeed: 0.19,
        arcs: [
          [-0.95, 0.95],
          [2.19, 4.09],
        ],
        tickCount: 0,
        majorTickEvery: 4,
        doubleTrack: false,
        widthMul: 0.65,
        alpha: 0.32,
        minLod: 0.45,
      },
    ],
    signalNodeCount: 4,
    rippleCount: 1,
    rippleMaxRatio: 2.45,
    crosshairStyle: 'open-caliper',
    hasEnergyJets: false,
    satellites: [
      { radiusRatio: 1.88, eccentricity: 0.5, tiltRad: -0.38, phase: 0.7, speed: 0.52, size: 2.1, trailArc: 0.55 },
      { radiusRatio: 2.32, eccentricity: 0.62, tiltRad: 0.42, phase: 3.9, speed: -0.34, size: 1.5, trailArc: 0.42 },
    ],
  },

  /**
   * 1 · CONNECTION
   * Warm champagne-amber core, dual harmonic orbital rings, two coupled particle node groups,
   * soft internal golden-amber energy wave flow.
   */
  CO: {
    id: 'CO',
    shaderIndex: 1,
    codeLabel: 'CO-02 · HARMONIC RESONATOR',
    materialLabelEn: 'AMBER COUPLED RESONANCE',
    materialLabelZh: '暖琥珀能量核 · 双层耦合轨道环',
    specSummary: '暖琥珀色能量核 / 双层同频轨道环 / 两组耦合粒子节点 / 柔性能量流',
    coreRgb: [0.98, 0.92, 0.93],
    shellRgb: [0.85, 0.62, 0.66],
    gridRgb: [0.93, 0.77, 0.80],
    accentRgb: [0.99, 0.94, 0.95],
    coreHex: '#FAEAEE',
    shellHex: '#D89FA9',
    ringHex: '#E5B8C0',
    signalHex: '#F3D6DC',
    coreRadius: 0.48,
    coreIntensity: 1.15,
    corePulseAmp: 0.14,
    corePulseFreq: 0.78,
    nestedShells: 2,
    shellOpacity: 0.62,
    fresnelPower: 2.15,
    axialTiltRad: 0.28,
    shellRotSpeed: 0.72,
    topoStyle: 1,
    latCount: 7,
    lonCount: 12,
    gridOpacity: 0.42,
    scanSpeed: 0.68,
    scanWidth: 0.11,
    rings: [
      // Primary inner harmonic ring
      {
        radiusRatio: 1.58,
        eccentricity: 0.42,
        tiltRad: 0.30,
        angularSpeed: 0.32,
        arcs: [
          [0.08, 3.04],
          [3.22, 6.18],
        ],
        tickCount: 32,
        majorTickEvery: 8,
        doubleTrack: true,
        widthMul: 1.1,
        alpha: 0.64,
        minLod: 0.12,
      },
      // Secondary coupled outer harmonic ring (counter-rotating gently)
      {
        radiusRatio: 2.04,
        eccentricity: 0.46,
        tiltRad: 0.30,
        angularSpeed: -0.26,
        arcs: [
          [0.14, 2.98],
          [3.28, 6.12],
        ],
        tickCount: 40,
        majorTickEvery: 5,
        doubleTrack: false,
        widthMul: 0.92,
        alpha: 0.50,
        minLod: 0.28,
      },
    ],
    signalNodeCount: 6,
    rippleCount: 2,
    rippleMaxRatio: 2.35,
    crosshairStyle: 'harmonic-twin',
    hasEnergyJets: false,
    satellites: [
      // Two coupled antipodal harmonic node pairs connected by fine resonance arcs
      { radiusRatio: 1.80, eccentricity: 0.44, tiltRad: 0.30, phase: 0.4, speed: 0.42, size: 2.2, trailArc: 0.50, coupledTwin: true },
      { radiusRatio: 1.80, eccentricity: 0.44, tiltRad: 0.30, phase: 0.4 + Math.PI, speed: 0.42, size: 2.2, trailArc: 0.50, coupledTwin: true },
      { radiusRatio: 2.18, eccentricity: 0.48, tiltRad: 0.30, phase: 1.9, speed: -0.30, size: 1.6, trailArc: 0.38 },
      { radiusRatio: 2.18, eccentricity: 0.48, tiltRad: 0.30, phase: 1.9 + Math.PI, speed: -0.30, size: 1.6, trailArc: 0.38 },
    ],
  },

  /**
   * 2 · CREATION
   * Deep oxide terracotta-orange core, irregular tectonic surface grid, dynamic procedural
   * topography contours, and localized directed energy plasma jets.
   */
  CR: {
    id: 'CR',
    shaderIndex: 2,
    codeLabel: 'CR-03 · TECTONIC FORGE',
    materialLabelEn: 'TERRACOTTA KINETIC MATRIX',
    materialLabelZh: '红橙色能量核 · 异形动态网格与喷流',
    specSummary: '红橙色高能核 / 不规则表面构造 / 动态等高线纹理 / 局部能量喷流',
    coreRgb: [0.98, 0.95, 0.87],
    shellRgb: [0.87, 0.70, 0.44],
    gridRgb: [0.94, 0.82, 0.60],
    accentRgb: [1.0, 0.96, 0.88],
    coreHex: '#FBF2DD',
    shellHex: '#DDB36F',
    ringHex: '#E8C68D',
    signalHex: '#F5E2BF',
    coreRadius: 0.52,
    coreIntensity: 1.32,
    corePulseAmp: 0.16,
    corePulseFreq: 1.05,
    nestedShells: 1,
    shellOpacity: 0.68,
    fresnelPower: 2.0,
    axialTiltRad: -0.58,
    shellRotSpeed: 1.05,
    topoStyle: 2,
    latCount: 6,
    lonCount: 9,
    gridOpacity: 0.52,
    scanSpeed: 0.95,
    scanWidth: 0.12,
    rings: [
      // Asymmetric fractured containment segments
      {
        radiusRatio: 1.54,
        eccentricity: 0.52,
        tiltRad: -0.62,
        angularSpeed: 0.44,
        arcs: [
          [0.10, 1.55],
          [2.05, 3.82],
          [4.35, 5.75],
        ],
        tickCount: 28,
        majorTickEvery: 7,
        doubleTrack: false,
        widthMul: 1.0,
        alpha: 0.58,
        minLod: 0.15,
      },
      // Skewed secondary kinetic ring
      {
        radiusRatio: 1.96,
        eccentricity: 0.66,
        tiltRad: 0.46,
        angularSpeed: -0.34,
        arcs: [
          [0.65, 2.55],
          [3.90, 5.45],
        ],
        tickCount: 18,
        majorTickEvery: 3,
        doubleTrack: false,
        widthMul: 0.78,
        alpha: 0.40,
        minLod: 0.35,
      },
    ],
    signalNodeCount: 5,
    rippleCount: 2,
    rippleMaxRatio: 2.55,
    crosshairStyle: 'radial-jet',
    hasEnergyJets: true,
    satellites: [
      { radiusRatio: 1.72, eccentricity: 0.58, tiltRad: -0.62, phase: 0.2, speed: 0.62, size: 2.0, trailArc: 0.65 },
      { radiusRatio: 2.08, eccentricity: 0.66, tiltRad: 0.46, phase: 2.5, speed: -0.48, size: 1.6, trailArc: 0.58 },
      { radiusRatio: 2.28, eccentricity: 0.45, tiltRad: -0.22, phase: 4.8, speed: 0.38, size: 1.4, trailArc: 0.45 },
    ],
  },

  /**
   * 3 · ACHIEVEMENT
   * Brushed champagne-gold metallic structure, precision concentric astrolabe rings,
   * crisp graduated scales & segments, disciplined intense core brilliance.
   */
  AC: {
    id: 'AC',
    shaderIndex: 3,
    codeLabel: 'AC-04 · PRECISION ASTROLABE',
    materialLabelEn: 'MACHINED GOLD ASTROLABE',
    materialLabelZh: '金色金属结构 · 精密刻度同心环',
    specSummary: '金色精密金属壳 / 多层同心刻度环 / 清晰分段标尺 / 强烈克制核心',
    coreRgb: [0.98, 0.94, 0.91],
    shellRgb: [0.84, 0.60, 0.49],
    gridRgb: [0.92, 0.76, 0.68],
    accentRgb: [0.99, 0.95, 0.92],
    coreHex: '#FAF0E9',
    shellHex: '#D6987D',
    ringHex: '#E4B5A0',
    signalHex: '#F3D8CC',
    coreRadius: 0.45,
    coreIntensity: 1.28,
    corePulseAmp: 0.08,
    corePulseFreq: 0.82,
    nestedShells: 2,
    shellOpacity: 0.66,
    fresnelPower: 2.45,
    axialTiltRad: 0.16,
    shellRotSpeed: 0.62,
    topoStyle: 3,
    latCount: 8,
    lonCount: 16,
    gridOpacity: 0.50,
    scanSpeed: 0.74,
    scanWidth: 0.07,
    rings: [
      // Inner vernier azimuth ring
      {
        radiusRatio: 1.44,
        eccentricity: 0.86,
        tiltRad: 0.14,
        angularSpeed: 0.24,
        arcs: [[0, TAU]],
        tickCount: 48,
        majorTickEvery: 4,
        doubleTrack: true,
        widthMul: 1.0,
        alpha: 0.64,
        minLod: 0.10,
      },
      // Mid precision segmented brass ring
      {
        radiusRatio: 1.84,
        eccentricity: 0.76,
        tiltRad: 0.14,
        angularSpeed: -0.18,
        arcs: [
          [0.06, 1.50],
          [1.64, 3.08],
          [3.22, 4.66],
          [4.80, 6.22],
        ],
        tickCount: 36,
        majorTickEvery: 3,
        doubleTrack: false,
        widthMul: 0.95,
        alpha: 0.56,
        minLod: 0.24,
      },
      // Outer fine hairline graduation track
      {
        radiusRatio: 2.20,
        eccentricity: 0.70,
        tiltRad: 0.14,
        angularSpeed: 0.12,
        arcs: [
          [0.22, 2.92],
          [3.36, 6.06],
        ],
        tickCount: 60,
        majorTickEvery: 5,
        doubleTrack: false,
        widthMul: 0.70,
        alpha: 0.38,
        minLod: 0.42,
      },
    ],
    signalNodeCount: 8,
    rippleCount: 1,
    rippleMaxRatio: 2.4,
    crosshairStyle: 'compass-vernier',
    hasEnergyJets: false,
    satellites: [
      { radiusRatio: 1.64, eccentricity: 0.80, tiltRad: 0.14, phase: 0.0, speed: 0.38, size: 1.9, trailArc: 0.36 },
      { radiusRatio: 2.02, eccentricity: 0.72, tiltRad: 0.14, phase: 2.1, speed: -0.28, size: 1.7, trailArc: 0.32 },
    ],
  },

  /**
   * 4 · SECURITY
   * Mineral celadon-grey armored shell, closed protective ring architecture,
   * stable dense surface grid, solid grounded core.
   */
  SE: {
    id: 'SE',
    shaderIndex: 4,
    codeLabel: 'SE-05 · ANCHOR CITADEL',
    materialLabelEn: 'CELADON ARMORED SHELL',
    materialLabelZh: '灰青色稳定壳 · 封闭结构与密实核',
    specSummary: '灰青色厚实外壳 / 完整封闭环结构 / 稳定精密网格 / 厚重沉稳核心',
    coreRgb: [0.93, 0.97, 0.96],
    shellRgb: [0.59, 0.78, 0.76],
    gridRgb: [0.76, 0.90, 0.88],
    accentRgb: [0.95, 0.98, 0.97],
    coreHex: '#EEF7F6',
    shellHex: '#98C8C3',
    ringHex: '#B6DBD7',
    signalHex: '#D8EEEC',
    coreRadius: 0.48,
    coreIntensity: 0.70,
    corePulseAmp: 0.05,
    corePulseFreq: 0.55,
    nestedShells: 2,
    shellOpacity: 0.78,
    fresnelPower: 2.65,
    axialTiltRad: -0.10,
    shellRotSpeed: 0.42,
    topoStyle: 4,
    latCount: 9,
    lonCount: 14,
    gridOpacity: 0.54,
    scanSpeed: 0.48,
    scanWidth: 0.075,
    rings: [
      // Complete unbroken armored primary containment ring
      {
        radiusRatio: 1.54,
        eccentricity: 0.82,
        tiltRad: -0.12,
        angularSpeed: 0.16,
        arcs: [[0, TAU]],
        tickCount: 32,
        majorTickEvery: 4,
        doubleTrack: true,
        widthMul: 1.25,
        alpha: 0.62,
        minLod: 0.10,
      },
      // Complete unbroken outer stabilizer ring
      {
        radiusRatio: 1.94,
        eccentricity: 0.84,
        tiltRad: -0.12,
        angularSpeed: -0.12,
        arcs: [[0, TAU]],
        tickCount: 24,
        majorTickEvery: 6,
        doubleTrack: false,
        widthMul: 0.95,
        alpha: 0.46,
        minLod: 0.28,
      },
    ],
    signalNodeCount: 4,
    rippleCount: 1,
    rippleMaxRatio: 2.2,
    crosshairStyle: 'shield-lock',
    hasEnergyJets: false,
    satellites: [
      { radiusRatio: 1.74, eccentricity: 0.83, tiltRad: -0.12, phase: 0.8, speed: 0.24, size: 2.0, trailArc: 0.25 },
      { radiusRatio: 1.74, eccentricity: 0.83, tiltRad: -0.12, phase: 0.8 + Math.PI, speed: 0.24, size: 2.0, trailArc: 0.25 },
    ],
  },

  /**
   * 5 · EXPLORATION
   * Glacial ice-blue translucent crystal shell (directly inspired by holographic cartographic globe),
   * multi-plane tilted open rings, stippled digital topography, abundant micro-satellites.
   */
  EX: {
    id: 'EX',
    shaderIndex: 5,
    codeLabel: 'EX-06 · CARTOGRAPHIC HORIZON',
    materialLabelEn: 'GLACIAL HOLOGRAPHIC GLOBE',
    materialLabelZh: '冰蓝透明球壳 · 多倾角开放环与伴星群',
    specSummary: '冰蓝色透明球壳 / 多层异倾角开放环 / 全息数字地形网格 / 丰富微型伴星',
    coreRgb: [0.89, 0.93, 0.98],
    shellRgb: [0.49, 0.63, 0.82],
    gridRgb: [0.68, 0.80, 0.94],
    accentRgb: [0.93, 0.96, 1.0],
    coreHex: '#E4EEFA',
    shellHex: '#7DA2D2',
    ringHex: '#92B3DD',
    signalHex: '#CEE0F5',
    coreRadius: 0.36,
    coreIntensity: 1.08,
    corePulseAmp: 0.09,
    corePulseFreq: 0.88,
    nestedShells: 2,
    shellOpacity: 0.48,
    fresnelPower: 2.05,
    axialTiltRad: -0.40,
    shellRotSpeed: 0.92,
    topoStyle: 5,
    latCount: 10,
    lonCount: 16,
    gridOpacity: 0.62,
    scanSpeed: 0.86,
    scanWidth: 0.09,
    rings: [
      // Equatorial wide cartographic telemetry ring
      {
        radiusRatio: 1.66,
        eccentricity: 0.38,
        tiltRad: -0.22,
        angularSpeed: 0.34,
        arcs: [
          [0.10, 2.75],
          [3.18, 5.95],
        ],
        tickCount: 48,
        majorTickEvery: 6,
        doubleTrack: true,
        widthMul: 1.0,
        alpha: 0.64,
        minLod: 0.12,
      },
      // High-inclination polar survey ring
      {
        radiusRatio: 1.98,
        eccentricity: 0.48,
        tiltRad: 0.68,
        angularSpeed: -0.28,
        arcs: [
          [0.25, 2.25],
          [3.40, 5.35],
        ],
        tickCount: 36,
        majorTickEvery: 6,
        doubleTrack: false,
        widthMul: 0.85,
        alpha: 0.48,
        minLod: 0.26,
      },
      // Third opposing open reconnaissance ring
      {
        radiusRatio: 2.26,
        eccentricity: 0.42,
        tiltRad: -0.82,
        angularSpeed: 0.20,
        arcs: [
          [0.80, 2.60],
          [4.05, 5.65],
        ],
        tickCount: 24,
        majorTickEvery: 4,
        doubleTrack: false,
        widthMul: 0.70,
        alpha: 0.36,
        minLod: 0.44,
      },
    ],
    signalNodeCount: 6,
    rippleCount: 2,
    rippleMaxRatio: 2.55,
    crosshairStyle: 'polar-axis',
    hasEnergyJets: false,
    satellites: [
      { radiusRatio: 1.54, eccentricity: 0.38, tiltRad: -0.22, phase: 0.3, speed: 0.64, size: 2.0, trailArc: 0.52 },
      { radiusRatio: 1.88, eccentricity: 0.48, tiltRad: 0.68, phase: 1.7, speed: -0.50, size: 1.8, trailArc: 0.48 },
      { radiusRatio: 2.15, eccentricity: 0.42, tiltRad: -0.82, phase: 3.2, speed: 0.44, size: 1.6, trailArc: 0.44 },
      { radiusRatio: 2.38, eccentricity: 0.56, tiltRad: 0.18, phase: 4.9, speed: -0.36, size: 1.5, trailArc: 0.40 },
      { radiusRatio: 1.76, eccentricity: 0.70, tiltRad: -0.50, phase: 5.5, speed: 0.56, size: 1.4, trailArc: 0.36 },
    ],
  },

  /**
   * 6 · MEANING
   * Pale rose-silver / antique pearl core, multi-layer nested translucent shells,
   * intricate internal concentric iris rings, serene radial energy pulse.
   */
  ME: {
    id: 'ME',
    shaderIndex: 6,
    codeLabel: 'ME-07 · NESTED RESONANCE IRIS',
    materialLabelEn: 'ROSE-SILVER NESTED SHELL',
    materialLabelZh: '淡玫瑰银白核 · 多层嵌套精密内环',
    specSummary: '淡玫瑰银白核心 / 多层嵌套球壳 / 精密内部同心纹理 / 柔和能量脉动',
    coreRgb: [0.97, 0.97, 0.95],
    shellRgb: [0.78, 0.82, 0.86],
    gridRgb: [0.87, 0.90, 0.93],
    accentRgb: [0.99, 0.98, 0.96],
    coreHex: '#F8F7F2',
    shellHex: '#C8D2DC',
    ringHex: '#DCE4EA',
    signalHex: '#EFF3F6',
    coreRadius: 0.38,
    coreIntensity: 1.12,
    corePulseAmp: 0.13,
    corePulseFreq: 0.62,
    nestedShells: 3,
    shellOpacity: 0.54,
    fresnelPower: 2.25,
    axialTiltRad: 0.42,
    shellRotSpeed: 0.54,
    topoStyle: 6,
    latCount: 8,
    lonCount: 12,
    gridOpacity: 0.48,
    scanSpeed: 0.56,
    scanWidth: 0.10,
    rings: [
      // Inner nested iris ring
      {
        radiusRatio: 1.38,
        eccentricity: 0.92,
        tiltRad: 0.48,
        angularSpeed: 0.22,
        arcs: [[0, TAU]],
        tickCount: 36,
        majorTickEvery: 6,
        doubleTrack: true,
        widthMul: 0.92,
        alpha: 0.62,
        minLod: 0.10,
      },
      // Mid oblique harmonic ring
      {
        radiusRatio: 1.78,
        eccentricity: 0.62,
        tiltRad: -0.44,
        angularSpeed: -0.19,
        arcs: [
          [0.12, 2.00],
          [2.22, 4.10],
          [4.32, 6.18],
        ],
        tickCount: 36,
        majorTickEvery: 4,
        doubleTrack: false,
        widthMul: 0.88,
        alpha: 0.52,
        minLod: 0.24,
      },
      // Outer serene refractive ring
      {
        radiusRatio: 2.16,
        eccentricity: 0.88,
        tiltRad: 0.22,
        angularSpeed: 0.11,
        arcs: [
          [0.35, 2.85],
          [3.50, 6.00],
        ],
        tickCount: 48,
        majorTickEvery: 8,
        doubleTrack: false,
        widthMul: 0.72,
        alpha: 0.40,
        minLod: 0.40,
      },
    ],
    signalNodeCount: 6,
    rippleCount: 2,
    rippleMaxRatio: 2.5,
    crosshairStyle: 'concentric-iris',
    hasEnergyJets: false,
    satellites: [
      { radiusRatio: 1.60, eccentricity: 0.78, tiltRad: 0.48, phase: 1.1, speed: 0.30, size: 1.8, trailArc: 0.46 },
      { radiusRatio: 1.98, eccentricity: 0.64, tiltRad: -0.44, phase: 3.4, speed: -0.24, size: 1.6, trailArc: 0.42 },
      { radiusRatio: 2.26, eccentricity: 0.88, tiltRad: 0.22, phase: 5.2, speed: 0.18, size: 1.5, trailArc: 0.36 },
    ],
  },
}

export const TECHNOGENIC_BODY_LIST: readonly TechnogenicBodySpec[] = [
  TECHNOGENIC_BODY_SPECS.AU,
  TECHNOGENIC_BODY_SPECS.CO,
  TECHNOGENIC_BODY_SPECS.CR,
  TECHNOGENIC_BODY_SPECS.AC,
  TECHNOGENIC_BODY_SPECS.SE,
  TECHNOGENIC_BODY_SPECS.EX,
  TECHNOGENIC_BODY_SPECS.ME,
]
