import { QUESTION_ORDER } from '../../data/questionBank'
import { COSMIC_SIGNATURE_COPY_V4 } from '../../data/cosmicSignatureCopyV4'
import { matchCosmicSignatureV4, type SignatureEvidenceV4 } from './cosmicSignatureMatcher'

type Classification = ReturnType<typeof matchCosmicSignatureV4>

// Keyed by exact V4 option IDs in canonical order, independent of classification version.
export function restoreSignatureV4(input: SignatureEvidenceV4): Classification {
  const key = `pg_v4_classification_${QUESTION_ORDER.map(id => input.answers[id]).join('-')}`
  try {
    const raw = localStorage.getItem(key)
    if (raw) {
      const saved: Classification = JSON.parse(raw)
      if (Object.hasOwn(COSMIC_SIGNATURE_COPY_V4, saved.signature) && saved.signature === saved.selectedSignature &&
        typeof saved.classificationVersion === 'string' && typeof saved.selectedRuleId === 'string' &&
        Array.isArray(saved.matchedSignatures) && Array.isArray(saved.classificationEvidence?.supportingQuestionIds) &&
        ['strong', 'moderate', 'limited'].includes(saved.classificationFit)) return saved
    }
  } catch {
    // Unavailable or corrupt storage should not block a valid result.
  }
  const result = matchCosmicSignatureV4(input)
  try { localStorage.setItem(key, JSON.stringify(result)) } catch { /* Local storage is optional. */ }
  return result
}
