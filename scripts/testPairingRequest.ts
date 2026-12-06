import assert from 'node:assert/strict'
import { pairingRequest } from '../src/engine/profile/pairingRequest'

const originalFetch = globalThis.fetch
try {
  let signal: AbortSignal | null | undefined
  globalThis.fetch = async (_, init) => {
    signal = init?.signal
    return new Promise(() => {})
  }
  await assert.rejects(pairingRequest('/pending', {}, 15), /响应超时/)
  assert.equal(signal?.aborted, true)

  globalThis.fetch = async () => ({
    ok: true, json: () => new Promise(() => {}),
  }) as unknown as Response
  await assert.rejects(pairingRequest('/stalled-body', {}, 15), /响应超时/)

  globalThis.fetch = async () => { throw new TypeError('Network error') }
  await assert.rejects(pairingRequest('/offline', {}, 100), /暂时无法访问/)
  globalThis.fetch = async () => new Response(JSON.stringify({ error: '邀请已关闭' }), { status: 403 })
  await assert.rejects(pairingRequest('/closed', {}, 100), /邀请已关闭/)
  globalThis.fetch = async () => new Response('<html>Gateway error</html>', { status: 502 })
  await assert.rejects(pairingRequest('/gateway', {}, 100), /尚未连接配对服务/)

  // A new attempt must work after a deadline, using the caller's unchanged token.
  globalThis.fetch = async (_, init) => {
    assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer same-participant')
    assert.equal(init?.signal?.aborted, false)
    return new Response(JSON.stringify({ relationshipId: 'same-record' }))
  }
  assert.deepEqual(await pairingRequest('/retry', {
    headers: { Authorization: 'Bearer same-participant' },
  }, 100), { relationshipId: 'same-record' })
  console.log('PASS pairing request: headers/body deadlines, abort, network/API errors, retry')
} finally {
  globalThis.fetch = originalFetch
}
