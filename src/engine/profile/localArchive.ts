import { LEGACY_QUESTION_BANK_VERSION, QUESTION_BANK_VERSION } from '../../data/questionBank'
import type { PersonalGravityResult } from '../../types/profile'
import type { LocalPersonalArchive, LocalShareRecord } from '../../types/share'
import { validateAnswers } from './scoringEngine'

const ARCHIVE_STORAGE_KEY = 'pg_v1_personal_archive'
const SHARE_RECORDS_KEY = 'pg_v1_share_records'

function getSafeStorage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null
    return window.localStorage
  } catch {
    return null
  }
}

/**
 * M6-06 · Persist the user's own original test archive locally on their device.
 * Never uploaded to any server; never overwritten when viewing someone else's ?s= link.
 */
export function saveLocalPersonalArchive(result: PersonalGravityResult): LocalPersonalArchive | null {
  const storage = getSafeStorage()
  if (!storage) return null

  const archive: LocalPersonalArchive = {
    version: result.version,
    answers: { ...result.answers },
    cosmicId: result.share.cosmicId,
    signatureId: result.signature.id,
    signatureName: result.signature.name,
    signatureSubtitle: result.signature.subtitle,
    savedAt: new Date().toISOString(),
  }

  try {
    storage.setItem(ARCHIVE_STORAGE_KEY, JSON.stringify(archive))
    return archive
  } catch {
    return null
  }
}

export function loadLocalPersonalArchive(): LocalPersonalArchive | null {
  const storage = getSafeStorage()
  if (!storage) return null
  try {
    const raw = storage.getItem(ARCHIVE_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as LocalPersonalArchive
    if (!parsed || !parsed.answers || !parsed.cosmicId) return null
    if (parsed.version !== LEGACY_QUESTION_BANK_VERSION && parsed.version !== QUESTION_BANK_VERSION) return null
    validateAnswers(parsed.answers, parsed.version)
    return parsed
  } catch {
    return null
  }
}

export function clearLocalPersonalArchive(): void {
  const storage = getSafeStorage()
  if (!storage) return
  try {
    storage.removeItem(ARCHIVE_STORAGE_KEY)
  } catch {
    // ignore storage errors
  }
}

/**
 * M6-01 · Device-local vault for published share management credentials.
 * manageToken stays strictly on the originating device and never enters any URL.
 */
function loadShareRecordsMap(): Record<string, LocalShareRecord> {
  const storage = getSafeStorage()
  if (!storage) return {}
  try {
    const raw = storage.getItem(SHARE_RECORDS_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Record<string, LocalShareRecord>
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function saveShareRecordsMap(map: Record<string, LocalShareRecord>): void {
  const storage = getSafeStorage()
  if (!storage) return
  try {
    storage.setItem(SHARE_RECORDS_KEY, JSON.stringify(map))
  } catch {
    // ignore storage quota errors
  }
}

export function saveLocalShareRecord(record: LocalShareRecord): void {
  const map = loadShareRecordsMap()
  map[record.cosmicId] = record
  saveShareRecordsMap(map)
}

export function getLocalShareRecordByCosmicId(cosmicId: string): LocalShareRecord | null {
  const map = loadShareRecordsMap()
  return map[cosmicId] ?? null
}

export function getLocalShareRecordByShareId(shareId: string): LocalShareRecord | null {
  const map = loadShareRecordsMap()
  for (const rec of Object.values(map)) {
    if (rec.shareId === shareId) return rec
  }
  return null
}

export function markLocalShareRevoked(shareId: string, revokedAt: string): void {
  const map = loadShareRecordsMap()
  for (const key of Object.keys(map)) {
    const rec = map[key]!
    if (rec.shareId === shareId) {
      map[key] = { ...rec, status: 'revoked', revokedAt }
    }
  }
  saveShareRecordsMap(map)
}
