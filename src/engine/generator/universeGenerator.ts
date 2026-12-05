import { CELESTIAL_BODY_CONFIGS, computeBodyRadius, PHYSICS_LIMITS } from '../../data/celestialBodies'
import { COSMIC_SIGNATURE_MAP, DEFAULT_DIMENSION_SCORES } from '../../data/cosmicSignatures'
import type {
  CelestialBody,
  CelestialBodyConfig,
  CosmicSignatureId,
  DimensionScores,
  GeneratedUniverse,
  GravityProfileInput,
  InitialBodySnapshot,
  SignatureConfig,
  SimulationParams,
} from '../../types/universe'
import { createSeededRandom, type SeededRandom } from './seedRandom'

export interface TopologyContext {
  rng: SeededRandom
  orderedConfigs: CelestialBodyConfig[]
  scores: DimensionScores
  signature: SignatureConfig
}

export interface TopologyBlueprintItem {
  config: CelestialBodyConfig
  mass: number
  luminosity: number
  x: number
  y: number
  vx: number
  vy: number
  phase: number
}

export type TopologyRule = (ctx: TopologyContext) => TopologyBlueprintItem[]

const clampMass = (m: number, sig: SignatureConfig): number =>
  Math.max(
    Math.max(PHYSICS_LIMITS.MIN_MASS, sig.massDistribution.minMass),
    Math.min(Math.min(PHYSICS_LIMITS.MAX_MASS, sig.massDistribution.maxMass), m),
  )

const scoreNorm = (scores: DimensionScores, cfg: CelestialBodyConfig): number =>
  Math.max(0, Math.min(100, scores[cfg.id] ?? 50)) / 100

const scoreLum = (scores: DimensionScores, cfg: CelestialBodyConfig, boost = 1.0): number =>
  Math.max(0.55, Math.min(1.0, (0.62 + scoreNorm(scores, cfg) * 0.36) * cfg.baseLuminosity * boost))

// ============================================================================
// 8 Authoritative Cosmic Signature Initialization & Topology Rules
// ============================================================================

/**
 * 01 · ONE TRUE CENTER
 * Single sovereign anchor locked at the core with 6 tiered, non-competing satellites.
 */
function buildOneTrueCenter(ctx: TopologyContext): TopologyBlueprintItem[] {
  const { rng, orderedConfigs, scores, signature } = ctx
  const G = signature.motionProfile.gravity
  const eps = signature.motionProfile.softening
  const orb = signature.orbitalParameters
  const dir = rng.chance(0.5) ? 1 : -1
  const baseAngle = rng.range(0, Math.PI * 2)

  const items: TopologyBlueprintItem[] = []
  const primary = orderedConfigs[0]!
  const m0 = clampMass(350 + scoreNorm(scores, primary) * 55, signature)

  items.push({
    config: primary,
    mass: m0,
    luminosity: scoreLum(scores, primary, 1.15),
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    phase: rng.range(0, Math.PI * 2),
  })

  const sats = orderedConfigs.slice(1)
  let enclosed = m0

  for (let i = 0; i < sats.length; i++) {
    const cfg = sats[i]!
    const s = scoreNorm(scores, cfg)
    const frac = sats.length > 1 ? i / (sats.length - 1) : 0.5
    const mass = clampMass(20 + s * 42 + (1 - frac) * 14, signature)
    const radius = orb.minRadius + (orb.maxRadius - orb.minRadius) * Math.pow(frac, 0.94) + rng.range(-10, 10)
    const angle = baseAngle + i * ((Math.PI * 2) / sats.length) + rng.range(-0.22, 0.22)
    const cx = Math.cos(angle)
    const sy = Math.sin(angle)

    const vCirc = Math.sqrt((G * enclosed) / Math.hypot(radius, eps))
    const vTan = vCirc * rng.range(orb.eccentricityRange[0], orb.eccentricityRange[1])
    const vRad = vCirc * rng.range(-orb.radialKick, orb.radialKick)

    items.push({
      config: cfg,
      mass,
      luminosity: scoreLum(scores, cfg, 0.98),
      x: cx * radius,
      y: sy * radius,
      vx: -sy * dir * vTan + cx * vRad,
      vy: cx * dir * vTan + sy * vRad,
      phase: rng.range(0, Math.PI * 2),
    })

    enclosed += mass * 0.55
  }

  recenterBarycenter(items, true)
  return items
}

/**
 * 02 · DOUBLE GRAVITY
 * Twin primary bodies weighted directly by their 7D scores orbiting their exact shared
 * barycenter (supporting natural asymmetry when scores differ), with 5 circumbinary bodies.
 */
function buildDoubleGravity(ctx: TopologyContext): TopologyBlueprintItem[] {
  const { rng, orderedConfigs, scores, signature } = ctx
  const G = signature.motionProfile.gravity
  const eps = signature.motionProfile.softening
  const orb = signature.orbitalParameters
  const dir = rng.chance(0.5) ? 1 : -1
  // Keep binary pair oriented horizontally / gently diagonal for unmistakable dual-focus composition
  const axis = rng.range(-0.28, 0.28)

  const c0 = orderedConfigs[0]!
  const c1 = orderedConfigs[1]!
  const s0 = scoreNorm(scores, c0)
  const s1 = scoreNorm(scores, c1)
  // Mass ratio reflects 7D score contrast -> allows authentic asymmetric binary pairs
  const m0 = clampMass(165 + s0 * 120, signature)
  const m1 = clampMass(145 + s1 * 120, signature)
  const mSum = m0 + m1

  const sep = rng.range(148, 178)
  const ca = Math.cos(axis)
  const sa = Math.sin(axis)
  const r0 = (sep * m1) / mSum
  const r1 = (sep * m0) / mSum

  const vRel = Math.sqrt((G * mSum) / Math.hypot(sep, eps)) * rng.range(0.9, 0.98)
  const tx = -sa * dir
  const ty = ca * dir

  const items: TopologyBlueprintItem[] = [
    {
      config: c0,
      mass: m0,
      luminosity: scoreLum(scores, c0, 1.12),
      x: -ca * r0,
      y: -sa * r0,
      vx: -tx * ((vRel * m1) / mSum),
      vy: -ty * ((vRel * m1) / mSum),
      phase: rng.range(0, Math.PI * 2),
    },
    {
      config: c1,
      mass: m1,
      luminosity: scoreLum(scores, c1, 1.1),
      x: ca * r1,
      y: sa * r1,
      vx: tx * ((vRel * m0) / mSum),
      vy: ty * ((vRel * m0) / mSum),
      phase: rng.range(0, Math.PI * 2),
    },
  ]

  const outers = orderedConfigs.slice(2)
  let enclosed = mSum
  for (let i = 0; i < outers.length; i++) {
    const cfg = outers[i]!
    const s = scoreNorm(scores, cfg)
    const frac = outers.length > 1 ? i / (outers.length - 1) : 0.5
    const mass = clampMass(24 + s * 44, signature)
    const radius = orb.minRadius + (orb.maxRadius - orb.minRadius) * frac + rng.range(-12, 12)
    const angle = axis + Math.PI * 0.48 + i * 2.39996 + rng.range(-0.2, 0.2)
    const cx = Math.cos(angle)
    const sy = Math.sin(angle)

    const vCirc = Math.sqrt((G * enclosed) / Math.hypot(radius, eps))
    const vTan = vCirc * rng.range(orb.eccentricityRange[0], orb.eccentricityRange[1])
    const vRad = vCirc * rng.range(-orb.radialKick, orb.radialKick)

    items.push({
      config: cfg,
      mass,
      luminosity: scoreLum(scores, cfg, 0.96),
      x: cx * radius,
      y: sy * radius,
      vx: -sy * dir * vTan + cx * vRad,
      vy: cx * dir * vTan + sy * vRad,
      phase: rng.range(0, Math.PI * 2),
    })
    enclosed += mass * 0.5
  }

  recenterBarycenter(items, true)
  return items
}

/**
 * 03 · MANY-BODY THEORY
 * Three regional primary anchors with no single overwhelming tyrant, plus local
 * sub-companions forming nested multi-scale gravitational systems.
 */
function buildManyBodyTheory(ctx: TopologyContext): TopologyBlueprintItem[] {
  const { rng, orderedConfigs, scores, signature } = ctx
  const G = signature.motionProfile.gravity
  const eps = signature.motionProfile.softening
  const orb = signature.orbitalParameters
  const dir = rng.chance(0.5) ? 1 : -1
  const baseAngle = rng.range(0, Math.PI * 2)

  // 3 regional primary anchors distributed around an open equilateral-perturbed ring
  const hubMasses = [0, 1, 2].map((idx) =>
    clampMass(132 + scoreNorm(scores, orderedConfigs[idx]!) * 52 - idx * 8, signature),
  )
  const hubTotal = hubMasses[0]! + hubMasses[1]! + hubMasses[2]!
  const hubRingR = rng.range(212, 248)

  const items: TopologyBlueprintItem[] = []
  for (let i = 0; i < 3; i++) {
    const cfg = orderedConfigs[i]!
    const th = baseAngle + (i * Math.PI * 2) / 3 + rng.range(-0.16, 0.16)
    const r = hubRingR * rng.range(0.92, 1.08)
    const cx = Math.cos(th)
    const sy = Math.sin(th)
    const vCirc = Math.sqrt((G * (hubTotal - hubMasses[i]! * 0.45)) / Math.hypot(r * 1.62, eps)) * 0.82

    items.push({
      config: cfg,
      mass: hubMasses[i]!,
      luminosity: scoreLum(scores, cfg, 1.06),
      x: cx * r,
      y: sy * r,
      vx: -sy * dir * vCirc,
      vy: cx * dir * vCirc,
      phase: rng.range(0, Math.PI * 2),
    })
  }

  // Remaining 4 bodies: 3 form local sub-orbits around the 3 regional anchors + 1 outer connector
  const rest = orderedConfigs.slice(3)
  for (let i = 0; i < rest.length; i++) {
    const cfg = rest[i]!
    const s = scoreNorm(scores, cfg)
    const mass = clampMass(42 + s * 44, signature)

    if (i < 3) {
      const parent = items[i]!
      const localR = rng.range(64, 82)
      const localAng = baseAngle + i * 2.1 + rng.range(-0.35, 0.35)
      const cx = Math.cos(localAng)
      const sy = Math.sin(localAng)
      const vLocal = Math.sqrt((G * parent.mass) / Math.hypot(localR, eps)) * 0.78

      items.push({
        config: cfg,
        mass,
        luminosity: scoreLum(scores, cfg, 0.98),
        x: parent.x + cx * localR,
        y: parent.y + sy * localR,
        vx: parent.vx - sy * dir * vLocal,
        vy: parent.vy + cx * dir * vLocal,
        phase: rng.range(0, Math.PI * 2),
      })
    } else {
      const outerR = orb.maxRadius * 0.92
      const ang = baseAngle + Math.PI * 0.35
      const cx = Math.cos(ang)
      const sy = Math.sin(ang)
      const vOuter = Math.sqrt((G * (hubTotal + 140)) / Math.hypot(outerR, eps)) * 0.82
      items.push({
        config: cfg,
        mass,
        luminosity: scoreLum(scores, cfg, 0.96),
        x: cx * outerR,
        y: sy * outerR,
        vx: -sy * dir * vOuter,
        vy: cx * dir * vOuter,
        phase: rng.range(0, Math.PI * 2),
      })
    }
  }

  recenterBarycenter(items, true)
  return items
}

/**
 * 04 · DEEP WELL
 * Extreme central gravitational source pulling 5 tight, high-velocity orbiters
 * into a compact inner basin with dramatic optical lensing distortion.
 */
function buildDeepWell(ctx: TopologyContext): TopologyBlueprintItem[] {
  const { rng, orderedConfigs, scores, signature } = ctx
  const G = signature.motionProfile.gravity
  const eps = signature.motionProfile.softening
  const orb = signature.orbitalParameters
  const dir = rng.chance(0.5) ? 1 : -1
  const baseAngle = rng.range(0, Math.PI * 2)

  const core = orderedConfigs[0]!
  const m0 = clampMass(375 + scoreNorm(scores, core) * 45, signature)
  const items: TopologyBlueprintItem[] = [
    {
      config: core,
      mass: m0,
      luminosity: scoreLum(scores, core, 1.18),
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      phase: rng.range(0, Math.PI * 2),
    },
  ]

  const sats = orderedConfigs.slice(1)
  let enclosed = m0
  for (let i = 0; i < sats.length; i++) {
    const cfg = sats[i]!
    const s = scoreNorm(scores, cfg)
    const frac = sats.length > 1 ? i / (sats.length - 1) : 0.5
    const mass = clampMass(16 + s * 34, signature)
    const radius = orb.minRadius + (orb.maxRadius - orb.minRadius) * Math.pow(frac, 0.84) + rng.range(-7, 7)
    const angle = baseAngle + i * 2.39996 + rng.range(-0.22, 0.22)
    const cx = Math.cos(angle)
    const sy = Math.sin(angle)
    const bodyDir = i === sats.length - 1 && rng.chance(orb.retrogradeChance) ? -dir : dir

    const vCirc = Math.sqrt((G * enclosed) / Math.hypot(radius, eps))
    const vTan = vCirc * rng.range(orb.eccentricityRange[0], orb.eccentricityRange[1])
    const vRad = vCirc * rng.range(-orb.radialKick, orb.radialKick)

    items.push({
      config: cfg,
      mass,
      luminosity: scoreLum(scores, cfg, 1.04),
      x: cx * radius,
      y: sy * radius,
      vx: -sy * bodyDir * vTan + cx * vRad,
      vy: cx * bodyDir * vTan + sy * vRad,
      phase: rng.range(0, Math.PI * 2),
    })
    enclosed += mass * 0.5
  }

  recenterBarycenter(items, true)
  return items
}

/**
 * 05 · OFF-AXIS
 * Primary gravitational center deliberately displaced away from the geometric center;
 * asymmetric multi-eccentricity ellipses sweep dramatically along a tilted spatial axis.
 */
function buildOffAxis(ctx: TopologyContext): TopologyBlueprintItem[] {
  const { rng, orderedConfigs, scores, signature } = ctx
  const G = signature.motionProfile.gravity
  const eps = signature.motionProfile.softening
  const orb = signature.orbitalParameters
  const dir = rng.chance(0.5) ? 1 : -1
  const skewAxis = -0.34 + rng.range(-0.22, 0.22)
  const cosA = Math.cos(skewAxis)
  const sinA = Math.sin(skewAxis)

  const anchor = orderedConfigs[0]!
  const m0 = clampMass(260 + scoreNorm(scores, anchor) * 58, signature)
  const anchorOffset = rng.range(115, 148)

  const items: TopologyBlueprintItem[] = [
    {
      config: anchor,
      mass: m0,
      luminosity: scoreLum(scores, anchor, 1.12),
      x: -cosA * anchorOffset,
      y: -sinA * anchorOffset,
      vx: -sinA * 5 * dir,
      vy: cosA * 5 * dir,
      phase: rng.range(0, Math.PI * 2),
    },
  ]

  const sats = orderedConfigs.slice(1)
  let enclosed = m0

  for (let i = 0; i < sats.length; i++) {
    const cfg = sats[i]!
    const s = scoreNorm(scores, cfg)
    const frac = sats.length > 1 ? i / (sats.length - 1) : 0.5
    const mass = clampMass(22 + s * 62 * (i < 2 ? 1.25 : 0.72), signature)

    // Fan satellites asymmetrically toward the open +skewAxis quadrant with varied eccentricities
    const radius = orb.minRadius + (orb.maxRadius - orb.minRadius) * Math.pow(frac, 0.88)
    const fanSpread = (i - (sats.length - 1) * 0.5) * 0.4 + rng.range(-0.16, 0.16)
    const angle = skewAxis + fanSpread
    const cx = Math.cos(angle)
    const sy = Math.sin(angle)

    const wx = items[0]!.x + cx * radius
    const wy = items[0]!.y + sy * radius
    const bodyDir = i === sats.length - 1 && rng.chance(orb.retrogradeChance) ? -dir : dir

    const vCirc = Math.sqrt((G * enclosed) / Math.hypot(radius, eps))
    // Lower tangential speed at distant apoapsis produces distinct eccentric ellipse sweeps
    const eccScale = 0.64 + (i % 3) * 0.14 + rng.range(-0.04, 0.05)
    const vTan = vCirc * eccScale
    const vRad = vCirc * rng.range(-orb.radialKick, orb.radialKick)

    items.push({
      config: cfg,
      mass,
      luminosity: scoreLum(scores, cfg, 1.0),
      x: wx,
      y: wy,
      vx: -sy * bodyDir * vTan + cx * vRad,
      vy: cx * bodyDir * vTan + sy * vRad,
      phase: rng.range(0, Math.PI * 2),
    })

    enclosed += mass * 0.58
  }

  // Cancel net momentum so orbits don't drift away, while PRESERVING off-axis displacement!
  recenterBarycenter(items, false)
  return items
}

/**
 * 06 · SPIRAL FIELD
 * Central gravitational hub paired with bodies distributed across staggered spiral
 * tiers, complemented by multi-arm spiral cosmic dust & flow particles in PixiCosmicLayer.
 */
function buildSpiralField(ctx: TopologyContext): TopologyBlueprintItem[] {
  const { rng, orderedConfigs, scores, signature } = ctx
  const G = signature.motionProfile.gravity
  const eps = signature.motionProfile.softening
  const orb = signature.orbitalParameters
  const dir = 1 // Consistent prograde spiral sense matching the spiral particle arms
  const armPhase = rng.range(0, Math.PI * 2)

  const hub = orderedConfigs[0]!
  const m0 = clampMass(268 + scoreNorm(scores, hub) * 56, signature)

  const items: TopologyBlueprintItem[] = [
    {
      config: hub,
      mass: m0,
      luminosity: scoreLum(scores, hub, 1.14),
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      phase: rng.range(0, Math.PI * 2),
    },
  ]

  const armNodes = orderedConfigs.slice(1)
  let enclosed = m0

  for (let i = 0; i < armNodes.length; i++) {
    const cfg = armNodes[i]!
    const s = scoreNorm(scores, cfg)
    const arm = i % 2
    const step = Math.floor(i / 2)
    const maxStep = Math.max(1, Math.ceil(armNodes.length / 2) - 1)
    const frac = step / maxStep

    const radius = orb.minRadius * Math.pow(orb.maxRadius / orb.minRadius, frac * 0.92 + arm * 0.08)
    const angle = armPhase + arm * Math.PI + dir * (step * 0.92 + frac * 0.65)
    const cx = Math.cos(angle)
    const sy = Math.sin(angle)

    const mass = clampMass(32 + s * 58 * (1 - frac * 0.3), signature)
    const vCirc = Math.sqrt((G * enclosed) / Math.hypot(radius, eps))
    const vTan = vCirc * rng.range(orb.eccentricityRange[0], orb.eccentricityRange[1])
    const vRad = vCirc * orb.radialKick

    items.push({
      config: cfg,
      mass,
      luminosity: scoreLum(scores, cfg, 1.04),
      x: cx * radius,
      y: sy * radius,
      vx: -sy * dir * vTan + cx * vRad,
      vy: cx * dir * vTan + sy * vRad,
      phase: rng.range(0, Math.PI * 2),
    })

    enclosed += mass * 0.62
  }

  recenterBarycenter(items, true)
  return items
}

/**
 * 07 · DEEP DRIFT
 * No dominant central anchor; 6 full-presence bodies dispersed widely across open
 * space with gentle weakly-bound/open long trajectories and expansive negative space.
 */
function buildDeepDrift(ctx: TopologyContext): TopologyBlueprintItem[] {
  const { rng, orderedConfigs, scores, signature } = ctx
  const G = signature.motionProfile.gravity
  const eps = signature.motionProfile.softening
  const orb = signature.orbitalParameters
  const dir = rng.chance(0.5) ? 1 : -1
  const baseAngle = rng.range(0, Math.PI * 2)

  const n = orderedConfigs.length
  // Full substantial peer masses (never shrunk dots!) with no dominant central anchor
  const masses = orderedConfigs.map((cfg) =>
    clampMass(72 + scoreNorm(scores, cfg) * 56 + rng.range(-6, 6), signature),
  )
  const totalMass = masses.reduce((a, b) => a + b, 0)

  const items: TopologyBlueprintItem[] = []
  for (let i = 0; i < n; i++) {
    const cfg = orderedConfigs[i]!
    const mass = masses[i]!
    const frac = n > 1 ? i / (n - 1) : 0.5
    // Keep EVERY body well outside the origin (185..615) so center stays open negative space!
    const radius = orb.minRadius + (orb.maxRadius - orb.minRadius) * Math.pow(frac, 0.92) + rng.range(-18, 18)
    const angle = baseAngle + i * ((Math.PI * 2) / n) + rng.range(-0.34, 0.34)
    const cx = Math.cos(angle)
    const sy = Math.sin(angle)
    const bodyDir = rng.chance(orb.retrogradeChance) ? -dir : dir

    const vCirc = Math.sqrt((G * (totalMass * 0.72)) / Math.hypot(radius, eps))
    // Quasi-open / weakly bound gliding speed
    const vTan = vCirc * rng.range(orb.eccentricityRange[0], orb.eccentricityRange[1])
    const vRad = vCirc * rng.range(-orb.radialKick, orb.radialKick)

    items.push({
      config: cfg,
      mass,
      luminosity: scoreLum(scores, cfg, 1.0),
      x: cx * radius,
      y: sy * radius,
      vx: -sy * bodyDir * vTan + cx * vRad,
      vy: cx * bodyDir * vTan + sy * vRad,
      phase: rng.range(0, Math.PI * 2),
    })
  }

  recenterBarycenter(items, true)
  return items
}

/**
 * 08 · CHAOTIC ATTRACTOR
 * Three significantly mass-differentiated cores in a scalene triangle + 4 crossing
 * retrograde/prograde voyagers creating complex yet bounded multi-body calligraphy.
 */
function buildChaoticAttractor(ctx: TopologyContext): TopologyBlueprintItem[] {
  const { rng, orderedConfigs, scores, signature } = ctx
  const G = signature.motionProfile.gravity
  const eps = signature.motionProfile.softening
  const orb = signature.orbitalParameters
  const dir = rng.chance(0.5) ? 1 : -1
  const baseAngle = rng.range(0, Math.PI * 2)

  // Clear mass stratification across the 3 interacting attractor cores (~250 / ~170 / ~112)
  const coreAngles = [baseAngle, baseAngle + 1.88, baseAngle + 4.38]
  const coreRadii = [rng.range(86, 112), rng.range(128, 156), rng.range(158, 188)]
  const coreBases = [220, 145, 96]
  const coreMasses = [0, 1, 2].map((idx) =>
    clampMass(coreBases[idx]! + scoreNorm(scores, orderedConfigs[idx]!) * 52, signature),
  )
  const coreTotal = coreMasses[0]! + coreMasses[1]! + coreMasses[2]!

  const items: TopologyBlueprintItem[] = []
  for (let i = 0; i < 3; i++) {
    const cfg = orderedConfigs[i]!
    const th = coreAngles[i]!
    const r = coreRadii[i]!
    const cx = Math.cos(th)
    const sy = Math.sin(th)
    const vCirc = Math.sqrt((G * (coreTotal - coreMasses[i]! * 0.42)) / Math.hypot(r * 1.48, eps))
    const vTan = vCirc * rng.range(0.74, 0.94)
    const vRad = vCirc * rng.range(-0.24, 0.24)

    items.push({
      config: cfg,
      mass: coreMasses[i]!,
      luminosity: scoreLum(scores, cfg, 1.12),
      x: cx * r,
      y: sy * r,
      vx: -sy * dir * vTan + cx * vRad,
      vy: cx * dir * vTan + sy * vRad,
      phase: rng.range(0, Math.PI * 2),
    })
  }

  const voyagers = orderedConfigs.slice(3)
  let enclosed = coreTotal
  for (let i = 0; i < voyagers.length; i++) {
    const cfg = voyagers[i]!
    const s = scoreNorm(scores, cfg)
    const frac = voyagers.length > 1 ? i / (voyagers.length - 1) : 0.5
    const mass = clampMass(26 + s * 46, signature)
    const radius = orb.minRadius + 95 + (orb.maxRadius - (orb.minRadius + 95)) * frac + rng.range(-18, 18)
    const angle = baseAngle + 0.72 + i * 1.68 + rng.range(-0.34, 0.34)
    const cx = Math.cos(angle)
    const sy = Math.sin(angle)
    const bodyDir = i % 2 === 1 ? -dir : dir

    const vCirc = Math.sqrt((G * enclosed) / Math.hypot(radius, eps))
    const vTan = vCirc * rng.range(orb.eccentricityRange[0], orb.eccentricityRange[1] * 0.88)
    const vRad = vCirc * rng.range(-orb.radialKick, orb.radialKick)

    items.push({
      config: cfg,
      mass,
      luminosity: scoreLum(scores, cfg, 1.04),
      x: cx * radius,
      y: sy * radius,
      vx: -sy * bodyDir * vTan + cx * vRad,
      vy: cx * bodyDir * vTan + sy * vRad,
      phase: rng.range(0, Math.PI * 2),
    })
    enclosed += mass * 0.5
  }

  recenterBarycenter(items, true)
  return items
}

function recenterBarycenter(items: TopologyBlueprintItem[], recenterPosition: boolean): void {
  let totalMass = 0
  let cmX = 0
  let cmY = 0
  let pX = 0
  let pY = 0

  for (const item of items) {
    totalMass += item.mass
    cmX += item.x * item.mass
    cmY += item.y * item.mass
    pX += item.vx * item.mass
    pY += item.vy * item.mass
  }

  if (totalMass <= 0) return

  cmX /= totalMass
  cmY /= totalMass
  const vCmX = pX / totalMass
  const vCmY = pY / totalMass

  for (const item of items) {
    if (recenterPosition) {
      item.x -= cmX
      item.y -= cmY
    }
    item.vx -= vCmX
    item.vy -= vCmY
  }
}

const SIGNATURE_TOPOLOGY_REGISTRY: Record<CosmicSignatureId, TopologyRule> = {
  ONE_TRUE_CENTER: buildOneTrueCenter,
  DOUBLE_GRAVITY: buildDoubleGravity,
  MANY_BODY_THEORY: buildManyBodyTheory,
  DEEP_WELL: buildDeepWell,
  OFF_AXIS: buildOffAxis,
  SPIRAL_FIELD: buildSpiralField,
  DEEP_DRIFT: buildDeepDrift,
  CHAOTIC_ATTRACTOR: buildChaoticAttractor,
}

export function registerSignatureTopology(id: CosmicSignatureId, rule: TopologyRule): void {
  SIGNATURE_TOPOLOGY_REGISTRY[id] = rule
}

export function resolveDimensionScores(
  input?: Partial<Record<keyof DimensionScores, number>>,
): DimensionScores {
  return {
    AU: clampScore(input?.AU ?? DEFAULT_DIMENSION_SCORES.AU),
    CO: clampScore(input?.CO ?? DEFAULT_DIMENSION_SCORES.CO),
    CR: clampScore(input?.CR ?? DEFAULT_DIMENSION_SCORES.CR),
    AC: clampScore(input?.AC ?? DEFAULT_DIMENSION_SCORES.AC),
    SE: clampScore(input?.SE ?? DEFAULT_DIMENSION_SCORES.SE),
    EX: clampScore(input?.EX ?? DEFAULT_DIMENSION_SCORES.EX),
    ME: clampScore(input?.ME ?? DEFAULT_DIMENSION_SCORES.ME),
  }
}

function clampScore(v: number): number {
  return Math.max(0, Math.min(100, Number.isFinite(v) ? v : 50))
}

export function generateUniverse(
  params: SimulationParams,
  profile?: GravityProfileInput,
): GeneratedUniverse {
  const signatureId: CosmicSignatureId = profile?.signature ?? params.signature ?? 'ONE_TRUE_CENTER'
  const signatureConfig = COSMIC_SIGNATURE_MAP[signatureId]
  const scores = resolveDimensionScores({
    ...params.dimensionScores,
    ...profile?.dimensionScores,
  })

  const rng = createSeededRandom(`${params.seed}::${signatureId}`)

  // Stable descending sort with fixed DIMENSION_ORDER [AU, CO, CR, AC, SE, EX, ME] tie-breaker
  const rankedConfigs = [...CELESTIAL_BODY_CONFIGS].sort((a, b) => {
    const diff = scores[b.id] - scores[a.id]
    if (Math.abs(diff) > 1e-6) return diff
    return CELESTIAL_BODY_CONFIGS.indexOf(a) - CELESTIAL_BODY_CONFIGS.indexOf(b)
  })

  const clampedCount = Math.max(3, Math.min(CELESTIAL_BODY_CONFIGS.length, signatureConfig.bodyCount))
  const orderedConfigs = rankedConfigs.slice(0, clampedCount)

  const rule = SIGNATURE_TOPOLOGY_REGISTRY[signatureId]
  const blueprint = rule({
    rng,
    orderedConfigs,
    scores,
    signature: signatureConfig,
  })

  // PART 6: When idealDistribution is provided, ideal-vs-reality divergence subtly modulates
  // orbital spacing & asymmetric offset while preserving bounded momentum & stability.
  if (profile?.idealDistribution) {
    const ideal = profile.idealDistribution
    let dot = 0
    let normS = 0
    let normI = 0
    for (const cfg of CELESTIAL_BODY_CONFIGS) {
      const sv = scores[cfg.id] ?? 0
      const iv = ideal[cfg.id] ?? 0
      dot += sv * iv
      normS += sv * sv
      normI += iv * iv
    }
    const denom = Math.sqrt(normS) * Math.sqrt(normI)
    const alignment = denom > 1e-6 ? Math.max(0, Math.min(1, dot / denom)) : 1
    const divergence = 1 - alignment // [0..1]
    if (divergence > 0.15) {
      const spacingScale = 1 + (divergence - 0.15) * 0.14
      const skewAngle = rng.range(0, Math.PI * 2)
      const skewX = Math.cos(skewAngle) * divergence * 24
      const skewY = Math.sin(skewAngle) * divergence * 18
      for (let i = 0; i < blueprint.length; i++) {
        const item = blueprint[i]!
        item.x = item.x * spacingScale + (i === 0 ? -skewX * 0.45 : skewX * 0.35)
        item.y = item.y * spacingScale + (i === 0 ? -skewY * 0.45 : skewY * 0.35)
      }
    }
  }

  const rankedByMass = [...blueprint].sort((a, b) => b.mass - a.mass)
  const rankMap = new Map<string, number>()
  rankedByMass.forEach((item, idx) => rankMap.set(item.config.id, idx))

  const initialSnapshots: InitialBodySnapshot[] = []
  const bodies: CelestialBody[] = blueprint.map((item) => {
    const snapshot: InitialBodySnapshot = {
      id: item.config.id,
      mass: item.mass,
      luminosity: item.luminosity,
      position: { x: item.x, y: item.y },
      velocity: { x: item.vx, y: item.vy },
      phase: item.phase,
    }
    initialSnapshots.push(snapshot)

    return createBodyFromSnapshot(item.config, snapshot, rankMap.get(item.config.id) ?? 0)
  })

  return {
    seed: params.seed,
    signature: signatureId,
    signatureConfig,
    dimensionScores: scores,
    bodies,
    initialSnapshots,
  }
}

export function createBodyFromSnapshot(
  config: CelestialBodyConfig,
  snapshot: InitialBodySnapshot,
  hierarchyRank: number,
): CelestialBody {
  const speed = Math.hypot(snapshot.velocity.x, snapshot.velocity.y)
  const hierarchyScale =
    hierarchyRank === 0
      ? 1.72
      : hierarchyRank === 1
        ? 1.12
        : hierarchyRank === 2
          ? 1.06
          : hierarchyRank <= 4
            ? 1.00
            : 0.95
  return {
    id: config.id,
    displayCode: config.displayCode,
    nameEn: config.nameEn,
    nameZh: config.nameZh,
    meaning: config.meaning,
    meaningEn: config.meaningEn,
    mass: snapshot.mass,
    radius: computeBodyRadius(snapshot.mass) * hierarchyScale,
    luminosity: snapshot.luminosity,
    position: { x: snapshot.position.x, y: snapshot.position.y },
    velocity: { x: snapshot.velocity.x, y: snapshot.velocity.y },
    acceleration: { x: 0, y: 0 },
    color: config.color,
    visual: config.visual,
    trail: [{ x: snapshot.position.x, y: snapshot.position.y, speed }],
    selected: false,
    hovered: false,
    influence: 0,
    netPull: 0,
    dominantAttractorId: null,
    influenceState: hierarchyRank === 0 ? 'ANCHOR' : 'ORBITING',
    hierarchyRank,
    phase: snapshot.phase,
  }
}

export function restoreBodiesFromSnapshots(
  snapshots: readonly InitialBodySnapshot[],
  configMap: Record<string, CelestialBodyConfig>,
  selectedId: string | null = null,
): CelestialBody[] {
  const ranked = [...snapshots].sort((a, b) => b.mass - a.mass)
  const rankMap = new Map<string, number>()
  ranked.forEach((s, idx) => rankMap.set(s.id, idx))

  return snapshots.map((snap) => {
    const body = createBodyFromSnapshot(configMap[snap.id]!, snap, rankMap.get(snap.id) ?? 0)
    body.selected = body.id === selectedId
    return body
  })
}

/**
 * Scientifically exact reverse-time Velocity Verlet pre-warming.
 * Integrates cloned bodies backward by `steps * FIXED_DT` to seed each body's
 * authentic physical N-body trail leading into t = 0, without altering any
 * initial position, velocity, or snapshot by even 1e-15.
 */
export function prewarmPhysicalTrails(
  bodies: readonly CelestialBody[],
  gravityOpts: { gravity: number; softening: number },
  maxTrailLength: number,
  steps = 420,
): void {
  if (bodies.length === 0 || steps <= 0) return

  const clones = bodies.map((b) => ({
    x: b.position.x,
    y: b.position.y,
    vx: -b.velocity.x,
    vy: -b.velocity.y,
    ax: 0,
    ay: 0,
    mass: b.mass,
  }))

  const history: { x: number; y: number; speed: number }[][] = bodies.map((b) => [
    { x: b.position.x, y: b.position.y, speed: Math.hypot(b.velocity.x, b.velocity.y) },
  ])

  const G = gravityOpts.gravity
  const eps2 = gravityOpts.softening * gravityOpts.softening
  const dt = PHYSICS_LIMITS.FIXED_DT
  const minStep = PHYSICS_LIMITS.MIN_TRAIL_STEP_DIST

  const calcAcc = () => {
    for (let i = 0; i < clones.length; i++) {
      clones[i]!.ax = 0
      clones[i]!.ay = 0
    }
    for (let i = 0; i < clones.length; i++) {
      const a = clones[i]!
      for (let j = i + 1; j < clones.length; j++) {
        const b = clones[j]!
        const dx = b.x - a.x
        const dy = b.y - a.y
        const dist2 = dx * dx + dy * dy + eps2
        const inv = G / (dist2 * Math.sqrt(dist2))
        a.ax += dx * inv * b.mass
        a.ay += dy * inv * b.mass
        b.ax -= dx * inv * a.mass
        b.ay -= dy * inv * a.mass
      }
      // Soft outer boundary containment matching forward physics
      const r = Math.hypot(a.x, a.y)
      if (r > PHYSICS_LIMITS.BOUNDARY_RADIUS) {
        const pull = (r - PHYSICS_LIMITS.BOUNDARY_RADIUS) * PHYSICS_LIMITS.BOUNDARY_STIFFNESS
        a.ax -= (a.x / r) * pull
        a.ay -= (a.y / r) * pull
      }
    }
  }

  calcAcc()
  const halfDt2 = 0.5 * dt * dt
  const halfDt = 0.5 * dt

  for (let s = 0; s < steps; s++) {
    for (let i = 0; i < clones.length; i++) {
      const c = clones[i]!
      c.x += c.vx * dt + c.ax * halfDt2
      c.y += c.vy * dt + c.ay * halfDt2
      c.vx += c.ax * halfDt
      c.vy += c.ay * halfDt
    }
    calcAcc()
    for (let i = 0; i < clones.length; i++) {
      const c = clones[i]!
      c.vx += c.ax * halfDt
      c.vy += c.ay * halfDt
      const spd = Math.hypot(c.vx, c.vy)
      if (spd > PHYSICS_LIMITS.MAX_SPEED) {
        const sc = PHYSICS_LIMITS.MAX_SPEED / spd
        c.vx *= sc
        c.vy *= sc
      }

      if (s % 2 === 0) {
        const list = history[i]!
        const prev = list[list.length - 1]!
        if (Math.hypot(c.x - prev.x, c.y - prev.y) >= minStep) {
          list.push({ x: c.x, y: c.y, speed: Math.min(spd, PHYSICS_LIMITS.MAX_SPEED) })
        }
      }
    }
  }

  for (let i = 0; i < bodies.length; i++) {
    const rev = history[i]!.reverse()
    bodies[i]!.trail = rev.length > maxTrailLength ? rev.slice(rev.length - maxTrailLength) : rev
  }
}

