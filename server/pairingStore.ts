import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { isDeepStrictEqual } from 'node:util'
import { dirname } from 'node:path'
import { PULLS as GRAVITY_ORDER, type Pull as GravityId } from '../src/data/psychology/model'
import { calculateRelationship, compatiblePair, type Connection, type Invitation, type PairSnapshot, type ParticipantRemoval, type ParticipantState } from '../src/engine/profile/pairing'

export class PairingError extends Error {
  constructor(readonly status: number, message: string) { super(message) }
}

type Row = { participantHash: string; connection: Connection | null; removal?: ParticipantRemoval }
export type RemovalLedger = Record<string, ParticipantRemoval>
export type StoredInvitation = Invitation & { manageHash: string; participants: Row[] }
const id = () => randomBytes(18).toString('base64url')
const hash = (value: string) => createHash('sha256').update(value).digest('hex')
export const newManageToken = () => randomBytes(32).toString('base64url')
const tokenPattern = /^[\w-]{43}$/

function requireToken(value: unknown): string {
  if (typeof value !== 'string' || !tokenPattern.test(value)) throw new PairingError(401, '缺少有效的本机凭证。')
  return value
}

function exactObject(value: unknown, keys: readonly string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).length !== keys.length || !keys.every((key) => Object.hasOwn(value, key))) {
    throw new PairingError(400, '画像字段无效。')
  }
  return value as Record<string, unknown>
}

export function readPairSnapshot(raw: unknown): PairSnapshot {
  const r = exactObject(raw, ['schema', 'pairingVersion', 'questionBankVersion', 'scoringVersion', 'portraitVersion', 'distribution', 'ideal', 'actual', 'priority', 'protection'])
  const distribution = exactObject(r.distribution, GRAVITY_ORDER)
  const out = {} as Record<GravityId, number>
  for (const key of GRAVITY_ORDER) {
    const n = distribution[key]
    if (typeof n !== 'number' || !Number.isFinite(n) || n < 0 || n > 100) throw new PairingError(400, '七维分数无效。')
    out[key] = n
  }
  if (Math.abs(Object.values(out).reduce((a, b) => a + b, 0) - 100) > 0.000001) throw new PairingError(400, '七维分数合计应为 100。')
  function pull(value: unknown): GravityId {
    if (!GRAVITY_ORDER.includes(value as GravityId)) throw new PairingError(400, '引力信号无效。')
    return value as GravityId
  }
  if (typeof r.questionBankVersion !== 'string' || typeof r.scoringVersion !== 'string' || typeof r.portraitVersion !== 'string') {
    throw new PairingError(400, '版本字段无效。')
  }
  const snapshot: PairSnapshot = {
    schema: typeof r.schema === 'string' ? r.schema : '', pairingVersion: typeof r.pairingVersion === 'string' ? r.pairingVersion : '',
    questionBankVersion: r.questionBankVersion, scoringVersion: r.scoringVersion,
    portraitVersion: r.portraitVersion, distribution: out,
    ideal: pull(r.ideal), priority: pull(r.priority), protection: pull(r.protection),
    actual: r.actual === null ? null : pull(r.actual),
  }
  if (!compatiblePair(snapshot, snapshot)) throw new PairingError(409, '题库、评分或画像版本不兼容，暂时无法配对。')
  return snapshot
}

function nickname(value: unknown): string {
  if (typeof value !== 'string' || !value.trim() || [...value.trim()].length > 24 || /[\p{Cc}\p{Cf}]/u.test(value)) {
    throw new PairingError(400, '昵称须为 1–24 个字符。')
  }
  return value.trim()
}

function persistJson(path: string, data: unknown): void {
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
  const temporary = `${path}.${id()}.tmp`
  try {
    const fd = openSync(temporary, 'wx', 0o600)
    try {
      writeFileSync(fd, JSON.stringify(data))
      fsyncSync(fd)
    } finally { closeSync(fd) }
    renameSync(temporary, path)
    const dir = openSync(dirname(path), 'r')
    try { fsyncSync(dir) } finally { closeSync(dir) }
  } finally { rmSync(temporary, { force: true }) }
}

export interface PairingPersistence {
  read(): StoredInvitation[]
  ledger(): RemovalLedger
  write(rows: StoredInvitation[]): void
  writeLedger(ledger: RemovalLedger): void
}

export class PairingStore {
  constructor(private readonly path: string, private readonly ledgerPath = `${path}.removals`, private readonly persistence?: PairingPersistence) {}

  private ledger(): RemovalLedger {
    return this.persistence ? this.persistence.ledger() : existsSync(this.ledgerPath) ? JSON.parse(readFileSync(this.ledgerPath, 'utf8')) : {}
  }

  private read(): StoredInvitation[] {
    const rows: StoredInvitation[] = this.persistence ? this.persistence.read() : existsSync(this.path) ? JSON.parse(readFileSync(this.path, 'utf8')) : []
    const removed = this.ledger()
    for (const invite of rows) {
      for (const row of invite.participants) {
        const removal = removed[`${invite.invitationId}:${row.participantHash}`]
        if (removal) {
          row.connection = null
          row.removal = removal
        }
      }
    }
    return rows.filter(invite => compatiblePair(invite.snapshot, invite.snapshot) && !removed[`${invite.invitationId}:*`])
  }

  private write(rows: StoredInvitation[]): void {
    if (this.persistence) this.persistence.write(rows)
    else persistJson(this.path, rows)
  }

  private writeLedger(ledger: RemovalLedger): void {
    if (this.persistence) this.persistence.writeLedger(ledger)
    else persistJson(this.ledgerPath, ledger)
  }

  private erase(rows: StoredInvitation[], invite: StoredInvitation, row: Row, removal: ParticipantRemoval): void {
    const ledger = this.ledger()
    ledger[`${invite.invitationId}:${row.participantHash}`] = row.removal ?? removal
    // Commit denial first so replay or recovery cannot expose an older copy.
    this.writeLedger(ledger)
    row.removal = ledger[`${invite.invitationId}:${row.participantHash}`]
    row.connection = null
    this.write(rows)
  }

  private visible(invite: StoredInvitation, connection: Connection): Connection {
    if (connection.relationship.modelVersion === '4.0') return connection
    // Legacy records keep their ID, timestamp and persisted fields.
    return { ...connection, relationship: calculateRelationship(invite.snapshot, connection.snapshot) }
  }

  private find(invitationId: string) {
    const rows = this.read()
    const invite = rows.find((item) => item.invitationId === invitationId)
    if (!invite) throw new PairingError(404, '找不到邀请。')
    return { rows, invite }
  }

  private public(invite: StoredInvitation): Invitation {
    const { invitationId, nickname, snapshot, accepting } = invite
    return { invitationId, nickname, snapshot, accepting }
  }

  private authorized(invitationId: string, token: string) {
    const expected = hash(requireToken(token))
    const result = this.find(invitationId)
    if (!timingSafeEqual(Buffer.from(expected), Buffer.from(result.invite.manageHash))) {
      throw new PairingError(403, '没有这份邀请的管理权限。')
    }
    return result
  }

  revokeInvitation(invitationId:string,token:string):void {
    const {rows,invite}=this.authorized(invitationId,token)
    const ledger=this.ledger()
    ledger[`${invitationId}:*`]='withdrawn'
    this.writeLedger(ledger)
    this.write(rows.filter(row=>row.invitationId!==invite.invitationId))
  }

  create(input: unknown) {
    const { nickname: name, snapshot: raw } = exactObject(input, ['nickname', 'snapshot'])
    const manageToken = newManageToken()
    const invite: StoredInvitation = {
      invitationId: id(), nickname: nickname(name), snapshot: readPairSnapshot(raw),
      accepting: true, manageHash: hash(manageToken), participants: [],
    }
    this.write([...this.read(), invite])
    return { invitation: this.public(invite), manageToken }
  }

  get(invitationId: string) {
    return this.public(this.find(invitationId).invite)
  }

  register(invitationId: string, token: string, input: unknown): Connection {
    const { nickname: name, snapshot: raw, consent, relationship } = exactObject(input, ['nickname', 'snapshot', 'consent', 'relationship'])
    if (consent !== true) throw new PairingError(403, '参与者必须主动同意配对。')
    const participantHash = hash(requireToken(token))
    const { rows, invite } = this.find(invitationId)
    if (participantHash === invite.manageHash) throw new PairingError(403, '管理凭证不可用于参加自己的邀请。')
    if (this.ledger()[`${invitationId}:${participantHash}`]) throw new PairingError(410, '这份配对记录已撤销或删除。')
    const previous = invite.participants.find((row) => row.participantHash === participantHash)
    if (previous) {
      if (previous.connection) return this.visible(invite, previous.connection)
      throw new PairingError(410, '这份配对记录已删除。')
    }
    if (!invite.accepting) throw new PairingError(410, '这份邀请已停止接受新参与者。')
    const snapshot = readPairSnapshot(raw)
    const expected = calculateRelationship(invite.snapshot, snapshot)
    // Verify the deterministic client result. Persist only the canonical fields.
    if (!isDeepStrictEqual(relationship, expected)) throw new PairingError(400, '双人结果未通过校验。')
    const connection = { relationshipId: `PG-R-${id()}`, nickname: nickname(name),
      snapshot, relationship: expected, completedAt: new Date().toISOString() }
    invite.participants.push({ participantHash, connection })
    this.write(rows)
    return connection
  }

  private participantAccess(invitationId: string, token: string) {
    const participantHash = hash(requireToken(token))
    const { rows, invite } = this.find(invitationId)
    if (participantHash === invite.manageHash) throw new PairingError(403, '管理凭证不可作为参与者凭证。')
    const row = invite.participants.find((item) => item.participantHash === participantHash)
    return { rows, invite, row }
  }

  participant(invitationId: string, token: string): ParticipantState {
    const { invite, row } = this.participantAccess(invitationId, token)
    if (!row) return { connection: null, removal: this.ledger()[`${invitationId}:${hash(token)}`] ?? null }
    return row.connection
      ? { connection: this.visible(invite, row.connection), removal: null }
      : { connection: null, removal: row.removal ?? 'removed' }
  }

  withdraw(invitationId: string, token: string): void {
    const { rows, invite, row } = this.participantAccess(invitationId, token)
    if (!row) throw new PairingError(404, '找不到本机参与记录。')
    this.erase(rows, invite, row, 'withdrawn')
  }

  list(invitationId: string, token: string): Connection[] {
    const { invite } = this.authorized(invitationId, token)
    return invite.participants.flatMap(({ connection }) => connection ? [this.visible(invite, connection)] : [])
  }

  close(invitationId: string, token: string): Invitation {
    const { rows, invite } = this.authorized(invitationId, token)
    invite.accepting = false
    this.write(rows)
    return this.public(invite)
  }

  remove(invitationId: string, token: string, relationshipId: string): void {
    const { rows, invite } = this.authorized(invitationId, token)
    const row = invite.participants.find(({ connection }) => connection?.relationshipId === relationshipId)
    if (!row) throw new PairingError(404, '找不到配对记录。')
    this.erase(rows, invite, row, 'removed')
  }
}
