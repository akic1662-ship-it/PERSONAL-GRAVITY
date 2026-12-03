import { SIGNATURE_SLUG_TO_ID } from '../../data/questionBank'
import type {
  ClassificationResult,
  ClassifierMetrics,
  ClassifierThresholds,
  ScoringResult,
  SignatureSlug,
} from '../../types/profile'

/**
 * Strict priority ordering for the 8 Cosmic Signatures (PART 3.3).
 */
export const SIGNATURE_PRIORITY_ORDER: readonly SignatureSlug[] = [
  'off_axis',
  'chaotic_attractor',
  'deep_well',
  'double_gravity',
  'many_body_theory',
  'one_true_center',
  'spiral_field',
  'deep_drift',
] as const

/**
 * V1 initial threshold specification verbatim from PART 3.3.
 * Preserved as a named constant so exhaustive simulations can compare initial vs calibrated rules.
 */
export const V1_INITIAL_THRESHOLDS: ClassifierThresholds = {
  version: '1.0-initial',
  offAxis: {
    maxIdealAlignment: 0.45,
    requireOutsideTop2: true,
  },
  chaoticAttractor: {
    minTensionIndex: 3,
    minEntropy: 0.78,
    minBreadth12: 3,
  },
  deepWell: {
    minTop1: 18,
    minReflectiveDominance: 0.5,
    minDirectRank: 3,
  },
  doubleGravity: {
    minTop1: 18,
    minTop2: 18,
    maxGap12: 4,
    maxTop3: 16,
  },
  manyBodyTheory: {
    minTop3Sum: 52,
    minTop3Lowest: 14,
    maxTop3Spread: 7,
  },
  oneTrueCenter: {
    minTop1: 25,
    minGap12: 9,
    overrideTop1WithoutIdeal: 30,
  },
  spiralField: {
    minTop1: 20,
    maxTop1: 32,
    minTop2: 14,
    maxTop2: 24,
    minTop3: 10,
    maxTop3: 19,
    minBreadth10: 4,
  },
}

/**
 * V1 calibrated threshold specification (version "1.0").
 * Exhaustive 1,003,520-combination audit showed V1_INITIAL_THRESHOLDS caused Rule 1 (OFF-AXIS)
 * to swallow 44.61% of all combinations because sparse 2-question ideal vectors yield cosine < 0.45
 * even when ideal dimensions rank #3/#4 in reality. Tightening only offAxis.maxIdealAlignment
 * from 0.45 to 0.20 restricts OFF-AXIS to genuine severe ideal-vs-reality divergence (14.03%),
 * brings all 8 signatures into a healthy 4.9%–17.7% band, and lowers rule conflicts from 47.7% to 33.2%.
 * All other 6 non-fallback rules remain verbatim from V1 initial thresholds.
 */
export const V1_CALIBRATED_THRESHOLDS: ClassifierThresholds = {
  ...V1_INITIAL_THRESHOLDS,
  version: '1.0',
  offAxis: {
    maxIdealAlignment: 0.20,
    requireOutsideTop2: true,
  },
}

/**
 * Active V1 thresholds used by production classification.
 */
export const ACTIVE_CLASSIFIER_THRESHOLDS: ClassifierThresholds = V1_CALIBRATED_THRESHOLDS

export function evaluateRuleMatches(
  metrics: ClassifierMetrics,
  thresholds: ClassifierThresholds = ACTIVE_CLASSIFIER_THRESHOLDS,
): SignatureSlug[] {
  const matched: SignatureSlug[] = []

  // Rule 1: OFF-AXIS
  if (
    metrics.idealAlignment < thresholds.offAxis.maxIdealAlignment &&
    (!thresholds.offAxis.requireOutsideTop2 || !metrics.idealTopMatch)
  ) {
    matched.push('off_axis')
  }

  // Rule 2: CHAOTIC ATTRACTOR
  if (
    metrics.tensionIndex >= thresholds.chaoticAttractor.minTensionIndex &&
    metrics.entropy >= thresholds.chaoticAttractor.minEntropy &&
    metrics.breadth12 >= thresholds.chaoticAttractor.minBreadth12
  ) {
    matched.push('chaotic_attractor')
  }

  // Rule 3: DEEP WELL
  if (
    metrics.top1 >= thresholds.deepWell.minTop1 &&
    metrics.reflectiveDominance >= thresholds.deepWell.minReflectiveDominance &&
    metrics.directRank >= thresholds.deepWell.minDirectRank
  ) {
    matched.push('deep_well')
  }

  // Rule 4: DOUBLE GRAVITY
  if (
    metrics.top1 >= thresholds.doubleGravity.minTop1 &&
    metrics.top2 >= thresholds.doubleGravity.minTop2 &&
    metrics.gap12 <= thresholds.doubleGravity.maxGap12 &&
    metrics.top3 <= thresholds.doubleGravity.maxTop3
  ) {
    matched.push('double_gravity')
  }

  // Rule 5: MANY-BODY THEORY
  if (
    metrics.top3Sum >= thresholds.manyBodyTheory.minTop3Sum &&
    metrics.top3 >= thresholds.manyBodyTheory.minTop3Lowest &&
    metrics.top1 - metrics.top3 <= thresholds.manyBodyTheory.maxTop3Spread
  ) {
    matched.push('many_body_theory')
  }

  // Rule 6: ONE TRUE CENTER
  const primaryInIdeal = metrics.idealDimensions.includes(metrics.primaryDimension)
  if (
    metrics.top1 >= thresholds.oneTrueCenter.minTop1 &&
    metrics.gap12 >= thresholds.oneTrueCenter.minGap12 &&
    (primaryInIdeal || metrics.top1 >= thresholds.oneTrueCenter.overrideTop1WithoutIdeal)
  ) {
    matched.push('one_true_center')
  }

  // Rule 7: SPIRAL FIELD
  if (
    metrics.top1 > metrics.top2 &&
    metrics.top2 > metrics.top3 &&
    metrics.top1 >= thresholds.spiralField.minTop1 &&
    metrics.top1 <= thresholds.spiralField.maxTop1 &&
    metrics.top2 >= thresholds.spiralField.minTop2 &&
    metrics.top2 <= thresholds.spiralField.maxTop2 &&
    metrics.top3 >= thresholds.spiralField.minTop3 &&
    metrics.top3 <= thresholds.spiralField.maxTop3 &&
    metrics.breadth10 >= thresholds.spiralField.minBreadth10
  ) {
    matched.push('spiral_field')
  }

  // Rule 8: DEEP DRIFT (always fallback)
  matched.push('deep_drift')

  return matched
}

/**
 * PART 3 · Deterministic Cosmic Signature Classifier.
 * Evaluates all 8 rules in strict priority order and returns the winning signature
 * plus full rule match telemetry for overlap auditing.
 */
export function classifyCosmicSignature(
  scoring: ScoringResult,
  thresholds: ClassifierThresholds = ACTIVE_CLASSIFIER_THRESHOLDS,
): ClassificationResult {
  const matchedRules = evaluateRuleMatches(scoring.metrics, thresholds)
  const winningRule = matchedRules[0]!

  return {
    signatureSlug: winningRule,
    signatureId: SIGNATURE_SLUG_TO_ID[winningRule],
    matchedRules,
    winningRule,
    ruleVersion: thresholds.version,
  }
}
