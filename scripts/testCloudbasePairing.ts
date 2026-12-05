import assert from 'node:assert/strict'
import { CloudbasePairingStore, type PairingDocument, type PairingRepository } from '../server/cloudbasePairingStore'
import { newManageToken, PairingError } from '../server/pairingStore'
import { PAIR_VERSIONS, calculateRelationship, type PairSnapshot } from '../src/engine/profile/pairing'

const records = new Map<string, { revision: number; payload: PairingDocument }>()
let conflicts = 0
const repository: PairingRepository = {
  async read(id) { return structuredClone(records.get(id) ?? null) },
  async compareAndSwap(id, revision, payload) {
    await new Promise(resolve => setTimeout(resolve, 1))
    if ((records.get(id)?.revision ?? 0) !== revision) { conflicts++; return false }
    records.set(id, { revision: revision + 1, payload: structuredClone(payload) })
    return true
  },
}
const a: PairSnapshot = { ...PAIR_VERSIONS, distribution: { AU: 30, CO: 20, MA: 10, SE: 10, EX: 10, RE: 10, CT: 10 }, ideal: 'EX', protection: 'SE', priority: 'AU', actual: 'MA' }
const b: PairSnapshot = { ...a, ideal: 'CO' }
const data = { nickname: '参与者', snapshot: b, consent: true, relationship: calculateRelationship(a, b) }
const store = new CloudbasePairingStore(repository)
const owner = await store.create({ nickname: '邀请者', snapshot: a })
const id = owner.invitation.invitationId
const tokens = Array.from({ length: 24 }, newManageToken)
const completed = await Promise.all(tokens.flatMap(token => [store.register(id, token, data), store.register(id, token, data)]))
assert.equal(new Set(completed.map(row => row.relationshipId)).size, 24)
assert.equal((await store.list(id, owner.manageToken)).length, 24)
assert.ok(conflicts > 0)
const restarted = new CloudbasePairingStore(repository)
assert.equal((await restarted.list(id, owner.manageToken)).length, 24)
await assert.rejects(store.list(id, tokens[0]!), (e: unknown) => e instanceof PairingError && e.status === 403)
await assert.rejects(store.register(id, owner.manageToken, data), (e: unknown) => e instanceof PairingError && e.status === 403)
await store.close(id, owner.manageToken)
await assert.rejects(store.register(id, newManageToken(), data), (e: unknown) => e instanceof PairingError && e.status === 410)
await store.withdraw(id, tokens[0]!)
assert.equal((await restarted.list(id, owner.manageToken)).length, 23)
assert.equal((await restarted.participant(id, tokens[0]!)).removal, 'withdrawn')
assert.equal(records.get(id)!.payload.rows[0]!.participants.filter(row => row.connection).length, 23)
const second = completed.find(row => row.relationshipId !== completed[0]!.relationshipId)!
await store.remove(id, owner.manageToken, second.relationshipId)
assert.equal((await store.list(id, owner.manageToken)).length, 22)
await store.revokeInvitation(id, owner.manageToken)
assert.deepEqual(records.get(id)!.payload.rows, [])
await assert.rejects(restarted.get(id), (e: unknown) => e instanceof PairingError && e.status === 404)
console.log('PASS CloudBase optimistic concurrency: 48 submissions / 24 participants; credentials, restart, close, withdrawal, deletion, revocation')

// Exercise the HTTP boundary with a genuinely asynchronous store, not a sync mock.
const { createShareHttpServer } = await import('../server/shareServer')
const originalOrigin = process.env.PAIRING_WEB_ORIGIN
const originalExtraOrigins = process.env.PAIRING_ADDITIONAL_WEB_ORIGINS
process.env.PAIRING_WEB_ORIGIN = 'https://personal-gravity-weld.vercel.app'
process.env.PAIRING_ADDITIONAL_WEB_ORIGINS = 'https://eniaui-d3gnq236m526c2046-1308309903.tcloudbaseapp.com'
const httpStore = new CloudbasePairingStore(repository)
const api = createShareHttpServer(httpStore)
await new Promise<void>(resolve => api.listen(0, '127.0.0.1', resolve))
try {
  const address = api.address() as import('node:net').AddressInfo
  const root = `http://127.0.0.1:${address.port}/api/invitations`
  const createdResponse = await fetch(root, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nickname: 'HTTP邀请者', snapshot: a }) })
  assert.equal(createdResponse.status, 201)
  const owned = await createdResponse.json() as { invitation: { invitationId: string }; manageToken: string }
  assert.ok(owned.invitation.invitationId)
  const read = await fetch(`${root}/${owned.invitation.invitationId}/participants`, { headers: { Authorization: `Bearer ${owned.manageToken}` } })
  assert.deepEqual(await read.json(), [])
  const forbidden = await fetch(`${root}/${owned.invitation.invitationId}/participants`, { headers: { Authorization: `Bearer ${newManageToken()}` } })
  assert.equal(forbidden.status, 403)
  for (const origin of [process.env.PAIRING_WEB_ORIGIN, process.env.PAIRING_ADDITIONAL_WEB_ORIGINS]) {
    const response = await fetch(root, { method: 'OPTIONS', headers: { Origin: origin! } })
    assert.equal(response.status, 204)
    assert.equal(response.headers.get('access-control-allow-origin'), origin)
  }
  const badOrigin = await fetch(root, { method: 'OPTIONS', headers: { Origin: 'https://personal-gravity-weld.vercel.app.evil.example' } })
  assert.equal(badOrigin.status, 403)
  assert.equal(badOrigin.headers.get('access-control-allow-origin'), null)
  console.log('PASS async API authorization and two exact CORS origins; lookalike origin denied')
} finally {
  if (originalOrigin === undefined) delete process.env.PAIRING_WEB_ORIGIN; else process.env.PAIRING_WEB_ORIGIN = originalOrigin
  if (originalExtraOrigins === undefined) delete process.env.PAIRING_ADDITIONAL_WEB_ORIGINS; else process.env.PAIRING_ADDITIONAL_WEB_ORIGINS = originalExtraOrigins
  api.closeAllConnections(); await new Promise<void>(resolve => api.close(() => resolve())) }
