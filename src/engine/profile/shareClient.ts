import type {
  CreateShareResponse,
  PublicShareRecordResponse,
  PublicShareSnapshot,
  RevokeShareResponse,
} from '../../types/share'
import { sanitizeAndValidatePublicShareSnapshot } from './shareSnapshot'

export type FetchPublicShareOutcome =
  | { status: 'active'; record: PublicShareRecordResponse }
  | { status: 'revoked'; shareId: string; revokedAt: string }
  | { status: 'not_found' }
  | { status: 'error'; message: string }

export type RevokePublicShareOutcome =
  | { status: 'revoked'; record: RevokeShareResponse }
  | { status: 'unauthorized'; message: string }
  | { status: 'not_found'; message: string }
  | { status: 'error'; message: string }

const API_BASE = '/api/shares'

/**
 * Publish a strictly sanitized PublicShareSnapshot to the share backend.
 * Returns an opaque high-entropy shareId and a one-time manageToken (never placed in URLs).
 */
export async function publishPublicShare(
  snapshot: PublicShareSnapshot,
): Promise<CreateShareResponse> {
  // Client-side allowlist guard before sending over the network
  const sanitized = sanitizeAndValidatePublicShareSnapshot(snapshot)

  const res = await fetch(API_BASE, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ snapshot: sanitized }),
  })

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}))
    const msg = (errBody as { detail?: string; error?: string }).detail ||
      (errBody as { error?: string }).error ||
      `HTTP ${res.status}`
    throw new Error(msg)
  }

  return (await res.json()) as CreateShareResponse
}

/**
 * Fetch an active public share snapshot by opaque shareId.
 * Cleanly distinguishes active, 410 revoked, and 404 not_found states.
 */
export async function fetchPublicShare(shareId: string): Promise<FetchPublicShareOutcome> {
  try {
    const res = await fetch(`${API_BASE}/${encodeURIComponent(shareId)}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    })

    if (res.status === 410) {
      const data = (await res.json().catch(() => ({}))) as { revokedAt?: string }
      return {
        status: 'revoked',
        shareId,
        revokedAt: data.revokedAt || '',
      }
    }

    if (res.status === 404) {
      return { status: 'not_found' }
    }

    if (!res.ok) {
      return { status: 'error', message: `Share service returned HTTP ${res.status}` }
    }

    const record = (await res.json()) as PublicShareRecordResponse
    // Re-validate incoming snapshot against allowlist
    const cleanSnapshot = sanitizeAndValidatePublicShareSnapshot(record.snapshot)
    return {
      status: 'active',
      record: {
        ...record,
        snapshot: cleanSnapshot,
      },
    }
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Unable to reach share service',
    }
  }
}

/**
 * Authenticate with the device-held manageToken and permanently revoke a shareId on the server.
 */
export async function revokePublicShare(
  shareId: string,
  manageToken: string,
): Promise<RevokePublicShareOutcome> {
  try {
    const res = await fetch(`${API_BASE}/${encodeURIComponent(shareId)}/revoke`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${manageToken}`,
        Accept: 'application/json',
      },
    })

    if (res.status === 401 || res.status === 403) {
      return { status: 'unauthorized', message: '管理凭证无效或未授权，无法撤销此分享。' }
    }
    if (res.status === 404) {
      return { status: 'not_found', message: '分享记录不存在。' }
    }
    if (!res.ok) {
      return { status: 'error', message: `撤销失败（HTTP ${res.status}）` }
    }

    const record = (await res.json()) as RevokeShareResponse
    return { status: 'revoked', record }
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : '网络异常，无法连接分享服务。',
    }
  }
}

/**
 * Construct the public opaque share URL (?s=<shareId>), guaranteed free of manageToken or raw answers.
 */
export function buildPublicShareUrl(shareId: string): string {
  if (typeof window === 'undefined') return `?s=${encodeURIComponent(shareId)}`
  const url = new URL(window.location.href)
  url.search = `?s=${encodeURIComponent(shareId)}`
  url.hash = ''
  return url.toString()
}
