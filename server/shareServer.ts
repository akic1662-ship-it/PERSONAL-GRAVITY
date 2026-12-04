import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { createServer as createHttpsServer } from 'node:https'
import { readFileSync } from 'node:fs'
import { isAbsolute, resolve } from 'node:path'
import { PairingError, PairingStore } from './pairingStore'
import { FileShareStore } from './shareStore'

const PORT = Number(process.env.SHARE_PORT || 8787)
const HOST = process.env.SHARE_HOST || '127.0.0.1'
const DATA_PATH = resolve(process.cwd(), process.env.SHARE_STORE_PATH || 'server/data/shares.json')
const MAX_BODY_BYTES = 32 * 1024 // 32 KB ceiling

const store = new FileShareStore(DATA_PATH)
const PAIRING_PATH = resolve(process.cwd(), process.env.PAIRING_STORE_PATH || 'server/data/pairing.json')
const pairing = new PairingStore(PAIRING_PATH, process.env.PAIRING_REMOVALS_PATH)
const tlsCert = process.env.SHARE_TLS_CERT_FILE
const tlsKey = process.env.SHARE_TLS_KEY_FILE

function checkProductionConfiguration(): void {
  if (!tlsCert || !tlsKey) throw new Error('Production requires TLS certificate and private key files.')
  const origin = process.env.PAIRING_WEB_ORIGIN
  if (!origin || new URL(origin).protocol !== 'https:' || new URL(origin).origin !== origin) {
    throw new Error('Production requires a single exact HTTPS PAIRING_WEB_ORIGIN.')
  }
  const paths = ['SHARE_STORE_PATH', 'PAIRING_STORE_PATH', 'PAIRING_REMOVALS_PATH'].map((name) => process.env[name])
  if (paths.some((path) => !path || !isAbsolute(path)) || new Set(paths.map((path) => resolve(path ?? ''))).size !== paths.length) {
    throw new Error('Production requires separate absolute paths for the share store, pairing store and removal ledger.')
  }
}

function requestLimiter() {
  const limit = Number(process.env.SHARE_RATE_LIMIT || 180)
  const globalLimit = Number(process.env.SHARE_GLOBAL_RATE_LIMIT || 2400)
  if (!Number.isSafeInteger(limit) || limit < 1 || !Number.isSafeInteger(globalLimit) || globalLimit < limit) {
    throw new Error('Invalid API rate limits.')
  }
  let resetAt = 0
  let total = 0
  const addresses = new Map<string, number>()
  return (address: string): number => {
    const now = Date.now()
    if (now >= resetAt) {
      resetAt = now + 60_000
      total = 0
      addresses.clear()
    }
    const count = addresses.get(address) ?? 0
    if (total >= globalLimit || count >= limit) return Math.ceil((resetAt - now) / 1000)
    total += 1
    addresses.set(address, count + 1)
    return 0
  }
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  })
  res.end(payload)
}

function readJsonBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolveBody, rejectBody) => {
    let size = 0
    const chunks: Buffer[] = []
    req.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        rejectBody(new Error('PAYLOAD_TOO_LARGE'))
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8')
        resolveBody(text ? JSON.parse(text) : {})
      } catch {
        rejectBody(new Error('INVALID_JSON'))
      }
    })
    req.on('error', rejectBody)
  })
}

function extractBearerToken(req: IncomingMessage): string {
  const auth = req.headers.authorization || ''
  if (auth.startsWith('Bearer ')) {
    return auth.slice(7).trim()
  }
  return ''
}

export function createShareHttpServer(shareStore: FileShareStore = store, pairStore: PairingStore = pairing) {
  const limit = requestLimiter()
  async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
    try {
      const method = req.method || 'GET'
      const path = new URL(req.url || '/', 'http://request.invalid').pathname
      if (path.startsWith('/api/')) {
        const retry = limit(req.socket.remoteAddress ?? '')
        if (retry) {
          res.setHeader('Retry-After', retry)
          sendJson(res, 429, { error: '请求过于频繁，请稍后再试。' })
          return
        }
      }
      if (path === '/api/invitations' || path.startsWith('/api/invitations/')) {
        const origin = req.headers.origin
        const allowed = process.env.PAIRING_WEB_ORIGIN
        res.setHeader('Vary', 'Origin')
        if (origin && allowed && origin !== allowed) {
          sendJson(res, 403, { error: '此来源无权调用配对服务。' })
          return
        }
        if (origin && origin === allowed) {
          res.setHeader('Access-Control-Allow-Origin', origin)
          res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type')
          res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS')
        }
        if (method === 'OPTIONS') {
          res.writeHead(204).end()
          return
        }
        if (method === 'POST' && (path === '/api/invitations' || path.endsWith('/participant')) &&
            req.headers['content-type']?.split(';', 1)[0]?.trim().toLowerCase() !== 'application/json') {
          sendJson(res, 415, { error: '请求须使用 application/json。' })
          return
        }
        if (method === 'POST' && path === '/api/invitations') {
          sendJson(res, 201, pairStore.create(await readJsonBody(req)))
          return
        }
        const match = path.match(/^\/api\/invitations\/([\w-]{24})(?:\/(participant|participants|close)(?:\/(PG-R-[\w-]{24}))?)?$/)
        if (match) {
          const invitationId = match[1]!
          const route = match[2]
          const relationshipId = match[3]
          const token = extractBearerToken(req)
          if (method === 'GET' && !route) {
            sendJson(res, 200, pairStore.get(invitationId))
            return
          }
          if (route === 'participant' && !relationshipId) {
            if (method === 'GET') {
              sendJson(res, 200, pairStore.participant(invitationId, token))
              return
            }
            if (method === 'DELETE') {
              pairStore.withdraw(invitationId, token)
              sendJson(res, 200, { ok: true })
              return
            }
            if (method === 'POST') {
              sendJson(res, 200, pairStore.register(invitationId, token, await readJsonBody(req)))
              return
            }
          }
          if (route === 'participants') {
            if (method === 'GET' && !relationshipId) {
              sendJson(res, 200, pairStore.list(invitationId, token))
              return
            }
            if (method === 'DELETE' && relationshipId) {
              pairStore.remove(invitationId, token, relationshipId)
              sendJson(res, 200, { ok: true })
              return
            }
          }
          if (method === 'POST' && route === 'close' && !relationshipId) {
            sendJson(res, 200, pairStore.close(invitationId, token))
            return
          }
        }
        sendJson(res, 404, { error: 'ROUTE_NOT_FOUND' })
        return
      }

      // Health check
      if (method === 'GET' && path === '/api/health') {
        sendJson(res, 200, { ok: true, service: 'personal-gravity-share-api', version: '1.0' })
        return
      }

      // POST /api/shares — Create sanitized public share snapshot
      if (method === 'POST' && path === '/api/shares') {
        const body = (await readJsonBody(req)) as Record<string, unknown>
        const snapshot = body?.snapshot
        const created = shareStore.createShare(snapshot)
        sendJson(res, 201, created)
        return
      }

      // GET /api/shares/:shareId — Retrieve active public snapshot (410 if revoked, 404 if unknown)
      const getMatch = path.match(/^\/api\/shares\/([A-Za-z0-9_-]{12,64})$/)
      if (method === 'GET' && getMatch) {
        const shareId = getMatch[1]!
        const result = shareStore.getPublicShare(shareId)
        if (result.kind === 'not_found') {
          sendJson(res, 404, { error: 'SHARE_NOT_FOUND' })
          return
        }
        if (result.kind === 'revoked') {
          sendJson(res, 410, {
            error: 'SHARE_REVOKED',
            shareId: result.shareId,
            revokedAt: result.revokedAt,
          })
          return
        }
        sendJson(res, 200, result.record)
        return
      }

      // POST /api/shares/:shareId/revoke — Authenticated revocation via Bearer manageToken
      const revokeMatch = path.match(/^\/api\/shares\/([A-Za-z0-9_-]{12,64})\/revoke$/)
      if (method === 'POST' && revokeMatch) {
        const shareId = revokeMatch[1]!
        const bearer = extractBearerToken(req)
        if (!bearer) {
          sendJson(res, 401, { error: 'MISSING_MANAGE_TOKEN' })
          return
        }
        const revoked = shareStore.revokeShare(shareId, bearer)
        if (revoked.kind === 'not_found') {
          sendJson(res, 404, { error: 'SHARE_NOT_FOUND' })
          return
        }
        if (revoked.kind === 'unauthorized') {
          sendJson(res, 403, { error: 'INVALID_MANAGE_TOKEN' })
          return
        }
        sendJson(res, 200, revoked.record)
        return
      }

      sendJson(res, 404, { error: 'ROUTE_NOT_FOUND' })
    } catch (err) {
      if (err instanceof PairingError) {
        sendJson(res, err.status, { error: err.message })
        return
      }
      const msg = err instanceof Error ? err.message : 'INTERNAL_ERROR'
      if (msg === 'PAYLOAD_TOO_LARGE') {
        sendJson(res, 413, { error: 'PAYLOAD_TOO_LARGE' })
        return
      }
      if (msg === 'INVALID_JSON' || msg.includes('Forbidden private field') || msg.includes('Invalid')) {
        sendJson(res, 400, { error: 'INVALID_SHARE_PAYLOAD', detail: msg })
        return
      }
      sendJson(res, 500, { error: 'INTERNAL_ERROR' })
    }
  }
  const options = { requestTimeout: 15_000, headersTimeout: 10_000, keepAliveTimeout: 5_000 }
  return tlsCert && tlsKey
    ? createHttpsServer({ ...options, cert: readFileSync(tlsCert), key: readFileSync(tlsKey), minVersion: 'TLSv1.2' }, handler)
    : createServer(options, handler)
}

const isDirectRun =
  process.argv[1] &&
  (/shareServer\.(ts|js|mjs)$/.test(process.argv[1]) || process.argv[2]?.endsWith('shareServer.ts'))

if (isDirectRun) {
  if (process.env.NODE_ENV === 'production') checkProductionConfiguration()
  const server = createShareHttpServer(store)
  server.listen(PORT, HOST, () => {
    const address = server.address()
    const port = typeof address === 'object' && address ? address.port : PORT
    console.log(`[personal-gravity-share-api] listening on ${tlsCert && tlsKey ? 'https' : 'http'}://${HOST}:${port}`)
  })
}
