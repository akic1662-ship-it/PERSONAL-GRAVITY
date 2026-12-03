import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { resolve } from 'node:path'
import { FileShareStore } from './shareStore'

const PORT = Number(process.env.SHARE_PORT || 8787)
const HOST = process.env.SHARE_HOST || '127.0.0.1'
const DATA_PATH = resolve(process.cwd(), process.env.SHARE_STORE_PATH || 'server/data/shares.json')
const MAX_BODY_BYTES = 32 * 1024 // 32 KB ceiling

const store = new FileShareStore(DATA_PATH)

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
        req.destroy()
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

export function createShareHttpServer(shareStore: FileShareStore = store) {
  return createServer(async (req, res) => {
    const method = req.method || 'GET'
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`)
    const path = url.pathname

    try {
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
  })
}

const isDirectRun =
  process.argv[1] &&
  (process.argv[1].endsWith('shareServer.ts') || process.argv[2]?.endsWith('shareServer.ts'))

if (isDirectRun) {
  const server = createShareHttpServer(store)
  server.listen(PORT, HOST, () => {
    console.log(`[personal-gravity-share-api] listening on http://${HOST}:${PORT} (store: ${DATA_PATH})`)
  })
}
