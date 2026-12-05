import type { SignatureV4 } from '../../data/cosmicSignatureCopyV4'
import { personalTracks, findPersonalTrack } from '../../data/personalLyricLibrary'
import type { TrackCredit } from '../../data/lyricTrack'

const selectionKey = (signature: SignatureV4, seed: number) => `pg_v4_track_${signature}_${seed}`
const sessionSelections = new Map<string, string>()

export function restorePersonalTrack(signature: SignatureV4 | null, seed: number, change = false) {
  if (!signature) return null
  const key = selectionKey(signature, seed)
  const pool = personalTracks(signature)
  let saved = sessionSelections.get(key)
  try { saved ??= localStorage.getItem(key) ?? undefined } catch { /* Session memory remains available. */ }
  const previous = findPersonalTrack(signature, saved)
  if (!change && previous) return previous
  // Each personal pool contains exactly two tracks. The low bit is unbiased.
  const next = change && previous ? pool.find(song => song.lyricId !== saved)! : pool[crypto.getRandomValues(new Uint8Array(1))[0]! & 1]!
  sessionSelections.set(key, next.lyricId)
  try { localStorage.setItem(key, next.lyricId) } catch { /* Keep the session selection. */ }
  return next
}

export function displayTrackText(track: TrackCredit): string {
  return track.rightsStatus === 'licensed' && track.lyricExcerpt ? track.lyricExcerpt : track.originalNote
}
