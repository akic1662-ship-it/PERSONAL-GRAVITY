import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { request } from 'node:https'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PAIR_VERSIONS, calculateRelationship, type PairSnapshot } from '../src/engine/profile/pairing'

const sandbox = mkdtempSync(join(tmpdir(), 'pg-pair-release-'))
const live = join(sandbox, 'live')
mkdirSync(live)
const keys = {
  cert: join(sandbox, 'cert.pem'),
  key: join(sandbox, 'key.pem'),
}
const origin = 'https://akic1662-ship-it.github.io'
const secrets: string[] = []
const capturedLogs: string[] = []
const freshToken = () => {
  const value = randomBytes(32).toString('base64url')
  secrets.push(value)
  return value
}

async function start(data: string, limit = 180) {
  const proc = spawn(process.execPath, ['dist-server/shareServer.js'], {
    env: {
      ...process.env, NODE_ENV: 'production', SHARE_HOST: '127.0.0.1', SHARE_PORT: '0',
      SHARE_TLS_CERT_FILE: keys.cert, SHARE_TLS_KEY_FILE: keys.key, PAIRING_WEB_ORIGIN: origin,
      SHARE_STORE_PATH: join(data, 'shares.json'), PAIRING_STORE_PATH: join(data, 'pairing.json'),
      PAIRING_REMOVALS_PATH: join(data, 'pairing.json.removals'),
      SHARE_RATE_LIMIT: String(limit), SHARE_GLOBAL_RATE_LIMIT: '2000',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  const logs: string[] = []
  proc.stdout.on('data', (chunk) => logs.push(String(chunk)))
  proc.stderr.on('data', (chunk) => logs.push(String(chunk)))
  const port = await new Promise<number>((resolve, reject) => {
    const timeout = setTimeout(() => {
      proc.kill()
      reject(new Error('HTTPS API did not start'))
    }, 8000)
    proc.once('exit', (code) => {
      clearTimeout(timeout)
      reject(new Error(`API exited: ${code}; ${logs.join('')}`))
    })
    proc.stdout.on('data', () => {
      const match = logs.join('').match(/https:\/\/127\.0\.0\.1:(\d+)/)
      if (match?.[1]) {
        clearTimeout(timeout)
        resolve(Number(match[1]))
      }
    })
  })
  return {
    port,
    stop: async () => {
      const done = once(proc, 'exit')
      proc.kill('SIGTERM')
      await done
      capturedLogs.push(logs.join(''))
    },
  }
}

const distribution = { AU: 27, CO: 3, MA: 10, SE: 12, EX: 23, RE: 5, CT: 20 }
const a: PairSnapshot = { ...PAIR_VERSIONS, distribution, ideal: 'CO', priority: 'EX', protection: 'SE', actual: 'MA' }
const b: PairSnapshot = {
  ...PAIR_VERSIONS, distribution: { ...distribution, AU: 3, CO: 27 },
  ideal: 'EX', priority: 'CO', protection: 'CO', actual: 'CO',
}
const data = (nickname: string) => ({ nickname, snapshot: b, relationship: calculateRelationship(a, b), consent: true })

let api: Awaited<ReturnType<typeof start>> | undefined
try {
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', keys.key, '-out', keys.cert,
    '-days', '1', '-subj', '/CN=localhost', '-addext', 'subjectAltName=IP:127.0.0.1'], { stdio: 'ignore' })
  const ca = readFileSync(keys.cert)
  const call = (path: string, options: { method?: string; token?: string; data?: unknown; origin?: string; ip?: string } = {}) =>
    new Promise<{ status: number; body: any; headers: import('node:http').IncomingHttpHeaders }>((resolve, reject) => {
      const headers: Record<string, string> = {}
      if (options.token) headers.Authorization = `Bearer ${options.token}`
      if (options.origin) headers.Origin = options.origin
      const body = options.data === undefined ? undefined : JSON.stringify(options.data)
      if (body) headers['Content-Type'] = 'application/json'
      if (options.ip) headers['X-Forwarded-For'] = options.ip
      const req = request({ hostname: '127.0.0.1', port: api!.port, method: options.method ?? 'GET',
        path: '/api' + path, ca, headers }, (res) => {
        let text = ''
        res.on('data', chunk => { text += chunk })
        res.on('end', () => resolve({ status: res.statusCode!, body: text ? JSON.parse(text) : null, headers: res.headers }))
      })
      req.setTimeout(8000, () => req.destroy(new Error('request timed out')))
      req.on('error', reject)
      req.end(body)
    })
  api = await start(live)
  const preflight = await call('/invitations', { method: 'OPTIONS', origin })
  assert.equal(preflight.status, 204)
  assert.equal(preflight.headers['access-control-allow-origin'], origin)
  assert.match(String(preflight.headers['access-control-allow-headers']), /Authorization/)
  const rejected = await call('/invitations', { method: 'OPTIONS', origin: 'https://different.example' })
  assert.equal(rejected.status, 403)
  assert.equal(rejected.headers['access-control-allow-origin'], undefined)
  const created = await call('/invitations', { method: 'POST', origin, data: { nickname: 'Owner', snapshot: a } })
  assert.equal(created.status, 201)
  const { invitation, manageToken } = created.body
  secrets.push(manageToken)
  const i = '/invitations/' + invitation.invitationId
  const guest = i + '/participant'
  const list = i + '/participants'
  const published = await call(i)
  assert.deepEqual(Object.keys(published.body).sort(), ['accepting', 'invitationId', 'nickname', 'snapshot'])
  assert.equal((await call(list)).status, 401)
  assert.equal((await call(list, { token: invitation.invitationId })).status, 401)
  assert.equal((await call(guest, { token: manageToken, method: 'DELETE' })).status, 403)
  assert.equal((await call(guest, { token: manageToken, method: 'POST', data: data('Invalid A') })).status, 403)

  const participants = Array.from({ length: 24 }, freshToken)
  const post = (token: string, name: string) => call(guest, { method: 'POST', token, data: data(name) })
  const parallel = await Promise.all(participants.flatMap((token, index) => [
    post(token, 'Guest ' + index), post(token, 'Guest ' + index),
  ]))
  assert.equal(parallel.length, 48)
  assert.ok(parallel.every(item => item.status === 200))
  const ids = parallel.map(item => item.body.relationshipId as string)
  assert.equal(new Set(ids).size, 24)
  assert.ok(participants.every((_, index) => ids[2 * index] === ids[2 * index + 1]))
  assert.equal((await call(list, { token: participants[0] })).status, 403)
  assert.equal((await call(i + '/close', { method: 'POST', token: participants[0] })).status, 403)
  assert.equal((await call(list + '/' + ids[2], { method: 'DELETE', token: participants[0] })).status, 403)
  assert.equal((await call(guest, { method: 'DELETE', token: freshToken() })).status, 404)
  assert.equal((await call(guest, { token: participants[0] })).body.connection.relationshipId, ids[0])
  assert.equal((await call(list, { token: manageToken })).body.length, 24)
  console.log('PASS HTTPS, exact CORS, capability isolation, and 48 parallel submissions / 24 unique participants')

  const outdated = execFileSync('python3', ['deploy/pairing_backup.py', 'backup', live, join(sandbox, 'backups')], { encoding: 'utf8' }).trim()
  assert.equal((await call(i + '/close', { method: 'POST', token: manageToken })).status, 200)
  assert.equal((await post(freshToken(), 'Closed')).status, 410)
  assert.equal((await call(guest, { method: 'DELETE', token: participants[0] })).status, 200)
  assert.equal((await call(guest, { method: 'DELETE', token: participants[0] })).status, 200)
  assert.deepEqual((await call(guest, { token: participants[0] })).body, { connection: null, removal: 'withdrawn' })
  assert.equal((await post(participants[0]!, 'Replay')).status, 410)
  assert.equal((await call(list + '/' + ids[2], { method: 'DELETE', token: manageToken })).status, 200)
  assert.deepEqual((await call(guest, { token: participants[1] })).body, { connection: null, removal: 'removed' })
  assert.equal((await call(list, { token: manageToken })).body.length, 22)
  const persisted = readFileSync(join(live, 'pairing.json'), 'utf8')
  assert.ok(!persisted.includes('"nickname":"Guest 0"') && !persisted.includes('"nickname":"Guest 1"'))
  assert.ok(!persisted.includes(ids[0]!) && secrets.every(value => !persisted.includes(value)))
  await api.stop()
  api = undefined
  api = await start(live)
  assert.equal((await call(i)).body.accepting, false)
  assert.equal((await call(list, { token: manageToken })).body.length, 22)
  assert.deepEqual((await call(guest, { token: participants[0] })).body, { connection: null, removal: 'withdrawn' })
  console.log('PASS owner delete, guest withdrawal after close, idempotent revocation, and full process restart')
  await api.stop()
  api = undefined

  const restored = join(sandbox, 'restored')
  const ledger = join(live, 'pairing.json.removals')
  execFileSync('python3', ['deploy/pairing_backup.py', 'restore', outdated, restored, ledger])
  assert.throws(() => execFileSync('python3', ['deploy/pairing_backup.py', 'restore', outdated, restored, ledger], { stdio: 'ignore' }))
  assert.throws(() => execFileSync('python3', ['deploy/pairing_backup.py', 'restore', outdated, join(sandbox, 'invalid'), ledger + '.missing'], { stdio: 'ignore' }))
  const recovered = readFileSync(join(restored, 'pairing.json'), 'utf8')
  assert.ok(!recovered.includes(ids[0]!) && !recovered.includes(ids[2]!))
  api = await start(restored, 8)
  assert.equal((await call(i)).body.accepting, false)
  assert.equal((await call(list, { token: manageToken })).body.length, 22)
  assert.equal((await call(guest, { token: participants[0] })).body.removal, 'withdrawn')
  // Eighth request succeeds, ninth returns 429 even with spoofed forwarding headers.
  for (let n = 0; n < 5; n++) assert.equal((await call('/health', { ip: '192.0.2.' + n })).status, 200)
  const rate = await call('/health', { ip: '192.0.2.200' })
  assert.equal(rate.status, 429)
  assert.ok(Number(rate.headers['retry-after']) > 0)
  await api.stop()
  api = undefined
  assert.ok(secrets.every(value => capturedLogs.every(text => !text.includes(value))))
  console.log('PASS backup recovery on an empty volume, revocation reconciliation, refusal to overwrite, rate limit, and Bearer-free logs')
} finally {
  if (api) await api.stop()
  rmSync(sandbox, { recursive: true, force: true })
}
