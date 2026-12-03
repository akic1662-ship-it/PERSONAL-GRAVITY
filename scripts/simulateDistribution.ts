import {
  DIMENSION_ORDER,
  getQuestionDefinition,
  QUESTION_BANK_VERSION,
  QUESTION_MAP,
  TENSION_OPTION_IDS,
} from '../src/data/questionBank'
import { computeScoring } from '../src/engine/profile/scoringEngine'
import {
  ACTIVE_CLASSIFIER_THRESHOLDS,
  classifyCosmicSignature,
  evaluateRuleMatches,
  SIGNATURE_PRIORITY_ORDER,
  V1_INITIAL_THRESHOLDS,
} from '../src/engine/profile/signatureClassifier'
import type {
  AnswerMap,
  ClassifierMetrics,
  ClassifierThresholds,
  OptionId,
  QuestionBankVersion,
  SignatureSlug,
} from '../src/types/profile'
import type { CelestialBodyId } from '../src/types/universe'

const LN_7 = Math.log(7)
const round2 = (n: number) => Math.round(n * 100) / 100
const round4 = (n: number) => Math.round(n * 10000) / 10000

export interface ExhaustiveAuditReport {
  version: string
  totalCombinations: number
  unclassifiedCount: number
  multiRuleConflictCount: number
  winningCounts: Record<SignatureSlug, number>
  winningRates: Record<SignatureSlug, number>
  ruleHitCounts: Record<SignatureSlug, number>
  ruleHitRates: Record<SignatureSlug, number>
  overlapMatrix: Record<SignatureSlug, Record<SignatureSlug, number>>
  neverTriggered: SignatureSlug[]
  sampleFixtures: Partial<Record<SignatureSlug, { answers: AnswerMap; metrics: ClassifierMetrics }>>
  boundarySamples: Partial<Record<SignatureSlug, { answers: AnswerMap; matchedRules: SignatureSlug[]; metrics: ClassifierMetrics }>>
}

function makeEmptySlugCounts(): Record<SignatureSlug, number> {
  return {
    off_axis: 0,
    chaotic_attractor: 0,
    deep_well: 0,
    double_gravity: 0,
    many_body_theory: 0,
    one_true_center: 0,
    spiral_field: 0,
    deep_drift: 0,
  }
}

export function runExhaustiveSimulation(thresholds: ClassifierThresholds, version: QuestionBankVersion = QUESTION_BANK_VERSION): ExhaustiveAuditReport {
  const q1Opts = getQuestionDefinition('Q01', version).options
  const q2Opts = QUESTION_MAP.Q02.options
  const q3Opts = QUESTION_MAP.Q03.options
  const q4Opts = QUESTION_MAP.Q04.options
  const q5Opts = QUESTION_MAP.Q05.options
  const q6Opts = QUESTION_MAP.Q06.options
  const q7Opts = QUESTION_MAP.Q07.options
  const q8Opts = QUESTION_MAP.Q08.options
  const q9Opts = QUESTION_MAP.Q09.options

  // Precompute all 49 ideal pairs
  const idealCombos = []
  for (const o7 of q7Opts) {
    for (const o8 of q8Opts) {
      const idealScores = [0, 0, 0, 0, 0, 0, 0]
      let normSq = 0
      const idealDims: CelestialBodyId[] = []
      for (let d = 0; d < 7; d++) {
        const s = ((o7.vector[d]! + o8.vector[d]!) / 4) * 100
        idealScores[d] = s
        normSq += s * s
        if (s > 0) idealDims.push(DIMENSION_ORDER[d]!)
      }
      idealCombos.push({
        q7: o7.id,
        q8: o8.id,
        idealScores,
        normIdeal: Math.sqrt(normSq),
        idealDims,
      })
    }
  }

  const winningCounts = makeEmptySlugCounts()
  const ruleHitCounts = makeEmptySlugCounts()
  const overlapMatrix = {} as Record<SignatureSlug, Record<SignatureSlug, number>>
  for (const s of SIGNATURE_PRIORITY_ORDER) {
    overlapMatrix[s] = makeEmptySlugCounts()
  }

  const sampleFixtures: ExhaustiveAuditReport['sampleFixtures'] = {}
  const boundarySamples: ExhaustiveAuditReport['boundarySamples'] = {}
  let totalCombinations = 0
  let unclassifiedCount = 0
  let multiRuleConflictCount = 0

  const idxOrder = [0, 1, 2, 3, 4, 5, 6]

  // Iterate all 4^6 * 5 = 20,480 observed answer combinations
  for (const o1 of q1Opts) {
    for (const o2 of q2Opts) {
      for (const o3 of q3Opts) {
        const t3 = TENSION_OPTION_IDS.has(o3.id) ? 1 : 0
        for (const o4 of q4Opts) {
          const t4 = t3 + (TENSION_OPTION_IDS.has(o4.id) ? 1 : 0)
          for (const o5 of q5Opts) {
            for (const o6 of q6Opts) {
              const t6 = t4 + (TENSION_OPTION_IDS.has(o6.id) ? 1 : 0)
              for (const o9 of q9Opts) {
                const obsRaw = [0, 0, 0, 0, 0, 0, 0]
                const refRaw = [0, 0, 0, 0, 0, 0, 0]
                const dirRaw = [0, 0, 0, 0, 0, 0, 0]
                const obsExact = [0, 0, 0, 0, 0, 0, 0]

                let normObsSq = 0
                let rawEntropy = 0
                let breadth10 = 0
                let breadth12 = 0

                for (let d = 0; d < 7; d++) {
                  const dir = o1.vector[d]! + o2.vector[d]! + o3.vector[d]! + o4.vector[d]! + o9.vector[d]!
                  const ref = o5.vector[d]! + o6.vector[d]!
                  const tot = dir + ref
                  obsRaw[d] = tot
                  refRaw[d] = ref
                  dirRaw[d] = dir
                  const pct = (tot / 14) * 100
                  obsExact[d] = pct
                  normObsSq += pct * pct
                  if (pct >= 10) breadth10++
                  if (pct >= 12) breadth12++
                  if (tot > 0) {
                    const p = tot / 14
                    rawEntropy -= p * Math.log(p)
                  }
                }

                // Stable rank of observed & direct
                const obsOrder = [...idxOrder].sort((a, b) => {
                  const diff = obsRaw[b]! - obsRaw[a]!
                  return diff !== 0 ? diff : a - b
                })
                const dirOrder = [...idxOrder].sort((a, b) => {
                  const diff = dirRaw[b]! - dirRaw[a]!
                  return diff !== 0 ? diff : a - b
                })

                const d0 = obsOrder[0]!
                const d1 = obsOrder[1]!
                const d2 = obsOrder[2]!
                const top1 = round2(obsExact[d0]!)
                const top2 = round2(obsExact[d1]!)
                const top3 = round2(obsExact[d2]!)
                const gap12 = round2(obsExact[d0]! - obsExact[d1]!)
                const gap23 = round2(obsExact[d1]! - obsExact[d2]!)
                const top3Sum = round2(obsExact[d0]! + obsExact[d1]! + obsExact[d2]!)
                const entropy = round4(Math.max(0, Math.min(1, rawEntropy / LN_7)))
                const normObs = Math.sqrt(normObsSq)
                const reflectiveDominance = round4(refRaw[d0]! / 4)
                const directRank = dirOrder.indexOf(d0) + 1
                const primaryDimension = DIMENSION_ORDER[d0]!
                const secondaryDimension = DIMENSION_ORDER[d1]!
                const hiddenDimension = DIMENSION_ORDER[d2]!

                const refRec: Record<CelestialBodyId, number> = {
                  AU: refRaw[0]!, CO: refRaw[1]!, CR: refRaw[2]!, AC: refRaw[3]!,
                  SE: refRaw[4]!, EX: refRaw[5]!, ME: refRaw[6]!,
                }
                const dirRec: Record<CelestialBodyId, number> = {
                  AU: dirRaw[0]!, CO: dirRaw[1]!, CR: dirRaw[2]!, AC: dirRaw[3]!,
                  SE: dirRaw[4]!, EX: dirRaw[5]!, ME: dirRaw[6]!,
                }

                // Pair with all 49 ideal choices
                for (let ic = 0; ic < idealCombos.length; ic++) {
                  const ideal = idealCombos[ic]!
                  let dot = 0
                  for (let d = 0; d < 7; d++) {
                    dot += obsExact[d]! * ideal.idealScores[d]!
                  }
                  const denom = normObs * ideal.normIdeal
                  const idealAlignment = round4(denom > 1e-9 ? Math.max(0, Math.min(1, dot / denom)) : 0)
                  const idealTopMatch = ideal.idealDims.some(
                    (dim) => dim === primaryDimension || dim === secondaryDimension,
                  )
                  const tensionIndex = t6 + (idealAlignment < 0.45 ? 1 : 0)

                  const metrics: ClassifierMetrics = {
                    top1,
                    top2,
                    top3,
                    gap12,
                    gap23,
                    breadth10,
                    breadth12,
                    top3Sum,
                    entropy,
                    idealAlignment,
                    idealDimensions: ideal.idealDims,
                    idealTopMatch,
                    tensionIndex,
                    reflectiveProfile: refRec,
                    directProfile: dirRec,
                    reflectiveDominance,
                    directRank,
                    primaryDimension,
                    secondaryDimension,
                    hiddenDimension,
                  }

                  const matched = evaluateRuleMatches(metrics, thresholds)
                  totalCombinations++

                  if (matched.length === 0) {
                    unclassifiedCount++
                    continue
                  }

                  const winner = matched[0]!
                  winningCounts[winner]++

                  // Count non-fallback rule hits & pairwise overlaps
                  const nonFallback = matched.filter((r) => r !== 'deep_drift')
                  if (nonFallback.length >= 2) {
                    multiRuleConflictCount++
                  }
                  for (const m of matched) {
                    ruleHitCounts[m]++
                  }
                  for (let i = 0; i < nonFallback.length; i++) {
                    for (let j = i + 1; j < nonFallback.length; j++) {
                      const a = nonFallback[i]!
                      const b = nonFallback[j]!
                      overlapMatrix[a][b]++
                      overlapMatrix[b][a]++
                    }
                  }

                  if (!sampleFixtures[winner]) {
                    const ans: AnswerMap = {
                      Q01: o1.id as OptionId,
                      Q02: o2.id as OptionId,
                      Q03: o3.id as OptionId,
                      Q04: o4.id as OptionId,
                      Q05: o5.id as OptionId,
                      Q06: o6.id as OptionId,
                      Q07: ideal.q7 as OptionId,
                      Q08: ideal.q8 as OptionId,
                      Q09: o9.id as OptionId,
                    }
                    sampleFixtures[winner] = { answers: ans, metrics }
                  }

                  if (!boundarySamples[winner] && nonFallback.length >= 2) {
                    const ans: AnswerMap = {
                      Q01: o1.id as OptionId,
                      Q02: o2.id as OptionId,
                      Q03: o3.id as OptionId,
                      Q04: o4.id as OptionId,
                      Q05: o5.id as OptionId,
                      Q06: o6.id as OptionId,
                      Q07: ideal.q7 as OptionId,
                      Q08: ideal.q8 as OptionId,
                      Q09: o9.id as OptionId,
                    }
                    boundarySamples[winner] = { answers: ans, matchedRules: [...matched], metrics }
                  }
                }
              }
            }
          }
        }
      }
    }
  }

  // Cross-verify sample fixtures against full computeScoring + classifyCosmicSignature
  for (const slug of SIGNATURE_PRIORITY_ORDER) {
    const sample = sampleFixtures[slug]
    if (sample) {
      const fullScoring = computeScoring(sample.answers, version)
      const fullClass = classifyCosmicSignature(fullScoring, thresholds)
      if (fullClass.signatureSlug !== slug) {
        throw new Error(
          `Fast simulator mismatch for ${slug}: full classifier returned ${fullClass.signatureSlug}`,
        )
      }
    }
  }

  const winningRates = makeEmptySlugCounts()
  const ruleHitRates = makeEmptySlugCounts()
  const neverTriggered: SignatureSlug[] = []
  for (const slug of SIGNATURE_PRIORITY_ORDER) {
    winningRates[slug] = round4((winningCounts[slug] / totalCombinations) * 100)
    ruleHitRates[slug] = round4((ruleHitCounts[slug] / totalCombinations) * 100)
    if (winningCounts[slug] === 0) {
      neverTriggered.push(slug)
    }
  }

  return {
    version: thresholds.version,
    totalCombinations,
    unclassifiedCount,
    multiRuleConflictCount,
    winningCounts,
    winningRates,
    ruleHitCounts,
    ruleHitRates,
    overlapMatrix,
    neverTriggered,
    sampleFixtures,
    boundarySamples,
  }
}

function printReport(report: ExhaustiveAuditReport): void {
  console.log(`\n=== EXHAUSTIVE DISTRIBUTION REPORT [${report.version}] ===`)
  console.log(`Total combinations: ${report.totalCombinations.toLocaleString()}`)
  console.log(`Unclassified: ${report.unclassifiedCount}`)
  console.log(
    `Multi-rule conflicts (>=2 non-fallback rules matched): ${report.multiRuleConflictCount.toLocaleString()} (${((report.multiRuleConflictCount / report.totalCombinations) * 100).toFixed(2)}%)`,
  )
  console.log(`Never triggered as winner: ${report.neverTriggered.length ? report.neverTriggered.join(', ') : 'NONE'}`)
  console.log('\nSignature            | Winner Count | Winner %  | Raw Rule Hits | Raw Hit %')
  console.log('---------------------+--------------+-----------+---------------+----------')
  for (const slug of SIGNATURE_PRIORITY_ORDER) {
    const wc = report.winningCounts[slug].toLocaleString().padStart(12)
    const wr = `${report.winningRates[slug].toFixed(2)}%`.padStart(9)
    const hc = report.ruleHitCounts[slug].toLocaleString().padStart(13)
    const hr = `${report.ruleHitRates[slug].toFixed(2)}%`.padStart(9)
    console.log(`${slug.padEnd(20)} | ${wc} | ${wr} | ${hc} | ${hr}`)
  }

  console.log('\nTop Pairwise Non-Fallback Overlaps:')
  const pairs: { a: SignatureSlug; b: SignatureSlug; count: number }[] = []
  const nonFallback = SIGNATURE_PRIORITY_ORDER.filter((s) => s !== 'deep_drift')
  for (let i = 0; i < nonFallback.length; i++) {
    for (let j = i + 1; j < nonFallback.length; j++) {
      const a = nonFallback[i]!
      const b = nonFallback[j]!
      const count = report.overlapMatrix[a][b]
      if (count > 0) pairs.push({ a, b, count })
    }
  }
  pairs.sort((x, y) => y.count - x.count)
  for (const p of pairs.slice(0, 12)) {
    console.log(`  ${p.a} <-> ${p.b}: ${p.count.toLocaleString()} (${((p.count / report.totalCombinations) * 100).toFixed(2)}%)`)
  }
}

const t0 = performance.now()
const initialReport = runExhaustiveSimulation(V1_INITIAL_THRESHOLDS)
printReport(initialReport)
if (ACTIVE_CLASSIFIER_THRESHOLDS.version !== V1_INITIAL_THRESHOLDS.version) {
  const activeReport = runExhaustiveSimulation(ACTIVE_CLASSIFIER_THRESHOLDS)
  printReport(activeReport)
}
console.log(`\nCompleted in ${((performance.now() - t0) / 1000).toFixed(2)}s`)
