<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import GravityPolarDiagram, { type PolarGravityAxis } from './GravityPolarDiagram.vue'
import { MODULE_LABELS } from '../../data/innerPortraitCopyV4'
import { COSMIC_SIGNATURE_COPY_V4, SIGNATURE_DETAIL_LABELS } from '../../data/cosmicSignatureCopyV4'
import { GRAVITY_DEFINITIONS_V4 } from '../../data/gravityDefinitionsV4'
import { GRAVITY_ORDER_V4 } from '../../data/gravityScoringV4'
import { V4_QUESTION_MAP } from '../../data/questionBankV4'
import { personalTracks } from '../../data/personalLyricLibrary'
import { displayTrackText, restorePersonalTrack } from '../../engine/profile/lyricSelectionV4'
import { portraitCosmicIdV4 } from '../../engine/profile/universeBindingV4'
import type { PortraitResultV4 } from '../../engine/profile/innerPortraitMatcher'
import { CELESTIAL_BODY_MAP } from '../../data/celestialBodies'
import { COSMIC_SIGNATURE_MAP } from '../../data/cosmicSignatures'
import { GRAVITY_LABEL_COPY } from '../../data/profileCopyLibrary'
import {
  DIMENSION_ID_TO_KEY,
  DIMENSION_KEY_TO_ID,
  DIMENSION_ORDER,
  OPTION_MAP,
  QUESTION_MAP,
} from '../../data/questionBank'
import { buildPublicShareUrl } from '../../engine/profile/shareClient'
import { fundamentalPulls, V3_QUESTION_MAP, type GravityId } from '../../data/questionBankV3'
import { GRAVITY_ORDER_V3 } from '../../data/gravityScoringMatrixV3'
import { GRAVITY_RESULT_COPY_V3 } from '../../data/gravityResultCopyV3'
import { displayGravityV3 } from '../../engine/profile/scoringEngineV3'
import {
  portraitCosmicIdV3,
  V3_BODY_FOR_PULL,
  V3_PULL_FOR_BODY,
} from '../../engine/profile/universeBindingV3'
import type { PortraitResult } from '../../types/portraitV3'
import type { PersonalGravityResult } from '../../types/profile'
import type { LocalShareRecord, PublicShareSnapshot } from '../../types/share'
import type { BodyTelemetryItem, CelestialBodyId, VisualLayersConfig } from '../../types/universe'

const props = defineProps<{
  open: boolean
  result: PersonalGravityResult | null
  portraitV4?: PortraitResultV4 | null
  portraitV3?: PortraitResult | null
  sharedSnapshot: PublicShareSnapshot | null
  shareRecord: LocalShareRecord | null
  isPublishingShare: boolean
  isRevokingShare: boolean
  shareError: string | null
  selectedBody: BodyTelemetryItem | null
  isRunning: boolean
  layers: VisualLayersConfig
  zoomPercent: string
  hasIncomingInvite?: boolean
}>()

const emit = defineEmits<{
  (e: 'change-v4-track', id: string | null): void
  (e: 'close'): void
  (e: 'universe-host', host: HTMLElement | null): void
  (e: 'open-poster'): void
  (e: 'open-connections'): void
  (e: 'retake'): void
  (e: 'select-body', id: CelestialBodyId | null): void
  (e: 'toggle-play'): void
  (e: 'toggle-trails'): void
  (e: 'toggle-field'): void
  (e: 'toggle-labels'): void
  (e: 'reset-view'): void
  (e: 'zoom-in'): void
  (e: 'zoom-out'): void
  (e: 'publish-share', includeGravityProfile: boolean): void
  (e: 'revoke-share'): void
}>()

const universeHost = ref<HTMLElement | null>(null)
const editorialPaneRef = ref<HTMLElement | null>(null)
const workspaceRef = ref<HTMLElement | null>(null)
const readProgress = ref(0)
const activeChapterIdx = ref(0)
const liveAnnouncement = ref('')

watch(universeHost, (host) => emit('universe-host', host), { immediate: true })

const showPublishConfirm = ref(false)
const includeGravityInShare = ref(true)
const showRevokeConfirm = ref(false)
const copyState = ref<'idle' | 'copied' | 'manual'>('idle')

const isSharedVisitorMode = computed(() => !props.result && Boolean(props.sharedSnapshot))

const v4Signature = computed(() =>
  props.portraitV4?.cosmicSignature ? COSMIC_SIGNATURE_COPY_V4[props.portraitV4.cosmicSignature] : null,
)
const v4Song = computed(() => {
  const result = props.portraitV4
  return result?.cosmicSignature
    ? personalTracks(result.cosmicSignature).find((track) => track.lyricId === result.selectedLyricId)
    : null
})
function changeV4Track() {
  const result = props.portraitV4
  if (!result) return
  const next = restorePersonalTrack(result.cosmicSignature, result.universeSeed, true)
  emit('change-v4-track', next?.lyricId ?? null)
  if (next) liveAnnouncement.value = `已切换主题曲注脚：${next.sourceCredit}`
}
const v4Scores = computed(() =>
  props.portraitV4 ? displayGravityV3(props.portraitV4.gravityProfile) : null,
)

const v4SortedRows = computed(() => {
  const r = props.portraitV4
  const scores = v4Scores.value
  if (!r || !scores) return []
  return [...GRAVITY_ORDER_V4]
    .map((id) => {
      const bodyId = V3_BODY_FOR_PULL[id]
      const markers = [
        r.idealProfile.pull === id ? '◇' : '',
        r.memoryProfile.pull === id ? '↗' : '',
        r.protectionProfile.pull === id ? '⊙' : '',
      ].filter(Boolean)
      return {
        id,
        bodyId,
        name: GRAVITY_DEFINITIONS_V4[id].name,
        meaning: GRAVITY_DEFINITIONS_V4[id].meaning,
        color: CELESTIAL_BODY_MAP[bodyId].color,
        score: scores[id],
        markers,
      }
    })
    .sort((a, b) => b.score - a.score)
})

const v4TopThree = computed(() =>
  v4SortedRows.value.slice(0, 3).map((row, idx) => ({
    ...row,
    role: idx === 0 ? '核心主引力' : idx === 1 ? '次级引力' : '第三引力',
    roleEn: idx === 0 ? 'PRIMARY' : idx === 1 ? 'SECONDARY' : 'TERTIARY',
  })),
)

const v4Chapters = computed(() => {
  const r = props.portraitV4
  if (!r) return []
  const order: Array<{
    num: string
    key: keyof typeof MODULE_LABELS
    variant: 'center' | 'orbital' | 'tension' | 'outer' | 'next'
    linkedPulls: GravityId[]
  }> = [
    { num: '01', key: 'centerOfGravity', variant: 'center', linkedPulls: [r.primaryPull, r.secondaryPull] },
    { num: '02', key: 'orbitalPattern', variant: 'orbital', linkedPulls: [r.primaryPull, r.memoryProfile.pull] },
    { num: '03', key: 'gravitationalTension', variant: 'tension', linkedPulls: [r.protectionProfile.pull, r.idealProfile.pull] },
    { num: '04', key: 'outerOrbit', variant: 'outer', linkedPulls: [r.thirdPull, r.protectionProfile.pull] },
    { num: '05', key: 'nextTrajectory', variant: 'next', linkedPulls: [r.idealProfile.pull, r.memoryProfile.pull] },
  ]
  return order.map((item) => ({
    ...item,
    anchorId: `portrait-chapter-${item.num}`,
    labelEn: MODULE_LABELS[item.key][0],
    labelZh: MODULE_LABELS[item.key][1],
    chapter: r.fivePortraitModules[item.key],
    isLinkedToSelection: Boolean(
      selectedPullV3.value && item.linkedPulls.includes(selectedPullV3.value),
    ),
  }))
})

const polarAxes = computed<PolarGravityAxis[]>(() => {
  if (props.portraitV4 && v4Scores.value) {
    const r = props.portraitV4
    const scores = v4Scores.value
    return GRAVITY_ORDER_V4.map((id) => {
      const bodyId = V3_BODY_FOR_PULL[id]
      const markers = [
        r.idealProfile.pull === id ? '◇' : '',
        r.memoryProfile.pull === id ? '↗' : '',
        r.protectionProfile.pull === id ? '⊙' : '',
      ].filter(Boolean)
      return {
        id,
        bodyId,
        nameZh: GRAVITY_DEFINITIONS_V4[id].name,
        score: scores[id],
        color: CELESTIAL_BODY_MAP[bodyId].color,
        markers,
      }
    })
  }
  if (props.portraitV3) {
    const r = props.portraitV3
    const display = displayGravityV3(r.gravityProfile)
    return GRAVITY_ORDER_V3.map((id) => {
      const bodyId = V3_BODY_FOR_PULL[id]
      const markers = [
        r.idealProfile.pull === id ? '◇' : '',
        r.actualOrbitProfile?.pull === id ? '↗' : '',
        r.protectionProfile.pull === id ? '⊙' : '',
      ].filter(Boolean)
      return {
        id,
        bodyId,
        nameZh: fundamentalPulls[id].nameZh,
        score: display[id],
        color: CELESTIAL_BODY_MAP[bodyId].color,
        markers,
      }
    })
  }
  return []
})

const chapterNavItems = computed(() => {
  if (props.portraitV4) {
    return v4Chapters.value.map((c) => ({ num: c.num, anchorId: c.anchorId, title: c.labelZh }))
  }
  if (props.portraitV3) {
    return v3Chapters.value.map((c) => ({ num: c.num, anchorId: `portrait-v3-${c.key}`, title: c.module.title }))
  }
  return []
})

function updateScrollTelemetry(el: HTMLElement | null): void {
  if (!el) return
  const maxScroll = Math.max(1, el.scrollHeight - el.clientHeight)
  readProgress.value = Math.min(1, Math.max(0, el.scrollTop / maxScroll))

  // Highlight active chapter closest to top third of reading pane
  const items = chapterNavItems.value
  if (!items.length) return
  const paneTop = el.getBoundingClientRect().top + 110
  let current = 0
  for (let i = 0; i < items.length; i++) {
    const target = document.getElementById(items[i]!.anchorId)
    if (target && target.getBoundingClientRect().top <= paneTop) {
      current = i
    }
  }
  activeChapterIdx.value = current
}

function onPaneScroll(): void {
  updateScrollTelemetry(editorialPaneRef.value)
}

function onWorkspaceScroll(): void {
  if (window.innerWidth < 960) {
    updateScrollTelemetry(workspaceRef.value)
  }
}

function jumpToChapter(anchorId: string, idx: number): void {
  activeChapterIdx.value = idx
  const el = document.getElementById(anchorId)
  if (!el) return
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' })
  liveAnnouncement.value = `跳转至第 ${chapterNavItems.value[idx]?.num ?? idx + 1} 章`
}

onMounted(() => {
  updateScrollTelemetry(editorialPaneRef.value)
})

onBeforeUnmount(() => {
  liveAnnouncement.value = ''
})

const activeCosmicId = computed(() =>
  props.portraitV4
    ? portraitCosmicIdV4(props.portraitV4)
    : props.portraitV3
      ? portraitCosmicIdV3(props.portraitV3)
      : props.result?.share.cosmicId ?? props.sharedSnapshot?.cosmicId ?? '',
)

const activeSignatureMeta = computed(() => {
  if (props.portraitV4) return {
    index: props.portraitV4.cosmicSignature ? COSMIC_SIGNATURE_MAP[props.portraitV4.cosmicSignature].index : 'V4.0',
    nameEn: v4Signature.value?.[0] ?? 'INNER PORTRAIT',
    subtitle: v4Signature.value?.[1] ?? '你的个人引力画像',
    declaration: props.portraitV4.personalStatement,
  }
  if (props.portraitV3) {
    const cfg = COSMIC_SIGNATURE_MAP[props.portraitV3.visual.signature]
    return {
      index: cfg.index,
      nameEn: cfg.nameEn,
      subtitle: cfg.nameZh,
      declaration: props.portraitV3.personalStatement,
    }
  }
  const sig = props.result?.signature ?? props.sharedSnapshot?.signature ?? null
  if (!sig) return null
  const upperKey = sig.id.toUpperCase() as keyof typeof COSMIC_SIGNATURE_MAP
  return {
    index: COSMIC_SIGNATURE_MAP[upperKey]?.index ?? '01',
    nameEn: sig.name,
    subtitle: sig.subtitle,
    declaration:
      props.result?.gravityPortrait?.statement ??
      props.sharedSnapshot?.portrait.statement ??
      sig.declaration,
  }
})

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
const statement = computed(
  () =>
    props.portraitV3?.personalStatement ??
    gravityPortrait.value?.statement ??
    props.sharedSnapshot?.portrait.statement,
)
const evidence = (qid: keyof typeof QUESTION_MAP) => {
  const option = props.result?.answers[qid]
  return option ? OPTION_MAP[option].option : null
}
const confidenceLabels = { high: '多题共振', medium: '有交叉线索', low: '线索有限' }
const activeIdealProfile = computed(() => props.result?.idealProfile ?? null)

const selectedPullV3 = computed<GravityId | null>(() => {
  if (!props.selectedBody) return null
  return V3_PULL_FOR_BODY[props.selectedBody.id]
})

const selectedPullMeaning = computed(() => {
  if (!props.selectedBody) return ''
  if (props.portraitV3 && selectedPullV3.value) {
    return GRAVITY_RESULT_COPY_V3[selectedPullV3.value].description
  }
  return props.selectedBody.meaning
})

const selectedPullQuote = computed(() => {
  if (!props.portraitV3 || !selectedPullV3.value) return ''
  return GRAVITY_RESULT_COPY_V3[selectedPullV3.value].quote
})

const v3TopThree = computed(() => {
  const r = props.portraitV3
  if (!r) return []
  const display = displayGravityV3(r.gravityProfile)
  const items: { role: string; roleEn: string; pull: GravityId }[] = [
    { role: r.dualCore ? '双核心之一' : '核心主引力', roleEn: 'PRIMARY', pull: r.primaryPull },
    { role: r.dualCore ? '双核心之二' : '次级引力', roleEn: 'SECONDARY', pull: r.secondaryPull },
    { role: '第三引力', roleEn: 'TERTIARY', pull: r.thirdPull },
  ]
  return items.map((item) => {
    const bodyId = V3_BODY_FOR_PULL[item.pull]
    const body = CELESTIAL_BODY_MAP[bodyId]
    return {
      ...item,
      bodyId,
      nameZh: fundamentalPulls[item.pull].nameZh,
      nameEn: fundamentalPulls[item.pull].nameEn,
      meaning: fundamentalPulls[item.pull].meaning,
      color: body.color,
      score: display[item.pull],
    }
  })
})

const v3Rows = computed(() => {
  const result = props.portraitV3
  if (!result) return []
  const display = displayGravityV3(result.gravityProfile)
  const ranking = [result.primaryPull, result.secondaryPull, result.thirdPull]
  return [...GRAVITY_ORDER_V3]
    .map((id) => ({
      id,
      bodyId: V3_BODY_FOR_PULL[id],
      name: fundamentalPulls[id].nameZh,
      nameEn: fundamentalPulls[id].nameEn,
      color: CELESTIAL_BODY_MAP[V3_BODY_FOR_PULL[id]].color,
      score: display[id],
      rank: ranking.indexOf(id),
    }))
    .sort((a, b) => b.score - a.score)
})

const v3Chapters = computed(() => {
  const r = props.portraitV3
  if (!r) return []
  const list = [
    {
      num: '01',
      key: 'centerOfGravity' as const,
      variant: 'center',
      linkedPulls: [r.primaryPull, r.secondaryPull],
      module: r.portrait.centerOfGravity,
    },
    {
      num: '02',
      key: 'orbitalPattern' as const,
      variant: 'orbital',
      linkedPulls: [r.priorityProfile.pull, ...(r.actualOrbitProfile ? [r.actualOrbitProfile.pull] : [])],
      module: r.portrait.orbitalPattern,
    },
    {
      num: '03',
      key: 'gravitationalTension' as const,
      variant: 'tension',
      linkedPulls: [r.idealProfile.pull, r.protectionProfile.pull],
      module: r.portrait.gravitationalTension,
    },
    {
      num: '04',
      key: 'outerOrbit' as const,
      variant: 'outer',
      linkedPulls: [r.thirdPull, r.protectionProfile.pull],
      module: r.portrait.outerOrbit,
    },
    {
      num: '05',
      key: 'nextTrajectory' as const,
      variant: 'next',
      linkedPulls: [r.idealProfile.pull],
      module: r.portrait.nextTrajectory,
    },
  ]
  return list.map((item) => ({
    ...item,
    isLinkedToSelection: Boolean(
      selectedPullV3.value && item.linkedPulls.includes(selectedPullV3.value),
    ),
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

function focusBody(id: CelestialBodyId): void {
  if (props.selectedBody?.id === id) {
    emit('select-body', null)
  } else {
    emit('select-body', id)
  }
}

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
    if (copyState.value === 'copied') copyState.value = 'idle'
  }, 2200)
}
</script>

<template>
  <Transition name="obs-fade">
    <div
      v-if="open && (activeSignature || portraitV3 || portraitV4)"
      id="portrait-drawer"
      ref="workspaceRef"
      class="portrait-workspace"
      aria-label="Personal Gravity inner portrait"
      @scroll.passive="onWorkspaceScroll"
    >
      <!-- Persistent Screen-Reader Live Region (Mounted Empty First — better-accessibility) -->
      <span class="sr-only" role="status" aria-live="polite">{{ liveAnnouncement }}</span>

      <!-- Mobile-Only Top Editorial Hero (Appears ABOVE the live cosmos on portrait screens) -->
      <section v-if="activeSignatureMeta" class="mobile-hero mobile-only">
        <div class="hero-kicker-row">
          <span class="kicker-mono">{{ portraitV4 && !v4Signature ? 'INNER PORTRAIT' : 'COSMIC SIGNATURE' }} · {{ activeSignatureMeta.index }}</span>
          <span class="kicker-id">{{ activeCosmicId }}</span>
        </div>
        <h1 class="sig-title">{{ activeSignatureMeta.nameEn }}</h1>
        <p class="sig-zh">{{ activeSignatureMeta.subtitle }}</p>
        <p v-if="activeSignatureMeta.declaration" class="sig-declaration">
          {{ activeSignatureMeta.declaration }}
        </p>
      </section>

      <!-- LEFT 68% DESKTOP / CENTER 44DVH MOBILE: LIVE INTERACTIVE COSMOS STAGE -->
      <section class="cosmos-stage-pane" aria-label="Interactive Personal Universe">
        <div ref="universeHost" class="universe-host-frame" />

        <!-- Subtle Orbit Legend Overlay (Top-Left of Stage) -->
        <div v-if="portraitV4" class="stage-legend">
          <span class="legend-item">
            <span class="legend-glyph">◇</span>
            <span>理想 · {{ GRAVITY_DEFINITIONS_V4[portraitV4.idealProfile.pull].name }}</span>
          </span>
          <span class="legend-item">
            <span class="legend-glyph">↗</span>
            <span>珍惜 · {{ GRAVITY_DEFINITIONS_V4[portraitV4.memoryProfile.pull].name }}</span>
          </span>
          <span class="legend-item">
            <span class="legend-glyph">⊙</span>
            <span>保护 · {{ GRAVITY_DEFINITIONS_V4[portraitV4.protectionProfile.pull].name }}</span>
          </span>
        </div>
        <div v-else-if="portraitV3" class="stage-legend">
          <span class="legend-item">
            <span class="legend-glyph">◇</span>
            <span>理想 · {{ fundamentalPulls[portraitV3.idealProfile.pull].nameZh }}</span>
          </span>
          <span v-if="portraitV3.actualOrbitProfile" class="legend-item">
            <span class="legend-glyph">↗</span>
            <span>近期 · {{ fundamentalPulls[portraitV3.actualOrbitProfile.pull].nameZh }}</span>
          </span>
          <span class="legend-item">
            <span class="legend-glyph">⊙</span>
            <span>保护 · {{ fundamentalPulls[portraitV3.protectionProfile.pull].nameZh }}</span>
          </span>
        </div>

        <!-- Minimal Observation Controls Dock (Bottom of Cosmos Stage) -->
        <div class="stage-controls">
          <div class="ctrl-group">
            <button
              id="stage-btn-play"
              type="button"
              class="ctrl-item"
              :aria-pressed="!isRunning"
              @click="emit('toggle-play')"
            >
              {{ isRunning ? 'PAUSE' : 'PLAY' }}
            </button>
            <button
              type="button"
              class="ctrl-item"
              :class="{ active: layers.showTrails }"
              :aria-pressed="layers.showTrails"
              @click="emit('toggle-trails')"
            >
              TRAILS
            </button>
            <button
              type="button"
              class="ctrl-item desktop-only"
              :class="{ active: layers.showField }"
              :aria-pressed="layers.showField"
              @click="emit('toggle-field')"
            >
              FIELD
            </button>
            <button
              type="button"
              class="ctrl-item"
              :class="{ active: layers.showLabels }"
              :aria-pressed="layers.showLabels"
              @click="emit('toggle-labels')"
            >
              LABELS
            </button>
          </div>

          <div class="ctrl-group">
            <button type="button" class="ctrl-item desktop-only" aria-label="Zoom out" @click="emit('zoom-out')">−</button>
            <button type="button" class="ctrl-item" title="Reset view (R)" @click="emit('reset-view')">
              {{ zoomPercent }}
            </button>
            <button type="button" class="ctrl-item desktop-only" aria-label="Zoom in" @click="emit('zoom-in')">+</button>
            <button
              id="btn-close-portrait"
              type="button"
              class="ctrl-item accent"
              title="Fullscreen Universe"
              @click="emit('close')"
            >
              FULLSCREEN ↗
            </button>
          </div>
        </div>
      </section>

      <!-- RIGHT 32% DESKTOP / CONTINUOUS VERTICAL MOBILE: EDITORIAL PORTRAIT PANEL -->
      <aside
        ref="editorialPaneRef"
        class="editorial-pane ed-scroll"
        aria-label="Inner Portrait Editorial Chapters"
        @scroll.passive="onPaneScroll"
      >
        <!-- Sticky Scroll-Linked Chapter Progress Rail (scroll-world + better-motion) -->
        <nav
          v-if="chapterNavItems.length"
          class="chapter-rail"
          aria-label="Portrait chapter navigation"
        >
          <div class="chapter-rail-progress" :style="{ transform: `scaleX(${readProgress})` }" aria-hidden="true" />
          <div class="chapter-rail-items">
            <button
              v-for="(item, idx) in chapterNavItems"
              :key="item.anchorId"
              type="button"
              class="rail-chip"
              :class="{ active: activeChapterIdx === idx }"
              :title="item.title"
              :aria-current="activeChapterIdx === idx ? 'location' : undefined"
              @click="jumpToChapter(item.anchorId, idx)"
            >
              {{ item.num }}
            </button>
          </div>
        </nav>

        <!-- Desktop Hero Header (Hidden on mobile since mobile-hero renders above canvas) -->
        <header v-if="activeSignatureMeta" class="pane-hero desktop-only">
          <div class="hero-kicker-row">
            <span class="kicker-mono">{{ portraitV4 && !v4Signature ? 'INNER PORTRAIT' : 'COSMIC SIGNATURE' }} · {{ activeSignatureMeta.index }}</span>
            <span class="kicker-id">{{ activeCosmicId }}</span>
          </div>
          <h1 class="sig-title">{{ activeSignatureMeta.nameEn }}</h1>
          <p class="sig-zh">{{ activeSignatureMeta.subtitle }}</p>
          <p v-if="activeSignatureMeta.declaration" class="sig-declaration">
            {{ activeSignatureMeta.declaration }}
          </p>
        </header>

        <!-- Synchronized Selected Celestial Body Editorial Inspector -->
        <Transition name="obs-fade">
          <section v-if="selectedBody" id="portrait-selected-body" class="selected-body-band">
            <div class="sb-head">
              <div class="sb-id">
                <span class="sb-dot" :style="{ backgroundColor: selectedBody.color }" />
                <div>
                  <h2 class="sb-name">{{ selectedBody.nameZh }}</h2>
                  <span class="sb-meta">{{ selectedBody.displayCode }} · {{ selectedBody.nameEn }}</span>
                </div>
              </div>
              <button
                type="button"
                class="sb-close"
                aria-label="Clear selected body"
                @click="emit('select-body', null)"
              >
                CLEAR ✕
              </button>
            </div>
            <p class="sb-copy">{{ selectedPullMeaning }}</p>
            <p v-if="selectedPullQuote" class="sb-quote">{{ selectedPullQuote }}</p>
            <div class="sb-telemetry">
              <span>MASS {{ selectedBody.mass.toFixed(1) }}</span>
              <span>VEL {{ selectedBody.speed.toFixed(1) }}</span>
              <span>INFLUENCE {{ Math.round(selectedBody.influence * 100) }}%</span>
            </div>
          </section>
        </Transition>

        <!-- Incoming Invitation Callout (if user arrived via ?invite= and just completed portrait) -->
        <section v-if="portraitV3 && hasIncomingInvite" class="invite-callout">
          <span class="kicker-mono">INCOMING SYNASTRY READY</span>
          <p class="invite-callout-copy">你的个人宇宙已生成。现在可以进入双人引力，查看你们的轨道共振与互补线索。</p>
          <button type="button" class="ed-btn-primary full-w" @click="emit('open-connections')">
            进入双人引力配对 →
          </button>
        </section>

        <!-- V4.0 EDITORIAL PORTRAIT FLOW (Default Primary Flow) -->
        <template v-if="portraitV4">
          <!-- Top 3 Dominant Forces (Interactive — Click to Focus Celestial Body) -->
          <section v-if="v4TopThree.length" class="ed-section">
            <div class="sec-head">
              <span class="kicker-mono">DOMINANT FORCES · 主导引力结构</span>
              <span class="sec-hint">点击定位天体</span>
            </div>
            <div class="top-pulls-list">
              <button
                v-for="item in v4TopThree"
                :key="item.id"
                type="button"
                class="pull-row"
                :class="{ active: selectedBody?.id === item.bodyId }"
                @click="focusBody(item.bodyId)"
              >
                <span class="pull-dot" :style="{ backgroundColor: item.color }" />
                <div class="pull-main">
                  <div class="pull-line">
                    <span class="pull-zh">{{ item.name }}</span>
                    <span class="pull-code">{{ item.id }}</span>
                  </div>
                  <span class="pull-role">{{ item.role }} · {{ item.roleEn }}</span>
                </div>
                <span class="pull-pct">{{ item.score.toFixed(1) }}%</span>
              </button>
            </div>
          </section>

          <!-- V4 Cosmic Signature Structural Reading + Styled Hairline Disclosures -->
          <section v-if="v4Signature" class="ed-section v4-signature-block">
            <div class="sec-head">
              <span class="kicker-mono">STRUCTURAL READING · 宇宙形态解读</span>
              <span v-if="portraitV4.classification.classificationFit === 'limited'" class="sec-accent">近似形态</span>
            </div>
            <p v-if="portraitV4.classification.classificationFit === 'limited'" class="chapter-copy">
              这是与你本次答题分布最接近的宇宙结构。下方五个章节提供更具体的答题线索。
            </p>
            <template v-else>
              <p v-if="portraitV4.cosmicSignature === 'OFF_AXIS'" class="v4-context-note">
                这次偏移来自综合答题线索与理想方向的比较，日常行为需结合你的实际经历理解。
              </p>
              <p v-if="portraitV4.cosmicSignature === 'SPIRAL_FIELD'" class="v4-context-note">
                螺旋来自本次问卷不同场景中重复出现的引力组合。
              </p>
              <h2 class="v4-sig-headline">{{ v4Signature[2] }}</h2>
              <p class="chapter-copy">{{ v4Signature[3] }}</p>

              <div class="v4-accordions">
                <details
                  v-for="(label, index) in SIGNATURE_DETAIL_LABELS"
                  :key="label"
                  class="ed-accordion"
                >
                  <summary class="ed-accordion-sum">
                    <span>{{ label }}</span>
                    <span class="acc-plus" aria-hidden="true">+</span>
                  </summary>
                  <p class="ed-accordion-body">{{ v4Signature[index + 4] }}</p>
                </details>
              </div>
            </template>
          </section>

          <!-- V4 Five Editorial Portrait Chapters (01-05 with Astrometric Emblems & Body Sync) -->
          <section class="chapters-stack" aria-label="Five V4 Inner Portrait Chapters">
            <article
              v-for="item in v4Chapters"
              :id="item.anchorId"
              :key="item.chapter.copyId"
              class="ed-chapter"
              :class="[
                `chapter--${item.variant}`,
                { 'chapter--linked': item.isLinkedToSelection },
              ]"
            >
              <div class="chapter-header">
                <span class="chapter-num">{{ item.num }}</span>
                <div class="chapter-titles">
                  <span class="chapter-en" lang="en">{{ item.labelEn }}</span>
                  <h2 class="chapter-zh">{{ item.labelZh }}</h2>
                </div>
                <svg class="chapter-emblem" viewBox="0 0 28 28" fill="none" aria-hidden="true">
                  <template v-if="item.variant === 'center'">
                    <circle cx="14" cy="14" r="10" stroke="currentColor" stroke-width="0.9" opacity="0.4" />
                    <circle cx="14" cy="14" r="3" fill="currentColor" />
                  </template>
                  <template v-else-if="item.variant === 'orbital'">
                    <ellipse cx="14" cy="14" rx="11" ry="5.5" transform="rotate(-24 14 14)" stroke="currentColor" stroke-width="0.9" opacity="0.55" />
                    <circle cx="22" cy="10" r="2" fill="currentColor" />
                  </template>
                  <template v-else-if="item.variant === 'tension'">
                    <line x1="4" y1="14" x2="24" y2="14" stroke="currentColor" stroke-width="0.9" opacity="0.45" />
                    <circle cx="6" cy="14" r="2.2" fill="currentColor" />
                    <circle cx="22" cy="14" r="2.2" stroke="currentColor" stroke-width="1" />
                  </template>
                  <template v-else-if="item.variant === 'outer'">
                    <circle cx="14" cy="14" r="11" stroke="currentColor" stroke-width="0.9" stroke-dasharray="2 3" opacity="0.5" />
                    <rect x="12" y="12" width="4" height="4" transform="rotate(45 14 14)" stroke="currentColor" stroke-width="0.9" />
                  </template>
                  <template v-else>
                    <path d="M5 20 Q 14 8 23 8" stroke="currentColor" stroke-width="0.95" opacity="0.7" />
                    <path d="M19 5 L23 8 L20 12" stroke="currentColor" stroke-width="0.95" />
                  </template>
                </svg>
              </div>

              <h3 class="chapter-headline">{{ item.chapter.headline }}</h3>
              <p class="chapter-copy">{{ item.chapter.body }}</p>
              <p v-if="item.chapter.deeperInsight" class="chapter-copy muted">{{ item.chapter.deeperInsight }}</p>
              <p v-if="item.chapter.reflection" class="chapter-reflection">{{ item.chapter.reflection }}</p>

              <details v-if="item.chapter.evidenceQuestionIds.length" class="chapter-evidence">
                <summary>查看观测依据 · {{ item.chapter.evidenceQuestionIds.length }} 项线索</summary>
                <ul>
                  <li v-for="id in item.chapter.evidenceQuestionIds" :key="id">
                    <strong>{{ id }} · {{ V4_QUESTION_MAP[id].title }}</strong>
                    <span>{{ V4_QUESTION_MAP[id].options.find((option) => option.id === portraitV4?.answers[id])?.text }}</span>
                  </li>
                </ul>
              </details>
            </article>
          </section>

          <!-- V4 Closer Look (Deep Cross-Question Discoveries) -->
          <section v-if="portraitV4.closerLook.length" class="ed-section closer-look-section">
            <div class="sec-head">
              <span class="kicker-mono">A CLOSER LOOK · 深层发现</span>
            </div>
            <article v-for="finding in portraitV4.closerLook" :key="finding.copyId" class="closer-card">
              <h3 class="chapter-headline">{{ finding.headline }}</h3>
              <p class="chapter-copy">{{ finding.body }}</p>
              <details v-if="finding.evidenceQuestionIds.length" class="chapter-evidence">
                <summary>查看观测依据 · {{ finding.evidenceQuestionIds.length }} 项线索</summary>
                <ul>
                  <li v-for="id in finding.evidenceQuestionIds" :key="id">
                    <strong>{{ id }} · {{ V4_QUESTION_MAP[id].title }}</strong>
                    <span>{{ V4_QUESTION_MAP[id].options.find((option) => option.id === portraitV4?.answers[id])?.text }}</span>
                  </li>
                </ul>
              </details>
            </article>
          </section>

          <!-- Interactive 7-Axis Celestial Polar Diagram + Sorted 7D Distribution -->
          <section v-if="v4SortedRows.length" id="gravity-profile-v4" class="ed-section">
            <div class="sec-head">
              <span class="kicker-mono">GRAVITY SPECTRUM · 七维引力星图</span>
              <span class="sec-hint">可点击联动</span>
            </div>

            <GravityPolarDiagram
              :axes="polarAxes"
              :selected-body-id="selectedBody?.id ?? null"
              @select="focusBody"
            />

            <div class="dist-list">
              <div
                v-for="row in v4SortedRows"
                :key="row.id"
                class="dist-row"
                :class="{ active: selectedBody?.id === row.bodyId }"
              >
                <button type="button" class="dist-trigger" @click="focusBody(row.bodyId)">
                  <div class="dist-meta">
                    <span class="dist-name">
                      <span class="pull-dot" :style="{ backgroundColor: row.color }" />
                      <span>{{ row.name }}</span>
                      <span class="dist-code">{{ row.id }}</span>
                      <span v-if="row.markers.length" class="dist-markers">{{ row.markers.join('') }}</span>
                    </span>
                    <span class="dist-val">{{ row.score.toFixed(1) }}%</span>
                  </div>
                  <div class="dist-track">
                    <div
                      class="dist-fill"
                      :style="{ width: `${Math.min(100, row.score)}%`, backgroundColor: row.color }"
                    />
                  </div>
                </button>
              </div>
            </div>
          </section>

          <!-- V4 Astrometric Theme Song Soundtrack Strip -->
          <section v-if="v4Song" class="ed-section soundtrack-strip">
            <div class="sec-head">
              <span class="kicker-mono">THEME SOUNDTRACK · 画像主题曲注脚</span>
              <div class="eq-bars" aria-hidden="true">
                <span /><span /><span /><span />
              </div>
            </div>
            <Transition name="track-swap" mode="out-in">
              <div :key="v4Song.lyricId" class="soundtrack-body">
                <p class="soundtrack-lyric">{{ displayTrackText(v4Song) }}</p>
                <p class="soundtrack-credit">{{ v4Song.sourceCredit }}</p>
              </div>
            </Transition>
            <button type="button" class="ed-link-action soundtrack-swap-btn" @click="changeV4Track">
              CYCLE TRACK · 更换同一画像的主题曲 ↻
            </button>
          </section>
        </template>

        <!-- V3 PORTRAIT FLOW -->
        <template v-else-if="portraitV3">
          <!-- Top 3 Gravity Hierarchy (Interactive — Click to Focus Body in Cosmos) -->
          <section class="ed-section">
            <div class="sec-head">
              <span class="kicker-mono">DOMINANT FORCES · 主导引力结构</span>
              <span class="sec-hint">点击定位天体</span>
            </div>
            <div class="top-pulls-list">
              <button
                v-for="item in v3TopThree"
                :key="item.pull"
                type="button"
                class="pull-row"
                :class="{ active: selectedBody?.id === item.bodyId }"
                @click="focusBody(item.bodyId)"
              >
                <span class="pull-dot" :style="{ backgroundColor: item.color }" />
                <div class="pull-main">
                  <div class="pull-line">
                    <span class="pull-zh">{{ item.nameZh }}</span>
                    <span class="pull-code">{{ item.pull }}</span>
                  </div>
                  <span class="pull-role">{{ item.role }} · {{ item.roleEn }}</span>
                </div>
                <span class="pull-pct">{{ item.score.toFixed(1) }}%</span>
              </button>
            </div>
          </section>

          <!-- 5 EDITORIAL PORTRAIT CHAPTERS (Distinct Visual Rhythm per Chapter — Not 5 Identical Cards) -->
          <section class="chapters-stack" aria-label="Five Inner Portrait Chapters">
            <article
              v-for="chapter in v3Chapters"
              :id="`portrait-v3-${chapter.key}`"
              :key="chapter.key"
              class="ed-chapter"
              :class="[
                `chapter--${chapter.variant}`,
                { 'chapter--linked': chapter.isLinkedToSelection },
              ]"
            >
              <div class="chapter-header">
                <span class="chapter-num">{{ chapter.num }}</span>
                <div class="chapter-titles">
                  <span class="chapter-en" lang="en">{{ chapter.module.subtitle }}</span>
                  <h2 class="chapter-zh">{{ chapter.module.title }}</h2>
                </div>
                <!-- Distinct Geometric Astrometric Emblem per Chapter -->
                <svg class="chapter-emblem" viewBox="0 0 28 28" fill="none" aria-hidden="true">
                  <template v-if="chapter.variant === 'center'">
                    <circle cx="14" cy="14" r="10" stroke="currentColor" stroke-width="0.9" opacity="0.4" />
                    <circle cx="14" cy="14" r="3" fill="currentColor" />
                  </template>
                  <template v-else-if="chapter.variant === 'orbital'">
                    <ellipse cx="14" cy="14" rx="11" ry="5.5" transform="rotate(-24 14 14)" stroke="currentColor" stroke-width="0.9" opacity="0.55" />
                    <circle cx="22" cy="10" r="2" fill="currentColor" />
                  </template>
                  <template v-else-if="chapter.variant === 'tension'">
                    <line x1="4" y1="14" x2="24" y2="14" stroke="currentColor" stroke-width="0.9" opacity="0.45" />
                    <circle cx="6" cy="14" r="2.2" fill="currentColor" />
                    <circle cx="22" cy="14" r="2.2" stroke="currentColor" stroke-width="1" />
                  </template>
                  <template v-else-if="chapter.variant === 'outer'">
                    <circle cx="14" cy="14" r="11" stroke="currentColor" stroke-width="0.9" stroke-dasharray="2 3" opacity="0.5" />
                    <rect x="12" y="12" width="4" height="4" transform="rotate(45 14 14)" stroke="currentColor" stroke-width="0.9" />
                  </template>
                  <template v-else>
                    <path d="M5 20 Q 14 8 23 8" stroke="currentColor" stroke-width="0.95" opacity="0.7" />
                    <path d="M19 5 L23 8 L20 12" stroke="currentColor" stroke-width="0.95" />
                  </template>
                </svg>
              </div>

              <p class="chapter-copy">{{ chapter.module.description }}</p>

              <details v-if="chapter.module.evidence.length" class="chapter-evidence">
                <summary>查看观测依据 · {{ chapter.module.evidence.length }} 项线索</summary>
                <ul>
                  <li v-for="item in chapter.module.evidence" :key="item.questionId">
                    <strong>{{ item.questionId }} · {{ V3_QUESTION_MAP[item.questionId].title }}</strong>
                    <span>{{ V3_QUESTION_MAP[item.questionId].options.find((o) => o.id === item.optionId)?.text }}</span>
                  </li>
                </ul>
              </details>
            </article>
          </section>

          <!-- 7-Dimensional Gravity Distribution -->
          <section id="gravity-profile-v3" class="ed-section">
            <div class="sec-head">
              <span class="kicker-mono">GRAVITY DISTRIBUTION · 七维引力分布</span>
              <span v-if="portraitV3.dualCore" class="sec-accent">双核区间</span>
            </div>

            <GravityPolarDiagram
              :axes="polarAxes"
              :selected-body-id="selectedBody?.id ?? null"
              @select="focusBody"
            />

            <div class="dist-list">
              <div
                v-for="row in v3Rows"
                :key="row.id"
                class="dist-row"
                :class="{ active: selectedBody?.id === row.bodyId }"
              >
                <button type="button" class="dist-trigger" @click="focusBody(row.bodyId)">
                  <div class="dist-meta">
                    <span class="dist-name">
                      <span class="pull-dot" :style="{ backgroundColor: row.color }" />
                      <span>{{ row.name }}</span>
                      <span class="dist-code">{{ row.id }}</span>
                    </span>
                    <span class="dist-val">{{ row.score.toFixed(1) }}%</span>
                  </div>
                  <div class="dist-track">
                    <div
                      class="dist-fill"
                      :style="{ width: `${Math.min(100, row.score)}%`, backgroundColor: row.color }"
                    />
                  </div>
                </button>
                <details
                  v-if="row.score > 0 && portraitV3.supportingQuestionIds[row.id].length >= 2"
                  class="chapter-evidence compact"
                >
                  <summary>{{ GRAVITY_RESULT_COPY_V3[row.id].title }}</summary>
                  <p class="evidence-body">{{ GRAVITY_RESULT_COPY_V3[row.id].description }}</p>
                  <p class="evidence-quote">{{ GRAVITY_RESULT_COPY_V3[row.id].quote }}</p>
                </details>
              </div>
            </div>
          </section>
        </template>

        <!-- V1 / SHARED ARCHIVE PORTRAIT FLOW (Preserved cleanly in same Editorial aesthetic) -->
        <template v-else>
          <section v-if="pullCards.length" class="ed-section">
            <span class="kicker-mono">DOMINANT FORCES · 核心引力结构</span>
            <div class="top-pulls-list">
              <button
                v-for="pull in pullCards"
                :key="pull.role"
                type="button"
                class="pull-row"
                :class="{ active: selectedBody?.id === pull.id }"
                @click="focusBody(pull.id)"
              >
                <span class="pull-dot" :style="{ backgroundColor: pull.color }" />
                <div class="pull-main">
                  <div class="pull-line">
                    <span class="pull-zh">{{ pull.nameZh }}</span>
                    <span class="pull-code">{{ pull.displayCode }}</span>
                  </div>
                  <span class="pull-role">{{ pull.role }} · {{ pull.description }}</span>
                </div>
                <span v-if="pull.score !== null" class="pull-pct">{{ pull.score.toFixed(1) }}%</span>
              </button>
            </div>
          </section>

          <section v-if="gravityPortrait?.modules" class="chapters-stack">
            <article
              v-for="(module, idx) in gravityPortrait.modules"
              :id="`portrait-${module.id}`"
              :key="module.id"
              class="ed-chapter"
            >
              <div class="chapter-header">
                <span class="chapter-num">0{{ idx + 1 }}</span>
                <div class="chapter-titles">
                  <span class="chapter-en" lang="en">{{ module.subtitle }}</span>
                  <h2 class="chapter-zh">{{ module.title }}</h2>
                </div>
              </div>
              <h3 class="chapter-headline">{{ module.headline }}</h3>
              <p class="chapter-copy">{{ module.description }}</p>
              <p v-if="module.id === 'next'" class="sig-declaration">{{ gravityPortrait.futureDeclaration }}</p>
              <details class="chapter-evidence">
                <summary>选择依据 · {{ confidenceLabels[module.confidence] }}</summary>
                <ul>
                  <li v-for="qid in module.evidenceQuestionIds" :key="qid">
                    <strong>{{ qid }} · {{ QUESTION_MAP[qid].titleZh }}</strong>
                    <span>{{ evidence(qid)?.text }}</span>
                  </li>
                </ul>
              </details>
            </article>
          </section>

          <template v-else-if="sharedSnapshot">
            <section class="ed-section">
              <span class="kicker-mono">INNER PORTRAIT</span>
              <p class="chapter-copy">{{ sharedSnapshot.portrait.shareDescription }}</p>
              <p class="sig-declaration">{{ sharedSnapshot.portrait.closing }}</p>
            </section>
          </template>

          <template v-else>
            <section class="ed-section">
              <span class="kicker-mono">COSMIC PORTRAIT · 个人宇宙画像</span>
              <p id="portrait-intro-copy" class="chapter-copy">{{ portraitIntro }}</p>
              <p v-if="portraitCorePull" id="portrait-core-pull" class="chapter-copy muted">
                {{ portraitCorePull }}
              </p>
            </section>
            <section v-if="relationshipTitle" class="ed-section">
              <span class="kicker-mono">DUAL-GRAVITY · 双引力关系</span>
              <h3 class="chapter-headline">{{ relationshipTitle }}</h3>
              <p id="relationship-copy" class="chapter-copy">{{ relationshipCopy }}</p>
            </section>
            <section v-if="result?.insights.special" class="ed-section">
              <span class="kicker-mono accent">SPECIAL DISCOVERY · 仅自己可见</span>
              <h3 class="chapter-headline">{{ result.insights.special.title }}</h3>
              <p id="special-discovery-copy" class="chapter-copy">{{ result.insights.special.copy }}</p>
            </section>
          </template>

          <section v-if="profileRows.length > 0" class="ed-section">
            <span class="kicker-mono">GRAVITY DISTRIBUTION · 七维引力分布</span>
            <div class="dist-list">
              <div v-for="row in profileRows" :key="row.id" class="dist-row">
                <button type="button" class="dist-trigger" @click="focusBody(row.id)">
                  <div class="dist-meta">
                    <span class="dist-name">
                      <span class="pull-dot" :style="{ backgroundColor: row.color }" />
                      <span>{{ row.nameZh }}</span>
                      <span class="dist-code">{{ row.displayCode }}</span>
                    </span>
                    <span class="dist-val">{{ row.observed.toFixed(1) }}%</span>
                  </div>
                  <div class="dist-track">
                    <div
                      class="dist-fill"
                      :style="{ width: `${Math.min(100, row.observed)}%`, backgroundColor: row.color }"
                    />
                  </div>
                </button>
              </div>
            </div>
          </section>

          <p v-if="!statement && closingQuote" class="sig-declaration">{{ closingQuote }}</p>

          <!-- M6-01 Share Link Controls (V1 Creator Only) -->
          <section v-if="result" id="share-control-panel" class="ed-section share-panel">
            <div class="sec-head">
              <span class="kicker-mono accent">PUBLIC SHARE ARCHIVE</span>
              <span v-if="shareRecord?.status === 'active'" class="sec-accent">PUBLISHED</span>
              <span v-else-if="shareRecord?.status === 'revoked'" class="sec-hint">REVOKED</span>
            </div>
            <p v-if="shareError" id="share-error-msg" class="share-error">{{ shareError }}</p>

            <div v-if="shareRecord && shareRecord.status === 'active'" class="share-box">
              <input
                id="published-share-url"
                type="text"
                class="ed-input"
                readonly
                :value="activePublicShareUrl"
                aria-label="Published opaque share URL"
                @focus="($event.target as HTMLInputElement).select()"
              />
              <div class="share-row">
                <button id="btn-copy-share-url" type="button" class="ed-btn-ghost" @click="copyPublicLink">
                  {{ copyState === 'copied' ? 'COPIED ✓' : 'COPY LINK' }}
                </button>
                <button
                  v-if="!showRevokeConfirm"
                  id="btn-revoke-share"
                  type="button"
                  class="ed-link-action danger"
                  :disabled="isRevokingShare"
                  @click="showRevokeConfirm = true"
                >
                  REVOKE
                </button>
                <button
                  v-else
                  id="btn-confirm-revoke"
                  type="button"
                  class="ed-link-action danger"
                  :disabled="isRevokingShare"
                  @click="confirmRevoke"
                >
                  {{ isRevokingShare ? 'REVOKING…' : 'CONFIRM REVOKE' }}
                </button>
              </div>
            </div>

            <div v-else-if="showPublishConfirm" id="publish-confirm-box" class="share-box">
              <p class="chapter-copy">仅公开脱敏画像与宇宙参数，绝不上传 9 题原始答案或隐藏信号。</p>
              <label class="checkbox-row">
                <input id="chk-include-gravity" v-model="includeGravityInShare" type="checkbox" />
                <span>同时公开七维引力分数分布</span>
              </label>
              <div class="share-row">
                <button type="button" class="ed-btn-ghost" @click="showPublishConfirm = false">CANCEL</button>
                <button
                  id="btn-confirm-publish"
                  type="button"
                  class="ed-btn-primary"
                  :disabled="isPublishingShare"
                  @click="confirmPublish"
                >
                  {{ isPublishingShare ? 'PUBLISHING…' : 'CONFIRM & PUBLISH' }}
                </button>
              </div>
            </div>

            <div v-else>
              <button id="btn-open-publish-confirm" type="button" class="ed-btn-ghost full-w" @click="openPublishConfirm">
                PUBLISH SHARE LINK · 生成公开链接
              </button>
            </div>
          </section>
        </template>

        <!-- Desktop Primary Editorial Actions -->
        <section class="pane-actions">
          <button
            id="btn-open-poster"
            type="button"
            class="ed-btn-primary full-w"
            @click="emit('open-poster')"
          >
            SAVE HD POSTER PNG
          </button>
          <button
            v-if="portraitV3"
            id="btn-invite-connection"
            type="button"
            class="ed-btn-ghost full-w"
            @click="emit('open-connections')"
          >
            COSMIC CONNECTIONS · 发起双人引力 →
          </button>
          <button
            id="btn-retake-test"
            type="button"
            class="ed-link-action retake-link"
            @click="emit('retake')"
          >
            {{ isSharedVisitorMode ? 'EXPLORE MY OWN GRAVITY · 生成我的宇宙 →' : 'RETAKE EXPLORATION · 重新观测' }}
          </button>
        </section>

        <p class="disclaimer">
          本结果由固定规则与确定性算法生成，属于原创自我探索与生成式数字艺术画像，并非临床心理量表或人格诊断。
        </p>
      </aside>

      <!-- Mobile Lightweight Fixed Bottom Action Bar (Safe-Area Aware) -->
      <footer class="mobile-bottom-bar mobile-only">
        <button type="button" class="ed-btn-ghost m-bar-btn" @click="emit('open-poster')">
          SAVE POSTER
        </button>
        <button
          v-if="portraitV3"
          type="button"
          class="ed-btn-primary m-bar-btn"
          @click="emit('open-connections')"
        >
          INVITE CONNECTION →
        </button>
        <button
          v-else
          type="button"
          class="ed-btn-primary m-bar-btn"
          @click="emit('retake')"
        >
          EXPLORE AGAIN
        </button>
      </footer>
    </div>
  </Transition>
</template>

<style scoped>
/* ============================================================================
   DESKTOP: 68% LEFT INTERACTIVE COSMOS + 32% RIGHT SCROLLABLE EDITORIAL PANEL
   ============================================================================ */
.portrait-workspace {
  position: fixed;
  inset: 0;
  top: calc(var(--nav-height) + env(safe-area-inset-top));
  z-index: 26;
  display: grid;
  grid-template-columns: minmax(0, 68%) minmax(360px, 32%);
  background: var(--bg-void);
  overflow: hidden;
  pointer-events: auto;
}

.cosmos-stage-pane {
  position: relative;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  background: var(--bg-void);
  overflow: hidden;
}

.universe-host-frame {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

.universe-host-frame :deep(.universe-stage),
.universe-host-frame :deep(.universe-canvas),
.universe-host-frame :deep(#cosmic-webgl-canvas) {
  position: absolute !important;
  inset: 0;
  width: 100%;
  height: 100%;
}

.stage-legend {
  position: absolute;
  top: 18px;
  left: var(--gutter-x);
  z-index: 12;
  display: flex;
  flex-wrap: wrap;
  gap: 8px 18px;
  pointer-events: none;
}

.legend-item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-family: var(--font-body);
  font-size: 11px;
  letter-spacing: 0.04em;
  color: rgba(228, 229, 232, 0.56);
}

.legend-glyph {
  font-family: var(--font-mono);
  color: var(--ink-accent);
  font-size: 11px;
}

.stage-controls {
  position: absolute;
  left: var(--gutter-x);
  right: 24px;
  bottom: 20px;
  z-index: 14;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  pointer-events: none;
}

.ctrl-group {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 3px;
  background: rgba(8, 10, 15, 0.72);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid var(--hairline-subtle);
  border-radius: var(--radius-xs);
  pointer-events: auto;
}

.ctrl-item {
  height: 30px;
  padding: 0 11px;
  background: transparent;
  border: none;
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.14em;
  color: var(--ink-muted);
  cursor: pointer;
  white-space: nowrap;
  transition: color var(--dur-hover) var(--ease-editorial), background-color var(--dur-hover) var(--ease-editorial);
}

.ctrl-item:hover {
  color: var(--ink-primary);
  background: var(--surface-hover);
}

.ctrl-item.active {
  color: var(--ink-primary);
}

.ctrl-item.accent {
  color: var(--ink-accent);
}

/* Right 32% Independently Scrollable Editorial Portrait Column */
.editorial-pane {
  height: 100%;
  overflow-y: auto;
  overscroll-behavior: contain;
  touch-action: pan-y;
  background: var(--bg-secondary);
  border-left: 1px solid var(--hairline);
  padding: 32px clamp(24px, 2.4vw, 38px) 48px;
  display: flex;
  flex-direction: column;
  gap: 28px;
  min-width: 0;
}

.pane-hero {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-bottom: 24px;
  border-bottom: 1px solid var(--hairline);
}

.hero-kicker-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.kicker-mono {
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.18em;
  color: var(--ink-accent);
}

.kicker-id {
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.12em;
  color: var(--ink-muted);
}

.sig-title {
  font-family: var(--font-display);
  font-size: clamp(22px, 2.1vw, 30px);
  font-weight: 500;
  letter-spacing: 0.1em;
  line-height: 1.12;
  color: var(--ink-primary);
  margin-top: 4px;
}

.sig-zh {
  font-family: var(--font-body);
  font-size: 13.5px;
  color: var(--ink-secondary);
  letter-spacing: 0.06em;
}

.sig-declaration {
  margin-top: 10px;
  padding-left: 14px;
  border-left: 1.5px solid var(--ink-accent);
  font-family: var(--font-body);
  font-size: 14.5px;
  line-height: 1.72;
  color: var(--ink-primary);
}

/* Selected Body Interactive Editorial Readout */
.selected-body-band {
  padding: 16px;
  background: var(--bg-surface);
  border: 1px solid var(--hairline-accent);
  border-radius: var(--radius-xs);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.sb-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.sb-id {
  display: flex;
  align-items: center;
  gap: 10px;
}

.sb-dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  flex-shrink: 0;
}

.sb-name {
  font-family: var(--font-body);
  font-size: 15.5px;
  font-weight: 500;
  color: var(--ink-primary);
}

.sb-meta {
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.14em;
  color: var(--ink-muted);
}

.sb-close {
  background: transparent;
  border: none;
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.12em;
  color: var(--ink-muted);
  cursor: pointer;
  padding: 2px 4px;
}

.sb-close:hover {
  color: var(--ink-primary);
}

.sb-copy {
  font-family: var(--font-body);
  font-size: 13px;
  line-height: 1.7;
  color: var(--ink-secondary);
}

.sb-quote {
  font-family: var(--font-body);
  font-size: 12.5px;
  color: var(--ink-accent);
  line-height: 1.6;
}

.sb-telemetry {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  padding-top: 8px;
  border-top: 1px solid var(--hairline-subtle);
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.12em;
  color: var(--ink-muted);
  font-variant-numeric: tabular-nums;
}

.invite-callout {
  padding: 16px;
  border: 1px solid var(--hairline-accent);
  background: rgba(197, 169, 135, 0.06);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.invite-callout-copy {
  font-family: var(--font-body);
  font-size: 13px;
  line-height: 1.68;
  color: var(--ink-primary);
}

/* Section Scaffolding */
.ed-section {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.sec-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.sec-hint {
  font-family: var(--font-body);
  font-size: 11px;
  color: var(--ink-muted);
}

.sec-accent {
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.12em;
  color: var(--ink-accent);
}

/* Top 3 Dominant Gravity Pulls */
.top-pulls-list {
  display: flex;
  flex-direction: column;
  border-top: 1px solid var(--hairline);
}

.pull-row {
  width: 100%;
  display: grid;
  grid-template-columns: 10px 1fr auto;
  align-items: center;
  gap: 12px;
  padding: 13px 6px;
  background: transparent;
  border: none;
  border-bottom: 1px solid var(--hairline-subtle);
  text-align: left;
  cursor: pointer;
  transition: background-color var(--dur-hover) var(--ease-editorial);
}

.pull-row:hover {
  background: var(--surface-hover);
}

.pull-row.active {
  background: rgba(197, 169, 135, 0.08);
}

.pull-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex-shrink: 0;
}

.pull-main {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.pull-line {
  display: flex;
  align-items: baseline;
  gap: 8px;
}

.pull-zh {
  font-family: var(--font-body);
  font-size: 14.5px;
  font-weight: 500;
  color: var(--ink-primary);
}

.pull-code {
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.12em;
  color: var(--ink-muted);
}

.pull-role {
  font-family: var(--font-body);
  font-size: 11.5px;
  color: var(--ink-secondary);
}

.pull-pct {
  font-family: var(--font-mono);
  font-size: 13px;
  color: var(--ink-primary);
  font-variant-numeric: tabular-nums;
}

/* ============================================================================
   5 EDITORIAL PORTRAIT CHAPTERS (Varied Rhythms — Zero Repetitive Card Boxes)
   ============================================================================ */
.chapters-stack {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.ed-chapter {
  padding: 22px 0 18px;
  border-top: 1px solid var(--hairline);
  display: flex;
  flex-direction: column;
  gap: 12px;
  transition: border-color var(--dur-select) var(--ease-editorial), padding-left var(--dur-select) var(--ease-editorial);
}

.ed-chapter.chapter--linked {
  padding-left: 14px;
  border-left: 2px solid var(--ink-accent);
  background: linear-gradient(90deg, rgba(197, 169, 135, 0.06) 0%, transparent 100%);
}

/* Chapter-specific typographic accents so all 5 feel like curated editorial spreads */
.chapter--center .chapter-num {
  font-size: 28px;
  color: var(--ink-accent);
}

.chapter--tension {
  border-top-style: solid;
  border-top-color: rgba(197, 169, 135, 0.24);
}

.chapter--outer {
  border-top-style: dashed;
}

.chapter--next .chapter-copy {
  color: var(--ink-primary);
}

.chapter-header {
  display: grid;
  grid-template-columns: auto 1fr 28px;
  align-items: start;
  gap: 12px;
}

.chapter-num {
  font-family: var(--font-display);
  font-size: 20px;
  font-weight: 400;
  line-height: 1;
  color: var(--ink-muted);
  font-variant-numeric: tabular-nums;
  padding-top: 2px;
}

.chapter-titles {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

.chapter-en {
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--ink-accent);
}

.chapter-zh {
  font-family: var(--font-body);
  font-size: 16px;
  font-weight: 500;
  color: var(--ink-primary);
  line-height: 1.3;
}

.chapter-emblem {
  width: 24px;
  height: 24px;
  color: var(--ink-accent);
  opacity: 0.72;
}

.chapter-headline {
  font-family: var(--font-body);
  font-size: 14.5px;
  font-weight: 500;
  color: var(--ink-primary);
}

.chapter-copy {
  font-family: var(--font-body);
  font-size: 13.5px;
  line-height: 1.82;
  color: var(--ink-secondary);
}

.chapter-copy.muted {
  color: var(--ink-muted);
}

.chapter-evidence {
  font-family: var(--font-body);
  font-size: 12px;
  color: var(--ink-muted);
}

.chapter-evidence summary {
  cursor: pointer;
  list-style: none;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.1em;
  color: var(--ink-muted);
  padding: 2px 0;
}

.chapter-evidence summary:hover {
  color: var(--ink-accent);
}

.chapter-evidence ul {
  margin-top: 10px;
  padding-left: 14px;
  border-left: 1px solid var(--hairline);
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.chapter-evidence strong {
  display: block;
  font-weight: 500;
  color: var(--ink-primary);
  font-size: 12px;
}

.chapter-evidence span {
  color: var(--ink-secondary);
  line-height: 1.6;
}

.evidence-body {
  margin-top: 6px;
  color: var(--ink-secondary);
  line-height: 1.65;
}

.evidence-quote {
  margin-top: 4px;
  color: var(--ink-accent);
  line-height: 1.55;
}

/* 7D Gravity Distribution */
.dist-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.dist-row {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.dist-trigger {
  width: 100%;
  background: transparent;
  border: none;
  padding: 4px 0;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 6px;
  text-align: left;
}

.dist-row.active .dist-meta {
  color: var(--ink-accent);
}

.dist-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: 13px;
  color: var(--ink-primary);
}

.dist-name {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.dist-code {
  font-family: var(--font-mono);
  font-size: 9.5px;
  color: var(--ink-muted);
}

.dist-val {
  font-family: var(--font-mono);
  font-size: 11.5px;
  color: var(--ink-secondary);
  font-variant-numeric: tabular-nums;
}

.dist-track {
  width: 100%;
  height: 2px;
  background: rgba(217, 220, 226, 0.09);
  overflow: hidden;
}

.dist-fill {
  height: 100%;
  transition: width 420ms var(--ease-editorial);
}

/* Share Controls (V1 Archive) */
.share-panel {
  padding-top: 20px;
  border-top: 1px solid var(--hairline);
}

.share-box {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.ed-input {
  width: 100%;
  min-height: 40px;
  padding: 8px 12px;
  background: var(--bg-surface);
  border: 1px solid var(--hairline);
  border-radius: var(--radius-xs);
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--ink-primary);
}

.share-row {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.checkbox-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
  color: var(--ink-secondary);
}

.share-error {
  font-size: 12px;
  color: var(--gravity-re);
}

.ed-link-action.danger {
  color: var(--gravity-re);
}

/* Editorial Footer Actions */
.pane-actions {
  padding-top: 20px;
  border-top: 1px solid var(--hairline);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.full-w {
  width: 100%;
}

.retake-link {
  align-self: flex-start;
  margin-top: 4px;
}

.disclaimer {
  font-family: var(--font-body);
  font-size: 11px;
  line-height: 1.65;
  color: var(--ink-muted);
}

.mobile-only {
  display: none;
}

/* ============================================================================
   MOBILE VERTICAL IMMERSIVE RESULT LAYOUT (< 960px)
   Title -> Signature -> Declaration -> 44dvh Cosmos -> Top 3 -> 5 Chapters -> 7D -> Fixed Bottom Bar
   ============================================================================ */
@media (max-width: 959px) {
  .desktop-only {
    display: none !important;
  }

  .mobile-only {
    display: flex;
  }

  .portrait-workspace {
    display: block;
    overflow-y: auto;
    overflow-x: clip;
    -webkit-overflow-scrolling: touch;
    touch-action: pan-y;
    padding-bottom: calc(86px + env(safe-area-inset-bottom));
  }

  .mobile-hero {
    flex-direction: column;
    gap: 8px;
    padding: 20px 20px 18px;
    background: var(--bg-void);
  }

  .sig-title {
    font-size: clamp(24px, 7vw, 32px);
  }

  .sig-declaration {
    font-size: 14px;
    line-height: 1.68;
  }

  .cosmos-stage-pane {
    width: 100%;
    height: clamp(290px, 44dvh, 410px);
    border-top: 1px solid var(--hairline-subtle);
    border-bottom: 1px solid var(--hairline-subtle);
  }

  .stage-legend {
    top: 10px;
    left: 14px;
    right: 14px;
    gap: 4px 12px;
  }

  .legend-item {
    font-size: 10px;
  }

  .stage-controls {
    left: 12px;
    right: 12px;
    bottom: 10px;
  }

  .ctrl-item {
    height: 28px;
    padding: 0 8px;
    font-size: 8.5px;
    letter-spacing: 0.1em;
  }

  .editorial-pane {
    height: auto;
    overflow: visible;
    border-left: none;
    background: var(--bg-void);
    padding: 22px 20px 28px;
    gap: 24px;
  }

  .pane-actions {
    display: none;
  }

  .mobile-bottom-bar {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 36;
    display: grid;
    grid-template-columns: 1fr 1.35fr;
    gap: 10px;
    padding: 12px 20px max(14px, env(safe-area-inset-bottom));
    background: rgba(8, 10, 15, 0.94);
    backdrop-filter: blur(16px);
    -webkit-backdrop-filter: blur(16px);
    border-top: 1px solid var(--hairline);
  }

  .m-bar-btn {
    width: 100%;
    min-height: 44px;
    padding: 0 12px;
    font-size: 10px;
    letter-spacing: 0.12em;
  }

  .chapter-rail {
    top: 0;
    margin: -18px -20px 6px;
    padding: 10px 20px;
  }
}

/* ============================================================================
   V4 & INTERACTION UPGRADE: STICKY CHAPTER RAIL, ACCORDIONS & SOUNDTRACK STRIP
   ============================================================================ */
.chapter-rail {
  position: sticky;
  top: -32px;
  z-index: 10;
  margin: -32px calc(clamp(24px, 2.4vw, 38px) * -1) 0;
  padding: 12px clamp(24px, 2.4vw, 38px) 10px;
  background: rgba(13, 16, 23, 0.92);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border-bottom: 1px solid var(--hairline-subtle);
}

.chapter-rail-progress {
  position: absolute;
  left: 0;
  right: 0;
  bottom: -1px;
  height: 1.5px;
  background: var(--ink-accent);
  transform-origin: left center;
  transition: transform 90ms linear;
}

.chapter-rail-items {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.rail-chip {
  flex: 1;
  min-height: 28px;
  background: transparent;
  border: 1px solid transparent;
  border-radius: var(--radius-xs);
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.14em;
  color: var(--ink-muted);
  cursor: pointer;
  transition:
    color var(--dur-hover) ease-out,
    border-color var(--dur-hover) ease-out,
    background-color var(--dur-hover) ease-out,
    transform var(--dur-press) ease-out;
}

@media (hover: hover) {
  .rail-chip:hover {
    color: var(--ink-primary);
    background: var(--surface-hover);
  }
}

.rail-chip:active {
  transform: scale(0.96);
}

.rail-chip.active {
  color: var(--ink-accent);
  border-color: var(--hairline-accent);
  background: rgba(197, 169, 135, 0.08);
}

.v4-signature-block {
  padding-top: 20px;
  border-top: 1px solid var(--hairline);
}

.v4-context-note {
  padding: 10px 12px;
  border-left: 1.5px solid var(--hairline-accent);
  background: rgba(197, 169, 135, 0.05);
  font-family: var(--font-body);
  font-size: 12.5px;
  line-height: 1.65;
  color: var(--ink-secondary);
}

.v4-sig-headline {
  font-family: var(--font-body);
  font-size: 17px;
  font-weight: 500;
  line-height: 1.45;
  color: var(--ink-primary);
}

.v4-accordions {
  display: flex;
  flex-direction: column;
  border-top: 1px solid var(--hairline-subtle);
}

.ed-accordion {
  border-bottom: 1px solid var(--hairline-subtle);
}

.ed-accordion-sum {
  list-style: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 2px;
  font-family: var(--font-body);
  font-size: 13px;
  color: var(--ink-primary);
  cursor: pointer;
  transition: color var(--dur-hover) ease-out;
}

.ed-accordion-sum::-webkit-details-marker {
  display: none;
}

@media (hover: hover) {
  .ed-accordion-sum:hover {
    color: var(--ink-accent);
  }
}

.acc-plus {
  font-family: var(--font-mono);
  font-size: 13px;
  color: var(--ink-muted);
  transition: transform 200ms var(--ease-spring), color 180ms ease-out;
}

.ed-accordion[open] .acc-plus {
  transform: rotate(45deg);
  color: var(--ink-accent);
}

.ed-accordion-body {
  padding: 0 2px 14px;
  font-family: var(--font-body);
  font-size: 13px;
  line-height: 1.78;
  color: var(--ink-secondary);
}

.chapter-reflection {
  padding-left: 12px;
  border-left: 1px solid var(--hairline-accent);
  font-family: var(--font-body);
  font-size: 13px;
  line-height: 1.68;
  color: var(--ink-accent);
}

.closer-look-section {
  padding-top: 22px;
  border-top: 1px solid var(--hairline-accent);
}

.closer-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--hairline-subtle);
}

.closer-card:last-child {
  padding-bottom: 0;
  border-bottom: none;
}

.dist-markers {
  font-family: var(--font-mono);
  font-size: 10px;
  color: var(--ink-accent);
  letter-spacing: 0.08em;
}

/* Astrometric Theme Soundtrack Strip */
.soundtrack-strip {
  padding: 18px 16px;
  background: var(--bg-surface);
  border: 1px solid var(--hairline);
  border-radius: var(--radius-xs);
  gap: 12px;
}

.soundtrack-body {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.soundtrack-lyric {
  font-family: var(--font-body);
  font-size: 14px;
  line-height: 1.72;
  color: var(--ink-primary);
}

.soundtrack-credit {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.12em;
  color: var(--ink-muted);
}

.soundtrack-swap-btn {
  align-self: flex-start;
  color: var(--ink-accent);
}

.eq-bars {
  display: inline-flex;
  align-items: flex-end;
  gap: 2.5px;
  height: 12px;
}

.eq-bars span {
  width: 2px;
  background: var(--ink-accent);
  opacity: 0.72;
  animation: eqPulse 1.6s ease-in-out infinite;
}

.eq-bars span:nth-child(1) {
  height: 5px;
  animation-delay: 0s;
}
.eq-bars span:nth-child(2) {
  height: 11px;
  animation-delay: 0.25s;
}
.eq-bars span:nth-child(3) {
  height: 7px;
  animation-delay: 0.5s;
}
.eq-bars span:nth-child(4) {
  height: 9px;
  animation-delay: 0.75s;
}

@keyframes eqPulse {
  0%,
  100% {
    transform: scaleY(0.45);
    transform-origin: bottom;
  }
  50% {
    transform: scaleY(1);
    transform-origin: bottom;
  }
}

@media (prefers-reduced-motion: reduce) {
  .eq-bars span {
    animation: none !important;
  }
}
</style>
