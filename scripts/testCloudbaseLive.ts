import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { newManageToken } from '../server/pairingStore'
import { calculateRelationship, PAIR_VERSIONS, type PairSnapshot } from '../src/engine/profile/pairing'
const origin = process.env.PG_LIVE_WEB_ORIGIN || 'https://personal-gravity-weld.vercel.app'
const root = process.env.PG_LIVE_API_ORIGIN
if (!root?.startsWith('https://')) throw new Error('PG_LIVE_API_ORIGIN is required; this test writes only its own synthetic invitation.')
const stateFile = '/tmp/pg-cloudbase-smoke.local.json'
async function call(path: string, method = 'GET', token?: string, body?: unknown) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const response = await fetch(root + '/api' + path, { method, headers: { Origin: origin, ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(40000) })
    const text = await response.text()
    if (response.status === 429) { await new Promise(resolve => setTimeout(resolve, 1200)); continue }
    let value: any
    try { value = JSON.parse(text) } catch { throw new Error(`Non-JSON API response, status ${response.status}`) }
    return { status: response.status, value, headers: response.headers }
  }
  throw new Error('Gateway rate limit did not clear')
}
if (process.env.PG_LIVE_PHASE === 'verify_restart') {
  const { id, manageToken, survivorToken } = JSON.parse(readFileSync(stateFile, 'utf8'))
  assert.equal((await call(`/invitations/${id}/participants`, 'GET', manageToken)).value.length, 1)
  assert.ok((await call(`/invitations/${id}/participant`, 'GET', survivorToken)).value.connection)
  assert.equal((await call(`/invitations/${id}`, 'DELETE', manageToken)).status, 200)
  assert.equal((await call(`/invitations/${id}`)).status, 404)
  console.log('PASS live redeploy persistence; synthetic invitation revoked and public access removed')
} else {
  const a: PairSnapshot = { ...PAIR_VERSIONS, distribution: { AU: 30, CO: 20, MA: 10, SE: 10, EX: 10, RE: 10, CT: 10 }, ideal: 'EX', protection: 'SE', priority: 'AU', actual: 'MA' }
  const b: PairSnapshot = { ...a, ideal: 'CO' }
  const data = (nickname: string) => ({ nickname, snapshot: b, consent: true, relationship: calculateRelationship(a, b) })
  const created = await call('/invitations', 'POST', undefined, { nickname: '部署验证A', snapshot: a })
  assert.equal(created.status, 201, JSON.stringify(created.value))
  const id = created.value.invitation.invitationId
  const manageToken = created.value.manageToken
  const firstToken = newManageToken(), survivorToken = newManageToken()
  writeFileSync(stateFile, JSON.stringify({ id, manageToken, survivorToken }), { mode: 0o600 })
  const publicInvite = await call(`/invitations/${id}`)
  assert.equal(publicInvite.status, 200)
  assert.equal(publicInvite.value.manageToken, undefined)
  assert.equal(publicInvite.value.manageHash, undefined)
  assert.equal((await call(`/invitations/${id}/participants`, 'GET', firstToken)).status, 403)
  assert.equal((await call(`/invitations/${id}/participant`, 'POST', firstToken, { ...data('部署验证B'), consent: false })).status, 403)
  const participants = await Promise.all([call(`/invitations/${id}/participant`, 'POST', firstToken, data('部署验证B')), call(`/invitations/${id}/participant`, 'POST', survivorToken, data('部署验证C'))])
  assert.ok(participants.every(response => response.status === 200), JSON.stringify(participants.map(r => r.value)))
  assert.equal((await call(`/invitations/${id}/participant`, 'POST', firstToken, data('部署验证B'))).value.relationshipId, participants[0]!.value.relationshipId)
  assert.equal((await call(`/invitations/${id}/participants`, 'GET', manageToken)).value.length, 2)
  assert.equal((await call(`/invitations/${id}/close`, 'POST', manageToken)).status, 200)
  assert.equal((await call(`/invitations/${id}/participant`, 'POST', newManageToken(), data('部署验证D'))).status, 410)
  assert.equal((await call(`/invitations/${id}/participant`, 'DELETE', firstToken)).status, 200)
  assert.equal((await call(`/invitations/${id}/participants`, 'GET', manageToken)).value.length, 1)
  assert.equal((await call(`/invitations/${id}/participant`, 'GET', firstToken)).value.removal, 'withdrawn')
  console.log('PASS live A→B/C→A: consent, private owner list, multi-participant concurrency, duplicate identity, close, withdrawal, list sync')
}
