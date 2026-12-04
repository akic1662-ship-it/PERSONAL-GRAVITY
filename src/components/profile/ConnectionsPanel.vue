<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import type { PortraitResult } from '../../types/portraitV3'
import PairResult from './PairResult.vue'
import PairUniverse from './PairUniverse.vue'
import { compatiblePair, toPairSnapshot, type Connection, type Invitation, type ParticipantRemoval } from '../../engine/profile/pairing'
import {
  closeInvitations, createOwnedInvitation, fetchInvitation, fetchOwnConnection, fetchParticipants,
  loadOwnedInvitation, pairingLink, participantToken, removeConnection, submitPairing, withdrawOwnConnection,
} from '../../engine/profile/pairingClient'
import { portraitCosmicIdV3 } from '../../engine/profile/universeBindingV3'

const props = defineProps<{ result: PortraitResult; incoming: Invitation | null }>()
const ownerKey = portraitCosmicIdV3(props.result)
const owned = ref(loadOwnedInvitation(ownerKey))
const incoming = ref(props.incoming)
const snapshot = computed(() => toPairSnapshot(props.result))
const ownerName = ref('')
const guestName = ref('')
const consent = ref(false)
const declined = ref(false)
const busy = ref(false)
const refreshing = ref(false)
const loadingGuest = ref(Boolean(props.incoming))
const status = ref('')
const error = ref('')
const records = ref<Connection[]>([])
const guestRecord = ref<Connection | null>(null)
const guestRemoval = ref<ParticipantRemoval | null>(null)
const selected = ref<string | null>(null)
const managedLink = computed(() => owned.value ? pairingLink(owned.value.invitation.invitationId) : '')
const ownInvite = computed(() => incoming.value?.invitationId === owned.value?.invitation.invitationId && incoming.value !== null)
const compatible = computed(() => incoming.value && compatiblePair(incoming.value.snapshot, snapshot.value))
const favoritesKey = 'pg_pairing_v1_favorites_' + ownerKey
const favorites = ref<string[]>([])
const favoritesOnly = ref(false)
const visibleRecords = computed(() => favoritesOnly.value
  ? records.value.filter(item => favorites.value.includes(item.relationshipId)) : records.value)
let timer = 0

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : '配对服务暂不可用。'
}

async function refresh() {
  const manager = owned.value
  if (!manager || refreshing.value || busy.value) return
  refreshing.value = true
  try {
    const [list, invitation] = await Promise.all([
      fetchParticipants(manager), fetchInvitation(manager.invitation.invitationId),
    ])
    records.value = list
    const remainingFavorites = favorites.value.filter((id) => list.some((record) => record.relationshipId === id))
    if (remainingFavorites.length !== favorites.value.length) saveFavorites(remainingFavorites)
    manager.invitation = invitation
    if (selected.value && !records.value.some(record => record.relationshipId === selected.value)) selected.value = null
  } catch (err) {
    error.value = errorMessage(err)
  } finally {
    refreshing.value = false
  }
}

async function action(task: () => Promise<void>) {
  if (busy.value || refreshing.value) return
  busy.value = true
  status.value = ''
  error.value = ''
  try { await task() }
  catch (err) { error.value = errorMessage(err) }
  finally { busy.value = false }
}

function create() {
  return action(async () => {
    owned.value = await createOwnedInvitation(ownerKey, ownerName.value, snapshot.value)
    status.value = '邀请链接已创建。请从本浏览器管理。'
  })
}

function pair() {
  return action(async () => {
    if (!consent.value || !incoming.value || !compatible.value || ownInvite.value) return
    guestRecord.value = await submitPairing(incoming.value, guestName.value, snapshot.value)
  })
}

function withdraw() {
  return action(async () => {
    if (!incoming.value || !guestRecord.value ||
        !window.confirm('撤销这次配对授权？云端的昵称、脱敏画像及配对结果将从你和邀请者的页面移除。')) return
    const id = incoming.value.invitationId
    const token = participantToken(id)
    if (!token) throw new Error('本机参与凭证不可用。')
    await withdrawOwnConnection(id, token)
    guestRecord.value = null
    guestRemoval.value = 'withdrawn'
    consent.value = false
  })
}

function stop() {
  return action(async () => {
    if (!owned.value || !window.confirm('停止接受新参与者？已完成的配对仍可查看。')) return
    owned.value.invitation = await closeInvitations(owned.value)
    status.value = '已停止接受新参与者。'
  })
}

function deleteRecord(record: Connection) {
  return action(async () => {
    if (!owned.value || !window.confirm('从这份邀请中删除该配对记录？')) return
    await removeConnection(owned.value, record.relationshipId)
    records.value = records.value.filter(item => item.relationshipId !== record.relationshipId)
    if (favorites.value.includes(record.relationshipId)) favorite(record.relationshipId)
    if (selected.value === record.relationshipId) selected.value = null
  })
}

function favorite(id: string) {
  saveFavorites(favorites.value.includes(id) ? favorites.value.filter(item => item !== id) : [...favorites.value, id])
}

function saveFavorites(next: string[]) {
  try {
    localStorage.setItem(favoritesKey, JSON.stringify(next))
    favorites.value = next
  } catch { error.value = '无法保存本机收藏。' }
}

async function copyLink() {
  try {
    await navigator.clipboard.writeText(managedLink.value)
    status.value = '已复制邀请链接。'
  } catch {
    status.value = '请选中下方地址栏的邀请链接并复制。'
  }
}

function foregroundRefresh() {
  if (!document.hidden) void refresh()
}

onMounted(async () => {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(favoritesKey) ?? '[]')
    if (Array.isArray(value)) favorites.value = value.filter((item): item is string => typeof item === 'string')
  } catch { /* Optional local favorites */ }
  void refresh()
  timer = window.setInterval(foregroundRefresh, 8000)
  document.addEventListener('visibilitychange', foregroundRefresh)
  if (!incoming.value || ownInvite.value) {
    loadingGuest.value = false
    return
  }
  const id = incoming.value.invitationId
  try {
    const token = participantToken(id)
    if (token) {
      const own = await fetchOwnConnection(id, token)
      guestRecord.value = own.connection
      guestRemoval.value = own.removal
    }
    if (!guestRecord.value) incoming.value = await fetchInvitation(id)
  } catch (err) {
    error.value = errorMessage(err)
  } finally {
    loadingGuest.value = false
  }
})

onBeforeUnmount(() => {
  window.clearInterval(timer)
  document.removeEventListener('visibilitychange', foregroundRefresh)
})
</script>

<template>
  <section id="cosmic-connections" class="connections">
    <template v-if="incoming">
      <h3>双人引力 · {{ incoming.nickname }} 的邀请</h3>
      <template v-if="guestRecord">
        <PairResult :key="guestRecord.relationshipId" :invitation="incoming" :connection="guestRecord" />
        <button type="button" :disabled="busy || refreshing" @click="withdraw">撤销配对授权</button>
      </template>
      <p v-else-if="guestRemoval" role="status">
        {{ guestRemoval === 'withdrawn' ? '已撤销配对授权。云端记录已移除，你的个人画像仍保存在本机。' : '邀请者已删除这份配对。你的个人画像仍保存在本机。' }}
      </p>
      <p v-else-if="loadingGuest" role="status">正在检查本机的配对记录…</p>
      <p v-else-if="ownInvite">这是你在本浏览器创建的邀请，可把链接发给其他人。</p>
      <p v-else-if="!compatible">题库、评分或画像版本不兼容，暂时无法配对。</p>
      <p v-else-if="!incoming.accepting">这份邀请已停止接受新参与者。</p>
      <p v-else-if="declined">已保留你的个人画像。你的脱敏数据未提交。</p>
      <form v-else class="connection-form" @submit.prevent="pair">
        <label>你的展示昵称<input v-model="guestName" required maxlength="24" autocomplete="off" /></label>
        <label class="pair-consent"><input v-model="consent" type="checkbox" /> 我同意提交昵称、七维分布及理想、优先、保护和近期投入方向，让邀请者查看双人结果。</label>
        <div class="connection-buttons">
          <button type="submit" :disabled="!consent || busy || !guestName.trim()">同意并生成双人画像</button>
          <button type="button" :disabled="busy" @click="declined = true; consent = false">只保留个人画像</button>
        </div>
      </form>
    </template>

    <h3>MY COSMIC CONNECTIONS · 我的引力联结</h3>
    <form v-if="!owned" class="connection-form" @submit.prevent="create">
      <label>邀请中显示的昵称<input v-model="ownerName" required maxlength="24" autocomplete="off" /></label>
      <p>拿到邀请链接的人可读取你的昵称、七维分布及理想、优先、保护和近期投入方向。</p>
      <button type="submit" :disabled="busy || !ownerName.trim()">创建专属邀请</button>
    </form>
    <template v-else>
      <p>{{ records.length }} 位参与者 · {{ owned.invitation.nickname }} · {{ owned.invitation.accepting ? '可接受新参与者' : '已关闭' }}</p>
      <label class="connection-form">邀请链接<input :value="managedLink" readonly @focus="($event.target as HTMLInputElement).select()" /></label>
      <div class="connection-buttons">
        <button type="button" @click="copyLink">复制邀请链接</button>
        <button type="button" :disabled="busy || refreshing" @click="refresh">刷新参与者</button>
        <button v-if="owned.invitation.accepting" type="button" :disabled="busy || refreshing" @click="stop">停止接受新参与者</button>
      </div>
      <label v-if="records.length"><input v-model="favoritesOnly" type="checkbox" /> 仅看本机收藏</label>
      <p v-if="favoritesOnly && !visibleRecords.length">本机还没有收藏的配对。</p>
      <article v-for="record in visibleRecords" :key="record.relationshipId" class="connection-row">
        <h4>{{ record.nickname }}</h4>
        <p><time :datetime="record.completedAt">{{ new Date(record.completedAt).toLocaleString() }}</time> · {{ record.relationship.type }} · {{ record.relationship.index }} / 100</p>
        <PairUniverse v-if="selected !== record.relationshipId" preview :invitation="owned.invitation" :connection="record" />
        <div class="connection-buttons">
          <button type="button" @click="selected = selected === record.relationshipId ? null : record.relationshipId">{{ selected === record.relationshipId ? '收起配对结果' : '查看完整配对' }}</button>
          <button type="button" @click="favorite(record.relationshipId)">{{ favorites.includes(record.relationshipId) ? '移除本机收藏' : '加入本机收藏' }}</button>
          <button type="button" :disabled="busy || refreshing" @click="deleteRecord(record)">删除配对记录</button>
        </div>
        <PairResult v-if="selected === record.relationshipId" :invitation="owned.invitation" :connection="record" />
      </article>
    </template>
    <p v-if="status" role="status">{{ status }}</p>
    <p v-if="error" role="alert">{{ error }}</p>
  </section>
</template>

<style scoped>
.connections,.connection-row,.connection-form { display:grid; gap:10px; min-width:0; }
.connections { padding-block:16px; border-block:1px solid var(--hairline); font-size:13px; line-height:1.5; }
.connections h3 { font: 14px var(--font-mono); color:var(--ink-accent); overflow-wrap:anywhere; }
.connection-row { padding:12px; border:1px solid var(--hairline); border-radius:6px; }
.connection-form label { display:grid; gap:4px; }
.connection-form .pair-consent { display:flex; align-items:flex-start; }
.connections input:not([type="checkbox"]),.connections button { padding:7px 10px; border:1px solid var(--hairline); border-radius:6px; background:#11151d; color:inherit; min-width:0; min-height:42px; }
.connection-buttons { display:flex; flex-wrap:wrap; gap:7px; }
.connections button:disabled { opacity:.5; }
</style>
