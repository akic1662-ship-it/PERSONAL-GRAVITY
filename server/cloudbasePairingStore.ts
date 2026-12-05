import cloudbase from '@cloudbase/node-sdk'
import { PairingError, PairingStore, type PairingPersistence, type RemovalLedger, type StoredInvitation } from './pairingStore'

export type PairingDocument = { rows: StoredInvitation[]; removals: RemovalLedger }
export interface PairingRepository {
  read(id: string): Promise<{ revision: number; payload: PairingDocument } | null>
  compareAndSwap(id: string, revision: number, payload: PairingDocument): Promise<boolean>
}
export type PairingApi = { [K in 'create' | 'get' | 'register' | 'participant' | 'withdraw' | 'list' | 'close' | 'remove' | 'revokeInvitation']:
  (...args: Parameters<PairingStore[K]>) => ReturnType<PairingStore[K]> | Promise<ReturnType<PairingStore[K]>> }

// Reuse the audited capability checks and canonical relationship validation.
// Every operation gets isolated state; failed optimistic writes are re-evaluated
// against the latest committed invitation, including close/revocation tombstones.
export class CloudbasePairingStore implements PairingApi {
  constructor(private readonly repository: PairingRepository) {}

  private async execute<K extends keyof PairingApi>(method: K, args: Parameters<PairingStore[K]>, id?: string): Promise<ReturnType<PairingStore[K]>> {
    for (let attempt = 0; attempt < 64; attempt++) {
      const current = id ? await this.repository.read(id) : null
      let payload: PairingDocument = structuredClone(current?.payload ?? { rows: [], removals: {} })
      let dirty = false
      const persistence: PairingPersistence = {
        read: () => payload.rows, ledger: () => payload.removals,
        write: rows => { payload.rows = rows; dirty = true },
        writeLedger: removals => { payload.removals = removals; dirty = true },
      }
      const store = new PairingStore('', '', persistence)
      const operation = store[method] as (...values: Parameters<PairingStore[K]>) => ReturnType<PairingStore[K]>
      const result = operation.apply(store, args)
      if (!dirty) return result
      const recordId = id ?? payload.rows[0]!.invitationId
      if (await this.repository.compareAndSwap(recordId, current?.revision ?? 0, payload)) return result
    }
    throw new PairingError(503, '参与者较多，请稍后重试；本次记录尚未保存。')
  }
  create(...args: Parameters<PairingStore['create']>) { return this.execute('create', args) }
  get(...args: Parameters<PairingStore['get']>) { return this.execute('get', args, args[0]) }
  register(...args: Parameters<PairingStore['register']>) { return this.execute('register', args, args[0]) }
  participant(...args: Parameters<PairingStore['participant']>) { return this.execute('participant', args, args[0]) }
  withdraw(...args: Parameters<PairingStore['withdraw']>) { return this.execute('withdraw', args, args[0]) }
  list(...args: Parameters<PairingStore['list']>) { return this.execute('list', args, args[0]) }
  close(...args: Parameters<PairingStore['close']>) { return this.execute('close', args, args[0]) }
  remove(...args: Parameters<PairingStore['remove']>) { return this.execute('remove', args, args[0]) }
  revokeInvitation(...args: Parameters<PairingStore['revokeInvitation']>) { return this.execute('revokeInvitation', args, args[0]) }
}

export function createCloudbasePairingStore(): CloudbasePairingStore {
  if (!process.env.TCB_ENV || !process.env.CLOUDBASE_APIKEY) throw new Error('CloudBase runtime credentials are required.')
  const db = cloudbase.init({ env: process.env.TCB_ENV }).rdb()
  return new CloudbasePairingStore({
    async read(id) {
      const { data, error } = await db.from('pg_pairing_invitations').select('revision,payload').eq('id', id).limit(1)
      if (error) throw new Error('CloudBase pairing read failed.')
      return data?.[0] ?? null
    },
    async compareAndSwap(id, revision, payload) {
      const { data, error } = await db.rpc('pg_pairing_cas', { record_id: id, expected_revision: revision, next_payload: payload })
      if (error) throw new Error('CloudBase pairing write failed.')
      return data === true
    },
  })
}
