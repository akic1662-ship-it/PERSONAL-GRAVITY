import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { sanitizeAndValidatePublicShareSnapshot } from '../src/engine/profile/shareSnapshot'
import type {
  CreateShareResponse,
  PublicShareRecordResponse,
  PublicShareSnapshot,
  RevokeShareResponse,
} from '../src/types/share'

export interface StoredShareEntry {
  shareId: string
  manageTokenHash: string
  status: 'active' | 'revoked'
  createdAt: string
  revokedAt?: string
  snapshot: PublicShareSnapshot | null
}

interface StoreFileFormat {
  schemaVersion: number
  entries: Record<string, StoredShareEntry>
}

export type FetchShareResult =
  | { kind: 'active'; record: PublicShareRecordResponse }
  | { kind: 'revoked'; shareId: string; revokedAt: string }
  | { kind: 'not_found' }

export type RevokeShareResult =
  | { kind: 'revoked'; record: RevokeShareResponse }
  | { kind: 'unauthorized' }
  | { kind: 'not_found' }

function sha256Hex(secret: string): string {
  return createHash('sha256').update(secret, 'utf8').digest('hex')
}

function constantTimeHexEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  const bufA = Buffer.from(a, 'hex')
  const bufB = Buffer.from(b, 'hex')
  if (bufA.length !== bufB.length) return false
  return timingSafeEqual(bufA, bufB)
}

/**
 * Minimal persistent ShareStore with cryptographic high-entropy Share IDs,
 * SHA-256 hashed management tokens, constant-time auth checks, strict allowlist
 * sanitization, and permanent server-side revocation.
 *
 * Swappable 1:1 with Cloudflare KV / D1 / PostgreSQL / Redis in production.
 */
export class FileShareStore {
  private filePath: string
  private entries: Map<string, StoredShareEntry> = new Map()

  constructor(filePath: string) {
    this.filePath = filePath
    this.load()
  }

  private load(): void {
    if (!existsSync(this.filePath)) return
    try {
      const raw = readFileSync(this.filePath, 'utf8')
      const parsed = JSON.parse(raw) as StoreFileFormat
      if (parsed && parsed.entries && typeof parsed.entries === 'object') {
        for (const [id, entry] of Object.entries(parsed.entries)) {
          this.entries.set(id, entry)
        }
      }
    } catch {
      // If file is corrupt/empty, start with a clean map
      this.entries.clear()
    }
  }

  private persist(): void {
    const dir = dirname(this.filePath)
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true })
    }
    const payload: StoreFileFormat = {
      schemaVersion: 1,
      entries: Object.fromEntries(this.entries.entries()),
    }
    const tmpPath = `${this.filePath}.tmp`
    writeFileSync(tmpPath, JSON.stringify(payload, null, 2), 'utf8')
    renameSync(tmpPath, this.filePath)
  }

  public createShare(rawSnapshot: unknown): CreateShareResponse {
    // Enforce allowlist & reject any forbidden private keys (answers, signals, etc.)
    const snapshot = sanitizeAndValidatePublicShareSnapshot(rawSnapshot)

    // 128-bit cryptographic random opaque Share ID (22 base64url chars, zero user data encoded)
    let shareId = randomBytes(16).toString('base64url')
    while (this.entries.has(shareId)) {
      shareId = randomBytes(16).toString('base64url')
    }

    // 256-bit cryptographic random management token (returned once; only SHA-256 hash stored)
    const manageToken = randomBytes(32).toString('base64url')
    const manageTokenHash = sha256Hex(manageToken)
    const createdAt = new Date().toISOString()

    this.entries.set(shareId, {
      shareId,
      manageTokenHash,
      status: 'active',
      createdAt,
      snapshot,
    })
    this.persist()

    return {
      shareId,
      manageToken,
      status: 'active',
      createdAt,
    }
  }

  public getPublicShare(shareId: string): FetchShareResult {
    const entry = this.entries.get(shareId)
    if (!entry) return { kind: 'not_found' }
    if (entry.status === 'revoked' || !entry.snapshot) {
      return {
        kind: 'revoked',
        shareId: entry.shareId,
        revokedAt: entry.revokedAt ?? entry.createdAt,
      }
    }
    return {
      kind: 'active',
      record: {
        shareId: entry.shareId,
        status: 'active',
        createdAt: entry.createdAt,
        snapshot: entry.snapshot,
      },
    }
  }

  public revokeShare(shareId: string, providedManageToken: string): RevokeShareResult {
    const entry = this.entries.get(shareId)
    if (!entry) return { kind: 'not_found' }
    if (!providedManageToken || typeof providedManageToken !== 'string') {
      return { kind: 'unauthorized' }
    }

    const candidateHash = sha256Hex(providedManageToken.trim())
    if (!constantTimeHexEqual(candidateHash, entry.manageTokenHash)) {
      return { kind: 'unauthorized' }
    }

    if (entry.status !== 'revoked') {
      entry.status = 'revoked'
      entry.revokedAt = new Date().toISOString()
      // Purge public snapshot payload on revocation so data is no longer retained
      entry.snapshot = null
      this.persist()
    }

    return {
      kind: 'revoked',
      record: {
        shareId: entry.shareId,
        status: 'revoked',
        revokedAt: entry.revokedAt!,
      },
    }
  }
}
