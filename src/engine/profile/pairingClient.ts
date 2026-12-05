import { calculateRelationship, type Connection, type Invitation, type PairSnapshot, type ParticipantState } from './pairing'

export interface OwnedInvitation { invitation: Invitation; manageToken: string }

const prefix = 'pg_atlas21_pairing_'
const root = `${(import.meta.env.VITE_PAIRING_API_ORIGIN ?? '').replace(/\/$/, '')}/api/invitations`
export const validInvitationId = (value: string) => /^[\w-]{24}$/.test(value)
const invitationPath = (id: string) => `/${encodeURIComponent(id)}`

async function request<T>(path: string, method = 'GET', token?: string, data?: unknown): Promise<T> {
  const headers = new Headers()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (data !== undefined) headers.set('Content-Type', 'application/json')
  const response = await fetch(root + path, {
    method, headers, credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer',
    body: data === undefined ? undefined : JSON.stringify(data),
  }).catch(() => { throw new Error('配对服务暂时无法访问。你的个人画像仍可使用。') })
  const payload = await response.json().catch(() => undefined)
  if (!response.ok || payload === undefined) {
    throw new Error(payload?.error ?? '这个站点尚未连接配对服务。请使用已配置配对 API 的站点。')
  }
  return payload as T
}

export function pairingLink(id: string): string {
  const url = new URL(window.location.href)
  url.search = ''
  url.hash = ''
  url.searchParams.set('invite', id)
  return url.toString()
}

export function loadOwnedInvitation(key: string): OwnedInvitation | null {
  try { return JSON.parse(localStorage.getItem(prefix + 'owner_' + key) ?? 'null') }
  catch { return null }
}

export function participantToken(id: string, create = false): string | undefined {
  const key = prefix + 'participant_' + id
  const current = localStorage.getItem(key)
  if (current) return current
  if (!create) return undefined
  const token = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  localStorage.setItem(key, token)
  return token
}

export async function createOwnedInvitation(key: string, nickname: string, snapshot: PairSnapshot): Promise<OwnedInvitation> {
  // Verify storage is writable before making a request that creates a remote record.
  localStorage.setItem(prefix + 'owner_' + key, 'null')
  const owned = await request<OwnedInvitation>('', 'POST', undefined, { nickname, snapshot })
  localStorage.setItem(prefix + 'owner_' + key, JSON.stringify(owned))
  return owned
}

export const fetchInvitation = (id: string) => request<Invitation>(invitationPath(id))
export const fetchParticipants = (owned: OwnedInvitation) =>
  request<Connection[]>(invitationPath(owned.invitation.invitationId) + '/participants', 'GET', owned.manageToken)
export const fetchOwnConnection = (id: string, token: string) =>
  request<ParticipantState>(invitationPath(id) + '/participant', 'GET', token)
export const withdrawOwnConnection = (id: string, token: string) =>
  request<{ ok: boolean }>(invitationPath(id) + '/participant', 'DELETE', token)
export const closeInvitations = (owned: OwnedInvitation) =>
  request<Invitation>(invitationPath(owned.invitation.invitationId) + '/close', 'POST', owned.manageToken)
export const removeConnection = (owned: OwnedInvitation, id: string) =>
  request(invitationPath(owned.invitation.invitationId) + '/participants/' + encodeURIComponent(id), 'DELETE', owned.manageToken)

export function submitPairing(invitation: Invitation, nickname: string, snapshot: PairSnapshot) {
  const relationship = calculateRelationship(invitation.snapshot, snapshot)
  return request<Connection>(invitationPath(invitation.invitationId) + '/participant', 'POST',
    participantToken(invitation.invitationId, true), { nickname, snapshot, consent: true, relationship })
}

export const revokeOwnedInvitation = (owned: OwnedInvitation) =>
  request(invitationPath(owned.invitation.invitationId), 'DELETE', owned.manageToken)
