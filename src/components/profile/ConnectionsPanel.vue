<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { matchRelationshipCopyV4 } from '../../engine/profile/gravityRelationshipMatcher'
import { JOURNEY_COPY } from '../../data/productJourneyCopy'
import type { V4PortraitResult as PortraitResult } from '../../engines/atlas/portraitEngine'
import { atlasPairSnapshot as toPairSnapshot } from '../../engines/atlas/synastry'
import PairResult from './PairResult.vue'
import PairUniverse from './PairUniverse.vue'
import {
  compatiblePair,
  type Connection,
  type Invitation,
  type ParticipantRemoval,
} from '../../engine/profile/pairing'
import {
  closeInvitations,
  createOwnedInvitation,
  fetchInvitation,
  fetchOwnConnection,
  fetchParticipants,
  loadOwnedInvitation,
  pairingLink,
  participantToken,
  removeConnection,
  revokeOwnedInvitation,
  submitPairing,
  withdrawOwnConnection,
} from '../../engine/profile/pairingClient'
const portraitCosmicId = (result: PortraitResult) => result.cosmicId

const props = defineProps<{
  result: PortraitResult | null
  incoming: Invitation | null
}>()

const emit = defineEmits<{
  (e: 'start-test'): void
  (e: 'back-portrait'): void
  (e: 'count-change', count: number): void
}>()

const ownerKey = computed(() =>
  props.result ? portraitCosmicId(props.result) : '',
)
const owned = ref(ownerKey.value ? loadOwnedInvitation(ownerKey.value) : null)
const incoming = ref(props.incoming)
const snapshot = computed(() =>
  props.result ? toPairSnapshot(props.result) : null,
)

const ownerName = ref('')
const guestName = ref('')
const consent = ref(false)
const declined = ref(false)
const busy = ref(false)
const refreshing = ref(false)
const loadingGuest = ref(Boolean(props.incoming && props.result))
const pairingLoading = ref<number | null>(null)
let pairingCopyTimer: number | undefined
const status = ref('')
const error = ref('')
const records = ref<Connection[]>([])
const guestRecord = ref<Connection | null>(null)
const guestRemoval = ref<ParticipantRemoval | null>(null)
const selectedId = ref<string | null>(null)
const pageScrollRef = ref<HTMLElement | null>(null)

watch([selectedId, () => guestRecord.value?.relationshipId], async () => {
  await nextTick()
  pageScrollRef.value?.scrollTo({ top: 0 })
})

const managedLink = computed(() =>
  owned.value ? pairingLink(owned.value.invitation.invitationId) : '',
)
const ownInvite = computed(
  () =>
    incoming.value !== null &&
    incoming.value.invitationId === owned.value?.invitation.invitationId,
)
const compatible = computed(() =>
  Boolean(
    incoming.value &&
    snapshot.value &&
    compatiblePair(incoming.value.snapshot, snapshot.value),
  ),
)

const favoritesKey = computed(() =>
  ownerKey.value ? 'pg_atlas21_favorites_' + ownerKey.value : '',
)
const favorites = ref<string[]>([])
const favoritesOnly = ref(false)

const visibleRecords = computed(() =>
  favoritesOnly.value
    ? records.value.filter((item) =>
        favorites.value.includes(item.relationshipId),
      )
    : records.value,
)

const activeSelectedRecord = computed(
  () =>
    records.value.find((item) => item.relationshipId === selectedId.value) ??
    null,
)

let timer = 0

watch(
  () => records.value.length + (guestRecord.value ? 1 : 0),
  (count) => emit('count-change', count),
  { immediate: true },
)

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : '配对服务暂不可用。'
}

function formatDate(iso: string): string {
  try {
    const d = new Date(iso)
    return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`
  } catch {
    return iso
  }
}

async function refresh() {
  const manager = owned.value
  if (!manager || refreshing.value || busy.value) return
  refreshing.value = true
  try {
    const [list, invitation] = await Promise.all([
      fetchParticipants(manager),
      fetchInvitation(manager.invitation.invitationId),
    ])
    records.value = list
    const remainingFavorites = favorites.value.filter((id) =>
      list.some((record) => record.relationshipId === id),
    )
    if (remainingFavorites.length !== favorites.value.length)
      saveFavorites(remainingFavorites)
    manager.invitation = invitation
    if (
      selectedId.value &&
      !records.value.some(
        (record) => record.relationshipId === selectedId.value,
      )
    ) {
      selectedId.value = null
    }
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
  try {
    await task()
  } catch (err) {
    error.value = errorMessage(err)
  } finally {
    busy.value = false
  }
}

function create() {
  return action(async () => {
    if (!snapshot.value || !ownerKey.value) return
    owned.value = await createOwnedInvitation(
      ownerKey.value,
      ownerName.value,
      snapshot.value,
    )
    status.value = JOURNEY_COPY.invitation.waiting
  })
}

function pair() {
  return action(async () => {
    if (
      !consent.value ||
      !incoming.value ||
      !snapshot.value ||
      !compatible.value ||
      ownInvite.value
    )
      return
    pairingLoading.value = 0
    pairingCopyTimer = window.setInterval(() => {
      pairingLoading.value = Math.min(
        (pairingLoading.value ?? 0) + 1,
        JOURNEY_COPY.invitation.loading.length - 1,
      )
    }, JOURNEY_COPY.invitation.loadingIntervalMs)
    try {
      guestRecord.value = await submitPairing(
        incoming.value,
        guestName.value,
        snapshot.value,
      )
    } finally {
      window.clearInterval(pairingCopyTimer)
      pairingLoading.value = null
    }
  })
}

function withdraw() {
  return action(async () => {
    if (
      !incoming.value ||
      !guestRecord.value ||
      !window.confirm(
        '撤销这次配对授权？云端的昵称、脱敏画像及配对结果将从你和邀请者的页面移除。',
      )
    ) {
      return
    }
    const id = incoming.value.invitationId
    const token = participantToken(id)
    if (!token) throw new Error('本机参与凭证不可用。')
    await withdrawOwnConnection(id, token)
    guestRecord.value = null
    guestRemoval.value = 'withdrawn'
    consent.value = false
  })
}

function revokeOwner() {
  return action(async () => {
    if (
      !owned.value ||
      !window.confirm('撤销邀请授权并删除该邀请的全部云端关系？')
    )
      return
    await revokeOwnedInvitation(owned.value)
    localStorage.removeItem('pg_atlas21_pairing_owner_' + ownerKey.value)
    owned.value = null
    records.value = []
    selectedId.value = null
    saveFavorites([])
    status.value = '邀请授权已撤销，云端邀请画像与关系结果已删除。'
  })
}

function stop() {
  return action(async () => {
    if (
      !owned.value ||
      !window.confirm('停止接受新参与者？已完成的配对仍可继续查看。')
    )
      return
    owned.value.invitation = await closeInvitations(owned.value)
    status.value = '已停止接受新的参与者。'
  })
}

function deleteRecord(record: Connection) {
  return action(async () => {
    if (!owned.value || !window.confirm('从这份邀请档案中删除该配对记录？'))
      return
    await removeConnection(owned.value, record.relationshipId)
    records.value = records.value.filter(
      (item) => item.relationshipId !== record.relationshipId,
    )
    if (favorites.value.includes(record.relationshipId))
      favorite(record.relationshipId)
    if (selectedId.value === record.relationshipId) selectedId.value = null
  })
}

function favorite(id: string) {
  saveFavorites(
    favorites.value.includes(id)
      ? favorites.value.filter((item) => item !== id)
      : [...favorites.value, id],
  )
}

function saveFavorites(next: string[]) {
  if (!favoritesKey.value) return
  try {
    localStorage.setItem(favoritesKey.value, JSON.stringify(next))
    favorites.value = next
  } catch {
    error.value = '无法保存本机收藏。'
  }
}

async function shareInvitation() {
  if (!managedLink.value) return
  if (!navigator.share) {
    await copyLink()
    return
  }
  try {
    await navigator.share({
      title: JOURNEY_COPY.invitation.shareTitle,
      text: JOURNEY_COPY.invitation.shareSubtitle,
      url: managedLink.value,
    })
  } catch (error) {
    if (!(error instanceof DOMException && error.name === 'AbortError'))
      await copyLink()
  }
}

async function copyLink() {
  try {
    await navigator.clipboard.writeText(managedLink.value)
    status.value = '已复制邀请链接。'
  } catch {
    status.value = '请选中下方链接并手动复制。'
  }
}

function foregroundRefresh() {
  if (!document.hidden) void refresh()
}

onMounted(async () => {
  if (favoritesKey.value) {
    try {
      const value: unknown = JSON.parse(
        localStorage.getItem(favoritesKey.value) ?? '[]',
      )
      if (Array.isArray(value)) {
        favorites.value = value.filter(
          (item): item is string => typeof item === 'string',
        )
      }
    } catch {
      // Optional local favorites
    }
  }
  void refresh()
  timer = window.setInterval(foregroundRefresh, 8000)
  document.addEventListener('visibilitychange', foregroundRefresh)
  if (!incoming.value || ownInvite.value || !props.result) {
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
  window.clearInterval(pairingCopyTimer)
  window.clearInterval(timer)
  document.removeEventListener('visibilitychange', foregroundRefresh)
})
</script>

<template>
  <section id="cosmic-connections" ref="pageScrollRef" class="connections-page ed-scroll cosmic-microgrid" :class="{ 'has-active-pair': guestRecord || activeSelectedRecord }">
    <div class="connections-container">
      <!-- STATE 0: User has not generated a personal universe yet -->
      <div v-if="!result" class="empty-onboarding">
        <span class="ed-kicker">MY COSMIC CONNECTIONS · 关系引力档案</span>
        <h1 class="ed-page-title">COSMIC CONNECTIONS</h1>
        <p class="empty-copy">
          双人引力配对需要先建立你的个人宇宙坐标。完成二十一道现实情境观测后，你就可以生成专属邀请链接，或在受邀后观测两条轨道的交会与共振。
        </p>
        <button type="button" class="ed-btn-primary" @click="emit('start-test')">
          BEGIN EXPLORATION · 先生成我的宇宙 →
        </button>
      </div>

      <!-- STATE 1: Full-Width COSMIC SYNASTRY Detail View (When a gallery plate is opened) -->
      <div v-else-if="owned && activeSelectedRecord" class="synastry-detail-wrap">
        <PairResult :invitation="owned.invitation" :connection="activeSelectedRecord">
          <template #navigation>
            <div class="detail-topbar">
              <button
                id="btn-back-connections"
                type="button"
                class="ed-link-action"
                @click="selectedId = null"
              >
                ← BACK TO CONNECTIONS · 返回关系档案
              </button>
              <div class="detail-top-actions">
                <button
                  type="button"
                  class="ed-link-action"
                  @click="favorite(activeSelectedRecord.relationshipId)"
                >
                  {{ favorites.includes(activeSelectedRecord.relationshipId) ? '★ SAVED' : '☆ SAVE FAVORITE' }}
                </button>
                <button
                  type="button"
                  class="ed-link-action danger"
                  :disabled="busy || refreshing"
                  @click="deleteRecord(activeSelectedRecord)"
                >
                  DELETE
                </button>
              </div>
            </div>
          </template>
        </PairResult>
      </div>

      <!-- STATE 2: Main Editorial Art Gallery + Incoming Synastry Dispatch -->
      <template v-else>
        <!-- Incoming Invitation Section (When arriving via ?invite=...) -->
        <section v-if="incoming" class="incoming-section" :class="{ 'has-pair-result': guestRecord }">
          <div class="incoming-head">
            <span class="ed-kicker">{{ JOURNEY_COPY.invitation.receiverEyebrow }}</span>
            <h2 class="incoming-title">{{ JOURNEY_COPY.invitation.receiverTitle }}</h2>
          </div>

          <p class="header-sub incoming-inviter">{{ incoming.nickname }} {{ JOURNEY_COPY.invitation.receiverFirstLine }}</p>
          <p v-if="pairingLoading !== null" class="status-banner" role="status" aria-live="polite">{{ JOURNEY_COPY.invitation.loading[pairingLoading] }}</p>
          <template v-if="guestRecord">
            <PairResult :key="guestRecord.relationshipId" :invitation="incoming" :connection="guestRecord" />
            <div class="withdraw-row">
              <button
                type="button"
                class="ed-link-action danger"
                :disabled="busy || refreshing"
                @click="withdraw"
              >
                WITHDRAW CONSENT · 撤销配对授权
              </button>
            </div>
          </template>

          <p v-else-if="guestRemoval" class="status-banner" role="status">
            {{
              guestRemoval === 'withdrawn'
                ? '已撤销配对授权。云端记录已移除，你的个人画像仍保存在本机。'
                : '邀请者已删除这份配对。你的个人画像仍保存在本机。'
            }}
          </p>
          <p v-else-if="loadingGuest" class="status-banner" role="status">正在核对本机的配对记录…</p>
          <p v-else-if="ownInvite" class="status-banner">这是你在当前浏览器创建的邀请，可直接复制下方链接发送给对方。</p>
          <p v-else-if="!compatible" class="status-banner">题库、评分或画像版本不兼容，暂时无法配对。</p>
          <p v-else-if="!incoming.accepting" class="status-banner">这份邀请已停止接受新的参与者。</p>
          <p v-else-if="declined" class="status-banner">已仅保留你的个人画像，未向云端提交任何配对数据。</p>

          <form v-else class="editorial-form" @submit.prevent="pair">
            <label class="field-group">
              <span class="field-label">DISPLAY NAME · 你的展示昵称</span>
              <input
                v-model="guestName"
                required
                maxlength="24"
                autocomplete="off"
                placeholder="例如：林深 / Alex"
              />
            </label>

            <label class="consent-row">
              <input v-model="consent" type="checkbox" />
              <span>我同意提交昵称、七维引力分布及理想、优先、保护和近期投入方向，供双方生成双人引力宇宙与关系画像。</span>
            </label>

            <div class="form-actions">
              <button
                type="submit"
                class="ed-btn-primary"
                :disabled="!consent || busy || !guestName.trim()"
              >
                {{ pairingLoading !== null ? '正在连接双人宇宙…' : '同意并开启双人宇宙 →' }}
              </button>
              <button
                type="button"
                class="ed-btn-ghost"
                :disabled="busy"
                @click="declined = true; consent = false"
              >
                仅保留个人画像
              </button>
            </div>
          </form>
          <p v-if="error" class="error-feedback" role="alert">{{ error }}</p>
        </section>

        <!-- Page Editorial Header -->
        <header class="gallery-header">
          <div class="header-left">
            <span class="ed-kicker">COSMIC ARCHIVE · 关系宇宙画廊</span>
            <h1 class="ed-page-title">MY COSMIC CONNECTIONS</h1>
            <p class="header-sub">
              每一份配对都是一次双星交会。邀请好友、伴侣或共创伙伴完成二十一题观测，在这里收藏你们的双人引力宇宙。
            </p>
          </div>
          <button type="button" class="ed-link-action" @click="emit('back-portrait')">
            ← MY PORTRAIT
          </button>
        </header>

        <!-- Invitation Studio Strip -->
        <section class="invite-studio">
          <form v-if="!owned" class="studio-create-form" @submit.prevent="create">
            <div class="studio-create-copy">
              <span class="ed-kicker">{{ JOURNEY_COPY.invitation.eyebrow }}</span>
              <p>{{ JOURNEY_COPY.invitation.paragraphs[1] }}</p>
            </div>
            <div class="studio-create-controls">
              <input
                v-model="ownerName"
                class="underline-input"
                required
                maxlength="24"
                autocomplete="off"
                placeholder="输入你在邀请中显示的昵称"
              />
              <button type="submit" class="ed-btn-primary" :disabled="busy || !ownerName.trim()">
                {{ JOURNEY_COPY.invitation.cta }}
              </button>
            </div>
          </form>

          <div v-else class="studio-active">
            <p class="ed-kicker">{{ JOURNEY_COPY.invitation.shareTitle }}</p>
            <p class="header-sub">{{ JOURNEY_COPY.invitation.shareSubtitle }}</p>
            <div class="studio-meta-bar">
              <div class="studio-stat">
                <span class="stat-num">{{ String(records.length).padStart(2, '0') }}</span>
                <span class="stat-label">CONNECTIONS · {{ owned.invitation.nickname }}</span>
              </div>
              <span class="studio-status" :class="{ closed: !owned.invitation.accepting }">
                {{ owned.invitation.accepting ? '● ACCEPTING INVITES' : '○ INVITATION CLOSED' }}
              </span>
            </div>

            <div class="studio-link-row">
              <input
                :value="managedLink"
                class="link-readonly"
                readonly
                aria-label="Personal invitation URL"
                @focus="($event.target as HTMLInputElement).select()"
              />
              <div class="studio-buttons">
                <button type="button" class="ed-btn-primary compact-btn" @click="copyLink">
                  COPY LINK · 复制邀请链接
                </button>
                <button type="button" class="ed-btn-ghost compact-btn" @click="shareInvitation">分享星图坐标</button>
                <button
                  type="button"
                  class="ed-btn-ghost compact-btn"
                  :disabled="busy || refreshing"
                  @click="refresh"
                >
                  {{ refreshing ? 'SYNCING…' : 'REFRESH' }}
                </button>
                <button
                  v-if="owned.invitation.accepting"
                  type="button"
                  class="ed-link-action danger"
                  :disabled="busy || refreshing"
                  @click="stop"
                >
                  STOP ACCEPTING
                </button>
                <button type="button" class="ed-link-action danger" :disabled="busy || refreshing" @click="revokeOwner">
                  REVOKE INVITATION
                </button>
              </div>
            </div>
          </div>

          <p v-if="status" class="status-feedback" role="status">{{ status }}</p>
          <p v-if="error && !incoming" class="error-feedback" role="alert">{{ error }}</p>
        </section>

        <!-- Editorial Gallery Filter Tabs & Art Grid -->
        <section v-if="owned" class="gallery-section">
          <div class="gallery-bar">
            <div class="filter-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                class="filter-tab"
                :class="{ active: !favoritesOnly }"
                :aria-selected="!favoritesOnly"
                @click="favoritesOnly = false"
              >
                ALL CONNECTIONS ({{ records.length }})
              </button>
              <button
                type="button"
                role="tab"
                class="filter-tab"
                :class="{ active: favoritesOnly }"
                :aria-selected="favoritesOnly"
                @click="favoritesOnly = true"
              >
                FAVORITES ({{ favorites.length }})
              </button>
            </div>
          </div>

          <!-- Empty Gallery State -->
          <div v-if="visibleRecords.length === 0" class="gallery-empty">
            <span class="empty-diamond" aria-hidden="true" />
            <p v-if="favoritesOnly">还没有收藏的关系宇宙。点击任意作品右上角的星标即可收藏。</p>
            <template v-else><span class="ed-kicker">{{ JOURNEY_COPY.invitation.waitingEyebrow }}</span><p>{{ JOURNEY_COPY.invitation.waiting }}</p></template>
          </div>

          <!-- Responsive Editorial Art Gallery Grid (3-4 cols desktop / 2 cols tablet / 1 col mobile) -->
          <div v-else class="gallery-grid">
            <article
              v-for="record in visibleRecords"
              :key="record.relationshipId"
              class="gallery-plate"
            >
              <button
                type="button"
                class="plate-visual-btn"
                :aria-label="`查看与 ${record.nickname} 的双人宇宙`"
                @click="selectedId = record.relationshipId"
              >
                <PairUniverse preview :invitation="owned.invitation" :connection="record" />
                <span class="plate-open-hint">OBSERVE SYNASTRY ↗</span>
              </button>

              <div class="plate-body">
                <div class="plate-top">
                  <div class="plate-names">
                    <h3 class="plate-nick">{{ owned.invitation.nickname }} × {{ record.nickname }}</h3>
                    <span class="plate-type">{{ matchRelationshipCopyV4(record.relationship, 'FRIENDSHIP').title }}</span>
                  </div>
                  <div class="plate-index">
                    <span class="idx-val">{{ String(record.relationship.index).padStart(2, '0') }}</span>
                    <span class="idx-label">INDEX</span>
                  </div>
                </div>

                <div class="plate-footer">
                  <time class="plate-date" :datetime="record.completedAt">
                    {{ formatDate(record.completedAt) }}
                  </time>
                  <div class="plate-actions">
                    <button
                      type="button"
                      class="plate-icon-btn"
                      :class="{ saved: favorites.includes(record.relationshipId) }"
                      :title="favorites.includes(record.relationshipId) ? '移除收藏' : '加入收藏'"
                      @click="favorite(record.relationshipId)"
                    >
                      {{ favorites.includes(record.relationshipId) ? '★' : '☆' }}
                    </button>
                    <button
                      type="button"
                      class="plate-text-btn"
                      @click="selectedId = record.relationshipId"
                    >
                      VIEW
                    </button>
                    <button
                      type="button"
                      class="plate-text-btn danger"
                      :disabled="busy || refreshing"
                      @click="deleteRecord(record)"
                    >
                      DEL
                    </button>
                  </div>
                </div>
              </div>
            </article>
          </div>
        </section>
      </template>
    </div>
  </section>
</template>

<style scoped>
.connections-page {
  position: fixed;
  inset: 0;
  top: calc(var(--nav-height) + env(safe-area-inset-top));
  z-index: 26;
  background-color: var(--bg-void);
  overflow-y: auto;
  overflow-x: clip;
  overscroll-behavior: contain;
  touch-action: pan-y;
  pointer-events: auto;
}

.connections-container {
  max-width: var(--grid-max);
  margin: 0 auto;
  padding: clamp(28px, 4.5vh, 52px) var(--gutter-x) max(64px, env(safe-area-inset-bottom));
  display: flex;
  flex-direction: column;
  gap: 36px;
}

.ed-kicker {
  display: block;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.2em;
  color: var(--ink-accent);
  margin-bottom: 8px;
}

.ed-page-title {
  font-family: var(--font-display);
  font-size: clamp(28px, 3.6vw, 46px);
  font-weight: 500;
  letter-spacing: 0.08em;
  line-height: 1.08;
  color: var(--ink-primary);
}

/* Empty Onboarding */
.empty-onboarding {
  max-width: 540px;
  padding-top: clamp(32px, 10vh, 96px);
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 18px;
}

.empty-copy {
  font-family: var(--font-body);
  font-size: 15px;
  line-height: 1.8;
  color: var(--ink-secondary);
}

/* Detail Topbar */
.synastry-detail-wrap {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.detail-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--hairline-subtle);
}

.detail-top-actions {
  display: inline-flex;
  align-items: center;
  gap: 18px;
}

.ed-link-action.danger {
  color: var(--gravity-re);
}

/* Incoming Invitation Section */
.incoming-section {
  padding: 28px 0 32px;
  border-top: 1px solid var(--hairline-accent);
  border-bottom: 1px solid var(--hairline);
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.incoming-title {
  font-family: var(--font-body);
  font-size: clamp(20px, 2.4vw, 26px);
  font-weight: 500;
  color: var(--ink-primary);
}

.status-banner {
  font-family: var(--font-body);
  font-size: 14px;
  line-height: 1.72;
  color: var(--ink-secondary);
}

.editorial-form {
  max-width: 620px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.field-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.field-label {
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.16em;
  color: var(--ink-muted);
}

.field-group input,
.underline-input {
  min-height: 44px;
  padding: 8px 2px;
  background: transparent;
  border: none;
  border-bottom: 1px solid var(--hairline-strong);
  font-family: var(--font-body);
  font-size: 16px;
  color: var(--ink-primary);
}

.field-group input:focus,
.underline-input:focus {
  outline: none;
  border-bottom-color: var(--ink-accent);
}

.consent-row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  font-family: var(--font-body);
  font-size: 13.5px;
  line-height: 1.65;
  color: var(--ink-secondary);
}

.consent-row input {
  margin-top: 4px;
  flex-shrink: 0;
}

.form-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.withdraw-row {
  padding-top: 10px;
  border-top: 1px solid var(--hairline-subtle);
}

/* Gallery Header */
.gallery-header {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 24px;
  flex-wrap: wrap;
  padding-bottom: 24px;
  border-bottom: 1px solid var(--hairline);
}

.header-left {
  max-width: 660px;
}

.header-sub {
  margin-top: 12px;
  font-family: var(--font-body);
  font-size: 14.5px;
  line-height: 1.75;
  color: var(--ink-secondary);
}

/* Invitation Studio Strip */
.invite-studio {
  padding: 24px 0;
  border-bottom: 1px solid var(--hairline);
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.studio-create-form {
  display: grid;
  grid-template-columns: 1fr 1.1fr;
  align-items: end;
  gap: 28px;
}

.studio-create-copy p {
  font-family: var(--font-body);
  font-size: 13.5px;
  line-height: 1.7;
  color: var(--ink-secondary);
}

.studio-create-controls {
  display: flex;
  align-items: flex-end;
  gap: 14px;
}

.studio-create-controls .underline-input {
  flex: 1;
  min-width: 0;
}

.studio-active {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.studio-meta-bar {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}

.studio-stat {
  display: inline-flex;
  align-items: baseline;
  gap: 12px;
}

.stat-num {
  font-family: var(--font-display);
  font-size: 28px;
  font-weight: 500;
  color: var(--ink-primary);
  font-variant-numeric: tabular-nums;
}

.stat-label {
  font-family: var(--font-mono);
  font-size: 10.5px;
  letter-spacing: 0.16em;
  color: var(--ink-secondary);
}

.studio-status {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.16em;
  color: var(--status-live);
}

.studio-status.closed {
  color: var(--ink-muted);
}

.studio-link-row {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
}

.link-readonly {
  flex: 1 1 280px;
  min-width: 0;
  min-height: 44px;
  padding: 0 14px;
  background: var(--bg-secondary);
  border: 1px solid var(--hairline);
  border-radius: var(--radius-xs);
  font-family: var(--font-mono);
  font-size: 11.5px;
  color: var(--ink-secondary);
}

.studio-buttons {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.compact-btn {
  min-height: 44px;
  padding: 0 18px;
}

.status-feedback {
  font-family: var(--font-body);
  font-size: 13px;
  color: var(--ink-accent);
}

.error-feedback {
  font-family: var(--font-body);
  font-size: 13px;
  color: var(--gravity-re);
}

/* Gallery Filter Tabs & Art Grid */
.gallery-section {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.filter-tabs {
  display: flex;
  align-items: center;
  gap: 26px;
}

.filter-tab {
  padding: 8px 0;
  background: transparent;
  border: none;
  border-bottom: 1.5px solid transparent;
  font-family: var(--font-mono);
  font-size: 10.5px;
  letter-spacing: 0.16em;
  color: var(--ink-muted);
  cursor: pointer;
  transition: color var(--dur-hover) var(--ease-editorial), border-color var(--dur-hover) var(--ease-editorial);
}

.filter-tab:hover {
  color: var(--ink-primary);
}

.filter-tab.active {
  color: var(--ink-primary);
  border-bottom-color: var(--ink-accent);
}

.gallery-empty {
  padding: 56px 24px;
  border: 1px dashed var(--hairline);
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 14px;
  color: var(--ink-secondary);
  font-size: 14px;
  line-height: 1.75;
}

.empty-diamond {
  width: 10px;
  height: 10px;
  border: 1px solid var(--ink-accent);
  transform: rotate(45deg);
}

/* Responsive Art Gallery Grid: 3-4 cols desktop, 2 cols tablet, 1 col mobile */
.gallery-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 28px 24px;
}

@media (min-width: 1380px) {
  .gallery-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

.gallery-plate {
  display: flex;
  flex-direction: column;
  border-top: 1px solid var(--hairline);
  border-bottom: 1px solid var(--hairline-subtle);
  background: var(--bg-secondary);
  transition: border-color var(--dur-hover) var(--ease-editorial), transform var(--dur-hover) var(--ease-editorial);
}

.gallery-plate:hover {
  border-top-color: var(--ink-accent);
  transform: translateY(-2px);
}

.plate-visual-btn {
  position: relative;
  display: block;
  width: 100%;
  padding: 0;
  border: none;
  background: var(--bg-void);
  cursor: pointer;
  overflow: hidden;
}

.plate-open-hint {
  position: absolute;
  right: 10px;
  bottom: 10px;
  padding: 4px 8px;
  background: rgba(8, 10, 15, 0.78);
  border: 1px solid var(--hairline);
  font-family: var(--font-mono);
  font-size: 8.5px;
  letter-spacing: 0.14em;
  color: var(--ink-primary);
  opacity: 0;
  transition: opacity var(--dur-hover) var(--ease-editorial);
}

.gallery-plate:hover .plate-open-hint {
  opacity: 1;
}

.plate-body {
  padding: 16px 16px 14px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.plate-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.plate-names {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.plate-nick {
  font-family: var(--font-body);
  font-size: 15px;
  font-weight: 500;
  color: var(--ink-primary);
  overflow-wrap: anywhere;
}

.plate-type {
  font-family: var(--font-body);
  font-size: 12px;
  color: var(--ink-accent);
}

.plate-index {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  flex-shrink: 0;
}

.idx-val {
  font-family: var(--font-display);
  font-size: 22px;
  font-weight: 500;
  line-height: 1;
  color: var(--ink-primary);
  font-variant-numeric: tabular-nums;
}

.idx-label {
  font-family: var(--font-mono);
  font-size: 8px;
  letter-spacing: 0.16em;
  color: var(--ink-muted);
}

.plate-footer {
  padding-top: 10px;
  border-top: 1px solid var(--hairline-subtle);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.plate-date {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.1em;
  color: var(--ink-muted);
}

.plate-actions {
  display: inline-flex;
  align-items: center;
  gap: 12px;
}

.plate-icon-btn,
.plate-text-btn {
  background: transparent;
  border: none;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.12em;
  color: var(--ink-secondary);
  cursor: pointer;
  padding: 4px 2px;
}

.plate-icon-btn {
  font-size: 14px;
}

.plate-icon-btn.saved {
  color: var(--ink-accent);
}

.plate-text-btn:hover,
.plate-icon-btn:hover {
  color: var(--ink-primary);
}

.plate-text-btn.danger:hover {
  color: var(--gravity-re);
}

@media (max-width: 1024px) {
  .gallery-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .studio-create-form {
    grid-template-columns: 1fr;
    gap: 16px;
  }
}

@media (max-width: 680px) {
  .gallery-grid {
    grid-template-columns: 1fr;
    gap: 20px;
  }

  .studio-create-controls {
    flex-direction: column;
    align-items: stretch;
  }

  .studio-buttons {
    width: 100%;
  }

  .studio-buttons .ed-btn-primary,
  .studio-buttons .ed-btn-ghost {
    flex: 1 1 auto;
  }

  .plate-open-hint {
    opacity: 0.9;
  }
}
@media (max-width: 767px) {
  .has-active-pair .connections-container { padding-top: 12px; }
  .has-pair-result.incoming-section { padding-top: 0; border-top: 0; }
  .has-pair-result > .incoming-head, .has-pair-result > .incoming-inviter { display: none; }
}
</style>
