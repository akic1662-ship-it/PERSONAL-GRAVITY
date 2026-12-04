<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { CELESTIAL_BODY_MAP } from '../../data/celestialBodies'
import { GRAVITY_LABEL_COPY } from '../../data/profileCopyLibrary'
import { DIMENSION_ID_TO_KEY, DIMENSION_KEY_TO_ID, DIMENSION_ORDER, QUESTION_MAP, OPTION_MAP } from '../../data/questionBank'
import { buildPublicShareUrl } from '../../engine/profile/shareClient'
import { fundamentalPulls, V3_QUESTION_MAP } from '../../data/questionBankV3'
import { GRAVITY_ORDER_V3 } from '../../data/gravityScoringMatrixV3'
import { GRAVITY_RESULT_COPY_V3 } from '../../data/gravityResultCopyV3'
import { displayGravityV3 } from '../../engine/profile/scoringEngineV3'
import { portraitCosmicIdV3, V3_BODY_FOR_PULL } from '../../engine/profile/universeBindingV3'
import type { PortraitResult } from '../../types/portraitV3'
import type { PersonalGravityResult } from '../../types/profile'
import type { LocalShareRecord, PublicShareSnapshot } from '../../types/share'

const props = defineProps<{
  open: boolean
  result: PersonalGravityResult | null
  portraitV3?: PortraitResult | null
  sharedSnapshot: PublicShareSnapshot | null
  shareRecord: LocalShareRecord | null
  isPublishingShare: boolean
  isRevokingShare: boolean
  shareError: string | null
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'universe-host', host: HTMLElement | null): void
  (e: 'open-poster'): void
  (e: 'retake'): void
  (e: 'publish-share', includeGravityProfile: boolean): void
  (e: 'revoke-share'): void
}>()

const universeHost = ref<HTMLElement | null>(null)
watch(universeHost, (host) => emit('universe-host', host))

const showPublishConfirm = ref(false)
const includeGravityInShare = ref(true)
const showRevokeConfirm = ref(false)
const copyState = ref<'idle' | 'copied' | 'manual'>('idle')

const isSharedVisitorMode = computed(() => !props.result && Boolean(props.sharedSnapshot))

const activeCosmicId = computed(
  () => props.portraitV3 ? portraitCosmicIdV3(props.portraitV3) : props.result?.share.cosmicId ?? props.sharedSnapshot?.cosmicId ?? '',
)
const activeSignature = computed(
  () => props.result?.signature ?? props.sharedSnapshot?.signature ?? null,
)
const activeGravityLabels = computed(
  () => props.result?.gravityLabels ?? props.sharedSnapshot?.gravityLabels ?? null,
)
const activeGravityProfile = computed(
  () => props.result?.gravityProfile ?? props.sharedSnapshot?.gravityProfile ?? null,
)
const gravityPortrait = computed(() => props.result?.gravityPortrait)
const statement = computed(() => props.portraitV3?.personalStatement ?? gravityPortrait.value?.statement ?? props.sharedSnapshot?.portrait.statement)
const evidence = (qid: keyof typeof QUESTION_MAP) => {
  const option = props.result?.answers[qid]
  return option ? OPTION_MAP[option].option : null
}
const confidenceLabels = { high: '多题共振', medium: '有交叉线索', low: '线索有限' }
const activeIdealProfile = computed(() => props.result?.idealProfile ?? null)

const v3Rows = computed(() => {
  const result = props.portraitV3
  if (!result) return []
  const display = displayGravityV3(result.gravityProfile)
  const ranking = [result.primaryPull, result.secondaryPull, result.thirdPull]
  return GRAVITY_ORDER_V3.map((id) => ({
    id,
    name: fundamentalPulls[id].nameZh,
    color: CELESTIAL_BODY_MAP[V3_BODY_FOR_PULL[id]].color,
    score: display[id],
    rank: ranking.indexOf(id),
  }))
})

const portraitIntro = computed(
  () => props.result?.portrait.intro ?? props.sharedSnapshot?.portrait.intro ?? '',
)
const portraitCorePull = computed(
  () => props.result?.portrait.corePull ?? props.sharedSnapshot?.portrait.corePull ?? '',
)
const relationshipTitle = computed(
  () =>
    props.result?.insights.relationshipTitle ??
    props.sharedSnapshot?.portrait.relationshipTitle ??
    '',
)
const relationshipCopy = computed(
  () =>
    props.result?.insights.relationshipCopy ??
    props.sharedSnapshot?.portrait.relationshipCopy ??
    '',
)
const closingQuote = computed(
  () => props.result?.portrait.closing ?? props.sharedSnapshot?.portrait.closing ?? '',
)

const activePublicShareUrl = computed(() => {
  if (!props.shareRecord || props.shareRecord.status !== 'active') return ''
  return buildPublicShareUrl(props.shareRecord.shareId)
})

const pullCards = computed(() => {
  const labels = activeGravityLabels.value
  if (!labels) return []
  const roles = [
    { role: '核心主引力', roleEn: 'PRIMARY', key: labels.primary },
    { role: '次级引力', roleEn: 'SECONDARY', key: labels.secondary },
    { role: '潜流引力', roleEn: 'HIDDEN', key: labels.hidden },
  ] as const

  return roles.map((item) => {
    const id = DIMENSION_KEY_TO_ID[item.key]
    const copy = GRAVITY_LABEL_COPY[id]
    const body = CELESTIAL_BODY_MAP[id]
    const score = activeGravityProfile.value ? activeGravityProfile.value[item.key] : null
    return {
      role: item.role,
      roleEn: item.roleEn,
      id,
      displayCode: body.displayCode,
      nameEn: body.nameEn,
      nameZh: copy.nameZh,
      description: copy.description,
      color: body.color,
      score,
    }
  })
})

const profileRows = computed(() => {
  const gp = activeGravityProfile.value
  if (!gp) return []
  const ideal = activeIdealProfile.value
  const rows = DIMENSION_ORDER.map((id) => {
    const key = DIMENSION_ID_TO_KEY[id]
    const body = CELESTIAL_BODY_MAP[id]
    return {
      id,
      displayCode: body.displayCode,
      nameEn: body.nameEn,
      nameZh: GRAVITY_LABEL_COPY[id].nameZh,
      description: GRAVITY_LABEL_COPY[id].description,
      color: body.color,
      observed: gp[key],
      ideal: ideal ? ideal[key] : 0,
    }
  })
  return rows.sort((a, b) => b.observed - a.observed)
})

function openPublishConfirm(): void {
  showPublishConfirm.value = true
  showRevokeConfirm.value = false
}

function confirmPublish(): void {
  showPublishConfirm.value = false
  emit('publish-share', includeGravityInShare.value)
}

function confirmRevoke(): void {
  showRevokeConfirm.value = false
  emit('revoke-share')
}

async function copyPublicLink(): Promise<void> {
  const text = activePublicShareUrl.value
  if (!text) return

  let succeeded = false
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      succeeded = true
    }
  } catch {
    succeeded = false
  }

  if (!succeeded) {
    try {
      const ta = document.createElement('textarea')
      ta.value = text
      ta.setAttribute('readonly', '')
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      succeeded = document.execCommand('copy')
      document.body.removeChild(ta)
    } catch {
      succeeded = false
    }
  }

  copyState.value = succeeded ? 'copied' : 'manual'
  window.setTimeout(() => {
    if (copyState.value === 'copied') {
      copyState.value = 'idle'
    }
  }, 2200)
}
</script>

<template>
  <Transition name="portrait-slide">
    <aside
      v-if="open && (activeSignature || portraitV3)"
      id="portrait-drawer"
      class="portrait-drawer"
      :class="{ 'portrait-drawer--m7': statement }"
      aria-label="Personal Gravity inner portrait"
    >
      <header class="drawer-head">
        <div class="head-meta">
          <span class="kicker">
            {{ portraitV3 ? 'PERSONAL GRAVITY V3.0' : 'COSMIC SIGNATURE' }} · {{ activeCosmicId }}
          </span>
          <h2 class="sig-name">{{ portraitV3 ? 'INNER PORTRAIT' : activeSignature?.name }}</h2>
          <p class="sig-sub">{{ portraitV3 ? '你的个人引力画像' : activeSignature?.subtitle }}</p>
        </div>

        <button
          id="btn-close-portrait"
          type="button"
          class="close-btn"
          title="Collapse portrait panel"
          aria-label="Collapse portrait panel"
          @click="emit('close')"
        >
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
            <path d="M2 2L10 10M10 2L2 10" stroke="currentColor" stroke-width="1.2" />
          </svg>
        </button>
      </header>

      <div class="drawer-scroll">
        <template v-if="statement">
          <section class="block top-declaration-block">
            <h3 class="block-label accent">INNER GRAVITY STATEMENT</h3>
            <p class="declaration">{{ statement }}</p>
          </section>

          <section class="block universe-link">
            <div class="block-head-row">
              <h3 class="block-label">COSMIC UNIVERSE</h3>
              <button type="button" class="action-btn" @click="emit('close')">全屏观测 ↗</button>
            </div>
            <div ref="universeHost" class="portrait-universe" />
            <ul v-if="portraitV3" class="v3-orbit-legend">
              <li>◇ 理想方向 · {{ fundamentalPulls[portraitV3.idealProfile.pull].nameZh }}</li>
              <li v-if="portraitV3.actualOrbitProfile">↗ 近期投入 · {{ fundamentalPulls[portraitV3.actualOrbitProfile.pull].nameZh }}</li>
              <li>⊙ 难以放下 · {{ fundamentalPulls[portraitV3.protectionProfile.pull].nameZh }}</li>
            </ul>
          </section>

          <template v-if="portraitV3">
            <slot name="connections" />
            <section v-for="(module, key) in portraitV3.portrait" :id="`portrait-v3-${key}`" :key="key" class="block portrait-module">
              <h3 class="block-label accent">{{ module.title }}</h3>
              <p class="module-subtitle" lang="en">{{ module.subtitle }}</p>
              <p class="portrait-copy">{{ module.description }}</p>
              <details v-if="module.evidence.length" class="module-evidence">
                <summary>查看选择依据</summary>
                <ul>
                  <li v-for="item in module.evidence" :key="item.questionId">
                    <strong>{{ item.questionId }} {{ V3_QUESTION_MAP[item.questionId].title }}</strong>
                    <span>{{ V3_QUESTION_MAP[item.questionId].options.find(option => option.id === item.optionId)?.text }}</span>
                  </li>
                </ul>
              </details>
            </section>

            <section id="gravity-profile-v3" class="block portrait-module">
              <h3 class="block-label accent">GRAVITY PROFILE · 七维引力分布</h3>
              <p v-if="portraitV3.dualCore" class="portrait-copy">前两股引力分差低于 5 个百分点。</p>
              <div class="bars-list">
                <div v-for="row in v3Rows" :key="row.id" class="bar-row">
                  <div class="bar-meta">
                    <span class="bar-name"><span class="pull-dot" :style="{ backgroundColor: row.color }" />{{ row.id }} · {{ row.name }}</span>
                    <span class="bar-nums">
                      <span v-if="row.rank >= 0" class="v3-pull-rank">
                        {{ row.rank < 2 && portraitV3.dualCore
                          ? (portraitV3.portrait.centerOfGravity.available ? '双核心' : '并列区间')
                          : ['PRIMARY PULL', 'SECONDARY PULL', 'THIRD PULL'][row.rank] }}
                      </span>
                      {{ row.score.toFixed(2) }}%
                    </span>
                  </div>
                  <div class="bar-track">
                    <div class="bar-fill" :style="{ width: `${row.score}%`, backgroundColor: row.color }" />
                  </div>
                  <details v-if="row.score > 0 && portraitV3.supportingQuestionIds[row.id].length >= 2" class="module-evidence">
                    <summary>{{ GRAVITY_RESULT_COPY_V3[row.id].title }}</summary>
                    <p class="portrait-copy">{{ GRAVITY_RESULT_COPY_V3[row.id].description }}</p>
                    <p class="declaration">{{ GRAVITY_RESULT_COPY_V3[row.id].quote }}</p>
                  </details>
                </div>
              </div>
            </section>
          </template>

          <section v-if="sharedSnapshot" class="block">
            <h3 class="block-label">INNER PORTRAIT</h3>
            <p class="portrait-copy">{{ sharedSnapshot.portrait.shareDescription }}</p>
            <p class="declaration">{{ sharedSnapshot.portrait.closing }}</p>
          </section>

          <section
            v-for="module in gravityPortrait?.modules"
            :id="`portrait-${module.id}`"
            :key="module.id"
            class="block portrait-module"
          >
            <h3 class="block-label accent">{{ module.title }}</h3>
            <p class="module-subtitle" lang="en">{{ module.subtitle }}</p>
            <h4>{{ module.headline }}</h4>
            <p class="portrait-copy">{{ module.description }}</p>
            <p v-if="module.id === 'next'" class="declaration">{{ gravityPortrait?.futureDeclaration }}</p>
            <details class="module-evidence">
              <summary>选择依据 · {{ confidenceLabels[module.confidence] }}</summary>
              <ul>
                <li v-for="qid in module.evidenceQuestionIds" :key="qid">
                  <strong>{{ qid }} {{ QUESTION_MAP[qid].titleZh }}</strong>
                  <span>{{ evidence(qid)?.text }}</span>
                </li>
              </ul>
            </details>
          </section>
        </template>
        <template v-else>
          <p class="privacy-note">题库 V1 · 一座陌生的城市</p>
        <!-- M6-05 Top: Short Identity Declaration ONLY (no duplicate body copy) -->
        <section class="block top-declaration-block">
          <p class="declaration">“{{ activeSignature?.declaration }}”</p>
        </section>

        <!-- M6-05 Middle 1: Primary / Secondary / Hidden Gravity Pulls -->
        <section class="block">
          <span class="block-label">核心引力结构 · GRAVITY PULLS</span>
          <div class="pulls-stack">
            <div v-for="pull in pullCards" :key="pull.role" class="pull-card">
              <div class="pull-top">
                <span class="pull-role">
                  <span class="pull-dot" :style="{ backgroundColor: pull.color }" />
                  {{ pull.role }}
                  <span class="pull-role-en">{{ pull.roleEn }}</span>
                </span>
                <span v-if="pull.score !== null" class="pull-pct">{{ pull.score.toFixed(1) }}%</span>
              </div>
              <div class="pull-title-row">
                <span class="pull-zh-primary">{{ pull.nameZh }}</span>
                <span class="pull-aux">{{ pull.displayCode }} · {{ pull.nameEn }}</span>
              </div>
              <p class="pull-desc">{{ pull.description }}</p>
            </div>
          </div>
        </section>

        <!-- M6-05 Middle 2: Full Structural Portrait (appears ONCE, zero overlap with cards below) -->
        <section class="block">
          <span class="block-label">个人宇宙画像 · COSMIC PORTRAIT</span>
          <p id="portrait-intro-copy" class="portrait-copy">{{ portraitIntro }}</p>
          <p v-if="portraitCorePull" id="portrait-core-pull" class="portrait-sub-copy">
            {{ portraitCorePull }}
          </p>
        </section>

        <!-- Dual-Gravity Relationship (unique copy, never duplicated in top intro) -->
        <section class="block">
          <span class="block-label">双引力关系 · DUAL-GRAVITY</span>
          <div class="insight-card">
            <h3 class="insight-title">{{ relationshipTitle }}</h3>
            <p id="relationship-copy" class="insight-copy">{{ relationshipCopy }}</p>
          </div>
        </section>

        <!-- Private Special Discovery (creator only, unique copy, never in public share snapshot) -->
        <section v-if="result?.insights.special" class="block">
          <span class="block-label accent">特别发现 · 仅自己可见</span>
          <div class="insight-card special">
            <h3 class="insight-title">{{ result.insights.special.title }}</h3>
            <p id="special-discovery-copy" class="insight-copy">{{ result.insights.special.copy }}</p>
          </div>
        </section>

        </template>

        <!-- 7D Gravity Profile (optional in shared view if creator opted in) -->
        <section v-if="profileRows.length > 0" class="block">
          <div class="block-head-row">
            <span class="block-label">
              七维引力分布 · PROFILE
            </span>
            <span class="block-legend">
              <span class="leg-real">■ 观察分布</span>
              <span v-if="activeIdealProfile" class="leg-ideal">◆ 理想</span>
            </span>
          </div>

          <div class="bars-list">
            <div v-for="row in profileRows" :key="row.id" class="bar-row">
              <div class="bar-meta">
                <span class="bar-name">
                  <span class="pull-dot" :style="{ backgroundColor: row.color }" />
                  <span class="bar-zh">{{ row.nameZh }}</span>
                  <span class="bar-id">{{ row.displayCode }} · {{ row.nameEn }}</span>
                </span>
                <span class="bar-nums">
                  <span>{{ row.observed.toFixed(1) }}%</span>
                  <span v-if="row.ideal > 0" class="ideal-chip">理想 {{ row.ideal }}%</span>
                </span>
              </div>
              <div class="bar-track">
                <div
                  class="bar-fill"
                  :style="{
                    width: `${Math.min(100, row.observed)}%`,
                    backgroundColor: row.color,
                  }"
                />
                <span
                  v-if="row.ideal > 0"
                  class="ideal-marker"
                  :style="{ left: `${row.ideal}%` }"
                  :title="`理想倾向 ${row.ideal}%`"
                />
              </div>
              <p class="bar-explain">{{ row.description }}</p>
            </div>
          </div>
        </section>

        <!-- Closing Quote -->
        <p v-if="!statement" class="closing-line">{{ closingQuote }}</p>

        <!-- M6-01: Privacy-Safe Server Share & Revocation Controls (Creator Only) -->
        <section v-if="result" id="share-control-panel" class="share-panel">
          <div class="block-head-row">
            <span class="block-label accent">SHARE PROFILE</span>
            <span v-if="shareRecord?.status === 'active'" class="status-pill live">PUBLISHED</span>
            <span v-else-if="shareRecord?.status === 'revoked'" class="status-pill revoked">REVOKED</span>
          </div>

          <p v-if="shareError" id="share-error-msg" class="share-error">{{ shareError }}</p>

          <!-- State A: Active Published Share Link -->
          <div v-if="shareRecord && shareRecord.status === 'active'" class="published-box">
            <input
              id="published-share-url"
              type="text"
              class="share-url-input"
              readonly
              :value="activePublicShareUrl"
              aria-label="Published opaque share URL"
              @focus="($event.target as HTMLInputElement).select()"
            />
            <p class="privacy-note">
              此链接使用随机 Share ID，仅公开脱敏画像，不包含 9 题原始答案或隐藏行为信号。
            </p>
            <div class="actions-row">
              <button id="btn-copy-share-url" type="button" class="action-btn" @click="copyPublicLink">
                {{
                  copyState === 'copied'
                    ? 'COPIED ✓'
                    : copyState === 'manual'
                      ? '请手动复制上方链接'
                      : 'COPY SHARE LINK'
                }}
              </button>
              <button
                v-if="!showRevokeConfirm"
                id="btn-revoke-share"
                type="button"
                class="action-btn danger"
                :disabled="isRevokingShare"
                @click="showRevokeConfirm = true"
              >
                REVOKE SHARE
              </button>
              <button
                v-else
                id="btn-confirm-revoke"
                type="button"
                class="action-btn danger-solid"
                :disabled="isRevokingShare"
                @click="confirmRevoke"
              >
                {{ isRevokingShare ? 'REVOKING…' : 'CONFIRM REVOKE' }}
              </button>
            </div>
          </div>

          <!-- State B: Explicit Publish Confirmation Flow -->
          <div v-else-if="showPublishConfirm" id="publish-confirm-box" class="confirm-box">
            <p class="confirm-title">确认发布脱敏分享快照</p>
            <ul class="confirm-list">
              <li>将公开：宇宙类型、公开画像文案、三个引力标签、宇宙参数与 Cosmic ID</li>
              <li>绝不上传：9 道题原始答案、理想分、隐藏行为信号与私人发现</li>
              <li>管理凭证仅保存在当前设备，可随时在服务端永久撤销链接</li>
            </ul>
            <label class="checkbox-row">
              <input
                id="chk-include-gravity"
                v-model="includeGravityInShare"
                type="checkbox"
              />
              <span>同时公开七维引力分数分布 (GRAVITY PROFILE)</span>
            </label>
            <div class="actions-row">
              <button
                type="button"
                class="action-btn"
                :disabled="isPublishingShare"
                @click="showPublishConfirm = false"
              >
                CANCEL
              </button>
              <button
                id="btn-confirm-publish"
                type="button"
                class="action-btn primary"
                :disabled="isPublishingShare"
                @click="confirmPublish"
              >
                {{ isPublishingShare ? 'PUBLISHING…' : 'CONFIRM & PUBLISH' }}
              </button>
            </div>
          </div>

          <!-- State C: Not Yet Published or Previously Revoked -->
          <div v-else class="unpublished-box">
            <p v-if="shareRecord?.status === 'revoked'" class="privacy-note">
              旧分享链接已在服务端永久撤销。如需再次分享，可发布新的随机 Share ID。
            </p>
            <button
              id="btn-open-publish-confirm"
              type="button"
              class="action-btn"
              @click="openPublishConfirm"
            >
              PUBLISH SHARE LINK · 生成公开分享链接
            </button>
          </div>
        </section>

        <h3 v-if="!result && !portraitV3" class="block-label accent">SHARE PROFILE</h3>
        <!-- Primary Actions -->
        <div class="actions-stack">
          <button id="btn-open-poster" type="button" class="action-btn primary" @click="emit('open-poster')">
            SAVE HD POSTER PNG
          </button>
          <button id="btn-retake-test" type="button" class="action-btn" @click="emit('retake')">
            {{ portraitV3 ? '答题记录 / 重新探索' : isSharedVisitorMode ? 'EXPLORE MY OWN GRAVITY · 生成我的宇宙' : 'RETAKE TEST · 重新探索' }}
          </button>
        </div>

        <p class="disclaimer">
          本结果由固定规则与确定性算法生成，属于原创自我探索与生成式艺术画像，并非临床心理量表或人格诊断。
        </p>
      </div>
    </aside>
  </Transition>
</template>

<style scoped>
.portrait-drawer {
  position: fixed;
  top: 64px;
  right: 20px;
  bottom: 84px;
  width: 420px;
  max-width: calc(100vw - 24px);
  display: flex;
  flex-direction: column;
  background: var(--surface-glass-strong);
  backdrop-filter: blur(22px);
  -webkit-backdrop-filter: blur(22px);
  border: 1px solid var(--hairline);
  border-radius: var(--radius-md);
  box-shadow: 0 24px 68px rgba(0, 0, 0, 0.62);
  z-index: 28;
  pointer-events: auto;
  overflow: hidden;
}

.portrait-drawer--m7 {
  left: max(20px, calc((100vw - 880px) / 2));
  right: max(20px, calc((100vw - 880px) / 2));
  width: auto;
}

.portrait-drawer--m7 .drawer-head,
.portrait-drawer--m7 .drawer-scroll {
  padding-right: clamp(18px, 4vw, 48px);
  padding-left: clamp(18px, 4vw, 48px);
}

.portrait-drawer--m7 .sig-name {
  font-size: clamp(20px, 3vw, 31px);
}

.portrait-drawer--m7 .declaration {
  font-size: clamp(15px, 2.4vw, 20px);
}

.drawer-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  padding: 15px 16px 12px;
  border-bottom: 1px solid var(--hairline-subtle);
  flex-shrink: 0;
}

.head-meta {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.kicker {
  font-family: var(--font-mono);
  font-size: 8.5px;
  letter-spacing: 0.15em;
  color: var(--ink-accent);
}

.sig-name {
  font-size: 16px;
  font-weight: 500;
  letter-spacing: 0.12em;
  color: var(--ink-primary);
  line-height: 1.15;
}

.sig-sub {
  font-family: var(--font-zh);
  font-size: 11.5px;
  color: var(--ink-secondary);
}

.close-btn {
  width: 26px;
  height: 26px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: transparent;
  border: none;
  border-radius: var(--radius-sm);
  color: var(--ink-secondary);
  cursor: pointer;
}

.close-btn:hover {
  color: var(--ink-primary);
  background: var(--surface-hover);
}

.drawer-scroll {
  flex: 1;
  overflow-y: auto;
  overscroll-behavior: contain;
  touch-action: pan-y;
  padding: 14px 16px 18px;
  display: flex;
  flex-direction: column;
  gap: 15px;
}

.drawer-scroll::-webkit-scrollbar {
  width: 4px;
}

.drawer-scroll::-webkit-scrollbar-thumb {
  background: rgba(234, 231, 224, 0.16);
  border-radius: 2px;
}

.block {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.top-declaration-block {
  padding-bottom: 10px;
  border-bottom: 1px solid var(--hairline-subtle);
}

.portrait-module {
  padding: 17px 0 8px;
  border-top: 1px solid var(--hairline-subtle);
}

.v3-orbit-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 14px;
  list-style: none;
  padding: 0;
  font-size: 11px;
  color: var(--ink-secondary);
}

.v3-pull-rank {
  color: var(--ink-accent);
}

.portrait-module h4 {
  margin: 4px 0 0;
  font-size: 18px;
  font-weight: 500;
  color: var(--ink-primary);
}

.module-subtitle,
.module-evidence {
  font-size: 11px;
  color: var(--ink-secondary);
}

.module-evidence summary { cursor: pointer; }
.module-evidence ul { padding-left: 16px; margin: 8px 0 0; }
.module-evidence li { margin-bottom: 6px; line-height: 1.5; }
.module-evidence strong { display: block; font-weight: 500; color: var(--ink-accent); }

.portrait-universe {
  position: relative;
  height: clamp(180px, 34dvh, 320px);
  overflow: hidden;
  border: 1px solid var(--hairline);
  border-radius: var(--radius-sm);
}

.portrait-universe :deep(.universe-stage),
.portrait-universe :deep(.universe-canvas) {
  position: absolute;
}

.portrait-universe :deep(#cosmic-webgl-canvas) {
  position: absolute !important;
}

.block-head-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.block-label {
  font-family: var(--font-mono);
  font-size: 8.5px;
  letter-spacing: 0.15em;
  color: var(--ink-muted);
}

.block-label.accent {
  color: var(--ink-accent);
}

.block-legend {
  display: inline-flex;
  gap: 8px;
  font-family: var(--font-zh);
  font-size: 9.5px;
  color: var(--ink-muted);
}

.leg-ideal {
  color: var(--ink-accent);
}

.declaration {
  font-size: 13.5px;
  font-style: italic;
  color: var(--ink-accent);
  letter-spacing: 0.02em;
  line-height: 1.45;
}

.portrait-copy {
  font-family: var(--font-zh);
  font-size: 12.5px;
  line-height: 1.68;
  color: var(--ink-primary);
}

.portrait-sub-copy {
  font-family: var(--font-zh);
  font-size: 11.5px;
  line-height: 1.62;
  color: var(--ink-secondary);
}

.pulls-stack {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.pull-card {
  padding: 9px 10px;
  background: rgba(234, 231, 224, 0.026);
  border: 1px solid var(--hairline-subtle);
  border-radius: var(--radius-sm);
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.pull-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-family: var(--font-mono);
  font-size: 8.5px;
  letter-spacing: 0.12em;
  color: var(--ink-muted);
}

.pull-role {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.pull-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
}

.pull-pct {
  font-variant-numeric: tabular-nums;
  color: var(--ink-secondary);
}

.pull-role-en {
  font-family: var(--font-mono);
  font-size: 8px;
  letter-spacing: 0.1em;
  color: var(--ink-muted);
  margin-left: 2px;
}

.pull-title-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.pull-zh-primary {
  font-family: var(--font-body);
  font-size: 13.5px;
  font-weight: 500;
  letter-spacing: 0.04em;
  color: var(--ink-primary);
}

.pull-aux {
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.08em;
  color: var(--ink-muted);
}

.pull-desc {
  font-family: var(--font-body);
  font-size: 11px;
  line-height: 1.55;
  color: var(--ink-secondary);
}

.insight-card {
  padding: 10px 11px;
  background: rgba(234, 231, 224, 0.025);
  border-left: 2px solid var(--hairline-strong);
  border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
}

.insight-card.special {
  background: rgba(229, 185, 138, 0.065);
  border-left-color: var(--ink-accent);
}

.insight-title {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.12em;
  color: var(--ink-primary);
  margin-bottom: 4px;
}

.insight-copy {
  font-family: var(--font-body);
  font-size: 11.5px;
  line-height: 1.55;
  color: var(--ink-secondary);
}

.bars-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.bar-row {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.bar-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 10px;
}

.bar-name {
  display: inline-flex;
  align-items: baseline;
  gap: 6px;
}

.bar-zh {
  font-family: var(--font-body);
  font-size: 11.5px;
  font-weight: 500;
  color: var(--ink-primary);
}

.bar-id {
  font-family: var(--font-mono);
  font-size: 8.5px;
  letter-spacing: 0.08em;
  color: var(--ink-muted);
}

.bar-nums {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-family: var(--font-mono);
  font-size: 9.5px;
  color: var(--ink-secondary);
  font-variant-numeric: tabular-nums;
}

.ideal-chip {
  font-family: var(--font-body);
  font-size: 9px;
  color: var(--ink-accent);
}

.bar-track {
  position: relative;
  width: 100%;
  height: 4px;
  background: rgba(234, 231, 224, 0.08);
  border-radius: 2px;
}

.bar-explain {
  font-family: var(--font-body);
  font-size: 10.5px;
  line-height: 1.48;
  color: var(--ink-muted);
}

.bar-fill {
  height: 100%;
  border-radius: 2px;
  opacity: 0.88;
}

.ideal-marker {
  position: absolute;
  top: 50%;
  width: 6px;
  height: 6px;
  background: var(--ink-accent);
  transform: translate(-50%, -50%) rotate(45deg);
  box-shadow: 0 0 6px rgba(229, 185, 138, 0.75);
}

.closing-line {
  padding-top: 10px;
  border-top: 1px solid var(--hairline-subtle);
  font-size: 12px;
  letter-spacing: 0.02em;
  color: var(--ink-secondary);
}

.share-panel {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 11px;
  background: rgba(6, 7, 10, 0.56);
  border: 1px solid var(--hairline-subtle);
  border-radius: var(--radius-sm);
}

.status-pill {
  font-family: var(--font-mono);
  font-size: 8px;
  letter-spacing: 0.12em;
  padding: 2px 7px;
  border-radius: var(--radius-pill);
}

.status-pill.live {
  color: #9ab2ac;
  background: rgba(154, 178, 172, 0.14);
}

.status-pill.revoked {
  color: #df8a58;
  background: rgba(223, 138, 88, 0.14);
}

.share-error {
  font-family: var(--font-zh);
  font-size: 11px;
  color: #df8a58;
}

.published-box,
.confirm-box,
.unpublished-box {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.share-url-input {
  width: 100%;
  height: 30px;
  padding: 0 9px;
  background: rgba(234, 231, 224, 0.04);
  border: 1px solid var(--hairline);
  border-radius: var(--radius-sm);
  font-family: var(--font-mono);
  font-size: 9.5px;
  color: var(--ink-primary);
  user-select: text;
  -webkit-user-select: text;
}

.privacy-note {
  font-family: var(--font-zh);
  font-size: 10.5px;
  line-height: 1.5;
  color: var(--ink-muted);
}

.confirm-title {
  font-family: var(--font-zh);
  font-size: 11.5px;
  font-weight: 500;
  color: var(--ink-primary);
}

.confirm-list {
  padding-left: 16px;
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-family: var(--font-zh);
  font-size: 10.5px;
  line-height: 1.48;
  color: var(--ink-secondary);
}

.checkbox-row {
  display: flex;
  align-items: center;
  gap: 7px;
  font-family: var(--font-zh);
  font-size: 10.5px;
  color: var(--ink-primary);
  cursor: pointer;
}

.actions-stack {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.actions-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 7px;
}

.action-btn {
  height: 34px;
  padding: 0 10px;
  background: rgba(234, 231, 224, 0.04);
  border: 1px solid var(--hairline);
  border-radius: var(--radius-sm);
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.1em;
  color: var(--ink-secondary);
  cursor: pointer;
  transition: all 140ms var(--ease-instrument);
}

.action-btn:hover:not(:disabled) {
  color: var(--ink-primary);
  border-color: var(--hairline-strong);
  background: var(--surface-hover);
}

.action-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.action-btn.primary {
  background: var(--ink-accent);
  border-color: var(--ink-accent);
  color: #06070a;
  font-weight: 500;
}

.action-btn.primary:hover:not(:disabled) {
  background: #f0ca9e;
  border-color: #f0ca9e;
  color: #06070a;
}

.action-btn.danger {
  color: #e69d73;
  border-color: rgba(223, 138, 88, 0.35);
}

.action-btn.danger:hover:not(:disabled) {
  background: rgba(223, 138, 88, 0.12);
  border-color: rgba(223, 138, 88, 0.6);
}

.action-btn.danger-solid {
  background: #b84b2a;
  border-color: #b84b2a;
  color: #f7f4ec;
}

.disclaimer {
  font-family: var(--font-zh);
  font-size: 10px;
  line-height: 1.5;
  color: var(--ink-muted);
}

.portrait-slide-enter-active,
.portrait-slide-leave-active {
  transition: opacity 180ms var(--ease-instrument), transform 220ms var(--ease-instrument);
}

.portrait-slide-enter-from,
.portrait-slide-leave-to {
  opacity: 0;
  transform: translateX(16px);
}

@media (max-width: 720px) {
  .portrait-drawer {
    top: auto;
    right: 10px;
    left: 10px;
    bottom: calc(72px + env(safe-area-inset-bottom));
    width: auto;
    max-width: none;
    max-height: 58dvh;
  }

  .portrait-drawer--m7 {
    top: calc(62px + env(safe-area-inset-top));
    max-height: none;
  }

  .portrait-drawer--m7 .drawer-scroll {
    padding-inline: 14px;
  }

  .close-btn,
  .portrait-module summary {
    min-height: 44px;
  }

  .portrait-module summary {
    align-content: center;
  }

  .actions-row {
    grid-template-columns: repeat(auto-fit, minmax(min(150px, 100%), 1fr));
  }

  .action-btn {
    min-height: 44px;
    height: auto;
  }

  .portrait-slide-enter-from,
  .portrait-slide-leave-to {
    transform: translateY(16px);
  }
}
@media (max-width: 600px) and (orientation: portrait) {
  .portrait-universe {
    height: auto;
    aspect-ratio: 4 / 5;
    max-height: 54dvh;
  }
}
</style>
