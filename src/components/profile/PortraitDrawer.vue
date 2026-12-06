<script setup lang="ts">
import { computed, ref, watch, onMounted } from 'vue'
import { JOURNEY_COPY } from '../../data/productJourneyCopy'
import GravityPolarDiagram, {
  type PolarGravityAxis,
} from './GravityPolarDiagram.vue'
import {
  COSMIC_SIGNATURE_COPY_V4,
  SIGNATURE_DETAIL_LABELS,
} from '../../data/cosmicSignatureCopyV4'
import { GRAVITIES, PULLS, rank, type Pull } from '../../data/psychology/model'
import { QUESTION_BANK_V4 } from '../../data/questionnaire/questionBankV4'
import { BODY_FOR_PULL } from '../../data/assetSlots'
import { CELESTIAL_BODY_MAP } from '../../data/celestialBodies'
import { COSMIC_SIGNATURE_MAP } from '../../data/cosmicSignatures'
import { COSMIC_CONCEPTS } from '../../data/cosmos/cosmicConcepts'
import { REPORT_SUPPLEMENT_COPY } from '../../data/portrait/reportSupplementCopy'
import { findPersonalTrack } from '../../data/personalLyricLibrary'
import { displayTrackText } from '../../engine/profile/lyricSelectionV4'
import { atlasVisualProfile } from '../../engines/atlas/visual'
import type {
  V4PortraitResult,
  AtlasModule,
} from '../../engines/atlas/portraitEngine'
import type {
  BodyTelemetryItem,
  CelestialBodyId,
  VisualLayersConfig,
} from '../../types/universe'
const props = defineProps<{
  open: boolean
  portraitV4: V4PortraitResult | null
  selectedBody: BodyTelemetryItem | null
  isRunning: boolean
  layers: VisualLayersConfig
  zoomPercent: string
  hasIncomingInvite?: boolean
}>()
const emit = defineEmits<{
  (e: 'close'): void
  (e: 'universe-host', host: HTMLElement | null): void
  (e: 'open-poster'): void
  (e: 'open-connections'): void
  (e: 'retake'): void
  (e: 'select-body', id: CelestialBodyId | null): void
  (e: 'toggle-play'): void
  (e: 'resume-playback'): void
  (e: 'toggle-trails'): void
  (e: 'toggle-field'): void
  (e: 'toggle-labels'): void
  (e: 'reset-view'): void
  (e: 'zoom-in'): void
  (e: 'zoom-out'): void
  (e: 'observe', chapter: AtlasModule): void
}>()
const universeHost = ref<HTMLElement | null>(null),
  editorialPaneRef = ref<HTMLElement | null>(null),
  workspaceRef = ref<HTMLElement | null>(null)
watch(universeHost, (host) => emit('universe-host', host), { immediate: true })
// Gradual, one-time copy reveal inside this portrait only.
watch(workspaceRef, (host, _previous, onCleanup) => {
  if (host) emit('resume-playback')
  if (!host || typeof IntersectionObserver === 'undefined' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue
      ;(entry.target as HTMLElement).dataset.portraitReveal = 'visible'
      observer.unobserve(entry.target)
    }
  }, { root: host, threshold: 0.02 })
  host.querySelectorAll<HTMLElement>([
    '.mobile-hero > :not(.hero-soundtrack)', '.hero-soundtrack',
    '.pane-hero > *', '.mobile-report-context > *', '.editorial-pane > .ed-section', '.ed-chapter',
  ].join(',')).forEach((element) => {
    element.dataset.portraitReveal = 'pending'
    observer.observe(element)
  })
  onCleanup(() => observer.disconnect())
}, { flush: 'post' })

watch(workspaceRef, (host, _previous, onCleanup) => {
  const summary = host?.querySelector<HTMLElement>('.mobile-hero')
  if (!host || !summary || typeof ResizeObserver === 'undefined') return
  const update = () => host.style.setProperty('--portrait-summary-height', `${summary.offsetHeight}px`)
  const observer = new ResizeObserver(update)
  observer.observe(summary)
  update()
  onCleanup(() => observer.disconnect())
}, { flush: 'post' })
const readProgress = ref(0),
  activeChapterIdx = ref(0),
  liveAnnouncement = ref('')
const visual = computed(() =>
  props.portraitV4 ? atlasVisualProfile(props.portraitV4) : null!,
)
const GRAVITY_DEFINITIONS_V4 = Object.fromEntries(
  PULLS.map((id) => [
    id,
    { name: GRAVITIES[id].nameZh, meaning: GRAVITIES[id].meaning },
  ]),
) as Record<Pull, { name: string; meaning: string }>
const V4_QUESTION_MAP = Object.fromEntries(
  QUESTION_BANK_V4.questions.map((q) => [
    q.questionId,
    {
      title: q.title,
      options: q.options.map((o) => ({ id: o.optionId, text: o.optionText })),
    },
  ]),
) as Record<string, { title: string; options: { id: string; text: string }[] }>
const v4Signature = computed(() =>
  props.portraitV4
    ? COSMIC_SIGNATURE_COPY_V4[props.portraitV4.cosmicSignature]
    : null,
)
const v4Song = computed(() =>
  props.portraitV4
    ? findPersonalTrack(
        props.portraitV4.cosmicSignature,
        props.portraitV4.selectedLyricId,
      )
    : null,
)
const activeCosmicId = computed(() => props.portraitV4?.cosmicId ?? '')
const activeSignatureMeta = computed(() => {
  const r = props.portraitV4
  if (!r) return null
  const c = COSMIC_SIGNATURE_MAP[r.cosmicSignature]
  return {
    index: c.index,
    nameEn: c.nameEn,
    subtitle: v4Signature.value?.[1] ?? c.nameZh,
    declaration: r.personalStatement,
  }
})
const actualPull = computed(() =>
  props.portraitV4?.actualSelfProfile.activeWeight
    ? rank(props.portraitV4.actualSelfProfile.normalized)[0]
    : null,
)
const selectedPull = computed(() =>
  PULLS.find((p) => BODY_FOR_PULL[p] === props.selectedBody?.id),
)
const selectedPullMeaning = computed(() =>
  selectedPull.value ? GRAVITIES[selectedPull.value].meaning : '',
)
const selectedPullQuote = computed(
  () =>
    props.portraitV4?.portraitModules.find(
      (m) =>
        m.moduleId === 'coreGravity' &&
        m.evidence.supportingSignals.some(
          (s) => s.gravityId === selectedPull.value,
        ),
    )?.body ?? '',
)
function focusBody(id: CelestialBodyId) {
  emit('select-body', id)
}
const v4SortedRows = computed(() =>
  props.portraitV4
    ? rank(props.portraitV4.gravityProfile).map((id) => ({
        id,
        bodyId: BODY_FOR_PULL[id],
        name: GRAVITIES[id].nameZh,
        meaning: GRAVITIES[id].meaning,
        color: CELESTIAL_BODY_MAP[BODY_FOR_PULL[id]].color,
        score: props.portraitV4!.gravityProfile[id],
        markers: [
          visual.value.idealProfile.pull === id ? '◇' : '',
          actualPull.value === id ? '↗' : '',
          visual.value.protectionProfile.pull === id ? '⊙' : '',
        ].filter(Boolean),
      }))
    : [],
)
const v4TopThree = computed(() =>
  v4SortedRows.value.slice(0, 3).map((r, i) => ({
    ...r,
    role: ['核心主引力', '次级引力', '第三引力'][i],
    roleEn: ['PRIMARY', 'SECONDARY', 'TERTIARY'][i],
  })),
)
const polarAxes = computed<PolarGravityAxis[]>(() =>
  v4SortedRows.value
    .slice()
    .sort((a, b) => PULLS.indexOf(a.id) - PULLS.indexOf(b.id))
    .map((r) => ({ ...r, nameZh: r.name })),
)
const v4Chapters = computed(
  () =>
    props.portraitV4?.portraitModules
      .filter((m) => m.moduleId !== 'cosmicSignature')
      .map((m, i) => ({
        num: String(i + 1).padStart(2, '0'),
        key: m.moduleId,
        anchorId: `portrait-chapter-${i + 1}`,
        labelEn: COSMIC_CONCEPTS[m.moduleId]?.englishName ?? m.moduleId,
        labelZh: COSMIC_CONCEPTS[m.moduleId]?.chineseName ?? m.title,
        variant:
          m.moduleId === 'coreGravity'
            ? 'center'
            : m.moduleId === 'gravityDistortion'
              ? 'tension'
              : m.moduleId === 'nextTrajectory'
                ? 'next'
                : 'orbital',
        chapter: {
          ...m,
          headline: m.title,
          deeperInsight: '',
          reflection: '',
          evidenceQuestionIds: m.evidence.supportingQuestionIds,
        },
        isLinkedToSelection:
          !!selectedPull.value &&
          m.evidence.supportingSignals.some(
            (s) => s.gravityId === selectedPull.value,
          ),
        module: m,
      })) ?? [],
)
const chapterNavItems = computed(() =>
  v4Chapters.value.map((c) => ({
    num: c.num,
    anchorId: c.anchorId,
    title: c.labelZh,
  })),
)
function updateScrollTelemetry(el: HTMLElement | null) {
  if (!el) return
  readProgress.value = Math.min(
    1,
    el.scrollTop / Math.max(1, el.scrollHeight - el.clientHeight),
  )
  let i = 0
  chapterNavItems.value.forEach((c, n) => {
    if (
      (document.getElementById(c.anchorId)?.getBoundingClientRect().top ??
        Infinity) <=
      el.getBoundingClientRect().top + 110
    )
      i = n
  })
  activeChapterIdx.value = i
}
function onPaneScroll() {
  updateScrollTelemetry(editorialPaneRef.value)
}
function onWorkspaceScroll() {
  if (window.innerWidth < 960) updateScrollTelemetry(workspaceRef.value)
}
function jumpToChapter(id: string, index: number) {
  activeChapterIdx.value = index
  document.getElementById(id)?.scrollIntoView({
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 'auto'
      : 'smooth',
    block: 'start',
  })
  const c = v4Chapters.value[index]
  if (c) emit('observe', c.module)
  liveAnnouncement.value = `跳转至第 ${index + 1} 章`
}
onMounted(onPaneScroll)
const profileLayers = computed(() =>
  props.portraitV4
    ? [
        { name: 'DESIRE · 渴望', profile: props.portraitV4.desireScores },
        {
          name: 'SENSITIVITY · 敏感点',
          profile: props.portraitV4.sensitivityScores,
        },
        {
          name: 'PROTECTION · 保护方式',
          profile: props.portraitV4.protectionScores,
        },
        { name: 'ACTION · 现实行动', profile: props.portraitV4.actionScores },
        {
          name: 'ACTUAL SELF · 现实自我',
          profile: props.portraitV4.actualSelfProfile,
        },
        {
          name: 'IDEAL SELF · 理想自我',
          profile: props.portraitV4.idealSelfProfile,
        },
        {
          name: 'OUGHT SELF · 应然自我',
          profile: props.portraitV4.oughtSelfProfile,
        },
      ]
    : [],
)
</script>

<template>
  <Transition name="portrait-reveal">
    <div
      v-if="open && portraitV4"
      id="portrait-drawer"
      ref="workspaceRef"
      class="portrait-workspace"
      aria-label="Personal Gravity inner portrait"
      @scroll.passive="onWorkspaceScroll"
    >
      <!-- Persistent Screen-Reader Live Region (Mounted Empty First — better-accessibility) -->
      <span class="sr-only" role="status" aria-live="polite">{{ liveAnnouncement }}</span>

      <!-- LEFT 68% DESKTOP / FIRST-SCREEN OVERVIEW MOBILE: LIVE INTERACTIVE COSMOS STAGE -->
      <section class="cosmos-stage-pane" aria-label="Interactive Personal Universe">
        <div ref="universeHost" class="universe-host-frame" />

        <!-- Subtle Orbit Legend Overlay (Desktop Only — keeps mobile stage clean) -->
        <div v-if="portraitV4" class="stage-legend desktop-only">
          <span class="legend-item">
            <span class="legend-glyph">◇</span>
            <span>理想 · {{ GRAVITY_DEFINITIONS_V4[visual.idealProfile.pull].name }}</span>
          </span>
          <span v-if="actualPull" class="legend-item">
            <span class="legend-glyph">↗</span>
            <span>近期 · {{ GRAVITY_DEFINITIONS_V4[actualPull!].name }}</span>
          </span>
          <span class="legend-item">
            <span class="legend-glyph">⊙</span>
            <span>保护 · {{ GRAVITY_DEFINITIONS_V4[visual.protectionProfile.pull].name }}</span>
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

      <!-- Mobile Editorial Hero (Follows the complete live cosmos on portrait screens) -->
      <section v-if="activeSignatureMeta" class="mobile-hero mobile-only">
        <div class="mobile-identity">
          <h1 class="sig-title">{{ activeSignatureMeta.nameEn }}</h1>
          <p class="sig-zh">{{ activeSignatureMeta.subtitle }}</p>
        </div>
        <p v-if="v4Signature" class="sig-definition">{{ v4Signature[2] }}</p>
        <p v-if="activeSignatureMeta.declaration" class="sig-declaration">
          {{ activeSignatureMeta.declaration }}
        </p>

        <!-- Mobile Theme Soundtrack (Below Live Star Map) -->
        <div v-if="v4Song" class="soundtrack-strip hero-soundtrack">
          <div class="sec-head">
            <span class="kicker-mono">THEME SOUNDTRACK · 画像主题曲</span>
            <div class="eq-bars" aria-hidden="true">
              <span /><span /><span /><span />
            </div>
          </div>
          <div class="soundtrack-title-row">
            <span class="soundtrack-song">♪ 《{{ v4Song.songTitle }}》</span>
            <span class="soundtrack-artist">{{ v4Song.artist }}</span>
          </div>
          <p v-if="v4Song.lyricExcerpt" class="soundtrack-lyric">“{{ v4Song.lyricExcerpt }}”</p>
          <p v-else class="soundtrack-lyric">{{ displayTrackText(v4Song) }}</p>
        </div>
      </section>

      <section v-if="activeSignatureMeta" class="mobile-report-context mobile-only">
        <div class="hero-kicker-row">
          <span class="kicker-mono">{{ portraitV4 && !v4Signature ? 'INNER PORTRAIT' : 'COSMIC SIGNATURE' }} · {{ activeSignatureMeta.index }}</span>
          <span class="kicker-id">{{ activeCosmicId }}</span>
        </div>
        <p class="kicker-mono">{{ JOURNEY_COPY.report.eyebrow }}</p>
        <p class="report-introduction">{{ JOURNEY_COPY.report.introduction }}</p>
        <p v-if="v4Song?.originalNote" class="soundtrack-note">{{ v4Song.originalNote }}</p>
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

        <!-- Desktop Hero Header (Hidden on mobile since mobile-hero follows canvas) -->
        <header v-if="activeSignatureMeta" class="pane-hero desktop-only">
          <div class="hero-kicker-row">
            <span class="kicker-mono">{{ portraitV4 && !v4Signature ? 'INNER PORTRAIT' : 'COSMIC SIGNATURE' }} · {{ activeSignatureMeta.index }}</span>
            <span class="kicker-id">{{ activeCosmicId }}</span>
          </div>
          <p class="kicker-mono">{{ JOURNEY_COPY.report.eyebrow }}</p>
        <p class="report-introduction">{{ JOURNEY_COPY.report.introduction }}</p>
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

        <!-- V4 Astrometric Theme Song Soundtrack Strip (Elevated to top of Editorial Pane on Desktop) -->
        <section v-if="portraitV4 && v4Song" class="ed-section soundtrack-strip desktop-only">
          <div class="sec-head">
            <span class="kicker-mono">THEME SOUNDTRACK · 画像主题曲</span>
            <div class="eq-bars" aria-hidden="true">
              <span /><span /><span /><span />
            </div>
          </div>
          <div class="soundtrack-body">
            <div class="soundtrack-title-row">
              <span class="soundtrack-song">♪ 《{{ v4Song.songTitle }}》</span>
              <span class="soundtrack-artist">{{ v4Song.artist }}</span>
            </div>
            <p v-if="v4Song.lyricExcerpt" class="soundtrack-lyric">“{{ v4Song.lyricExcerpt }}”</p>
            <p v-else class="soundtrack-lyric">{{ displayTrackText(v4Song) }}</p>
            <p v-if="v4Song.originalNote" class="soundtrack-note">{{ v4Song.originalNote }}</p>
          </div>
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
              <span v-if="portraitV4.classification.fit === 'limited'" class="sec-accent">近似形态</span>
            </div>
            <p v-if="portraitV4.classification.fit === 'limited'" class="chapter-copy">
              {{ REPORT_SUPPLEMENT_COPY.limitedSignature }}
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
          <section class="chapters-stack" aria-label="Inner Portrait Chapters">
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
              <div class="chapter-header" @click="emit('observe', item.module)">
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
          <section v-if="portraitV4.specialDiscoveries.length" class="ed-section closer-look-section">
            <div class="sec-head">
              <span class="kicker-mono">A CLOSER LOOK · 深层发现</span>
            </div>
            <article v-for="finding in portraitV4.specialDiscoveries" :key="finding.copyId" class="closer-card">
              <h3 class="chapter-headline">{{ finding.title }}</h3>
              <p class="chapter-copy">{{ finding.body }}</p>
              <details v-if="finding.evidence.supportingQuestionIds.length" class="chapter-evidence">
                <summary>查看观测依据 · {{ finding.evidence.supportingQuestionIds.length }} 项线索</summary>
                <ul>
                  <li v-for="id in finding.evidence.supportingQuestionIds" :key="id">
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

          <section class="ed-section">
            <div class="sec-head"><span class="kicker-mono">INDEPENDENT OBSERVATIONS · 独立观察窗口</span></div>
            <details v-for="layer in profileLayers" :key="layer.name" class="ed-accordion">
              <summary class="ed-accordion-sum"><span>{{ layer.name }}</span><span class="acc-plus">+</span></summary>
              <div class="dist-list">
                <div v-for="id in PULLS" :key="id" class="dist-row">
                  <button class="dist-trigger" type="button" @click="focusBody(BODY_FOR_PULL[id])">
                    <div class="dist-meta"><span class="dist-name">{{ GRAVITIES[id].nameZh }}</span><span class="dist-val">{{ layer.profile.normalized[id].toFixed(1) }}%</span></div>
                    <div class="dist-track"><div class="dist-fill" :style="{width:layer.profile.normalized[id]+'%',backgroundColor:CELESTIAL_BODY_MAP[BODY_FOR_PULL[id]].color}" /></div>
                  </button>
                </div>
              </div>
            </details>
          </section>
        </template>

        <section v-if="portraitV4" class="ed-section invite-callout">
          <span class="kicker-mono">{{ JOURNEY_COPY.invitation.eyebrow }}</span>
          <h2 class="chapter-headline">{{ JOURNEY_COPY.invitation.title }}</h2>
          <p v-for="line in JOURNEY_COPY.invitation.paragraphs" :key="line" class="chapter-copy">{{ line }}</p>
          <button id="btn-invite-connection" type="button" class="ed-btn-ghost full-w" @click="emit('open-connections')">{{ JOURNEY_COPY.invitation.cta }}</button>
        </section>
        <section class="ed-section report-closing">
          <p v-for="line in JOURNEY_COPY.report.closing" :key="line" class="chapter-copy">{{ line }}</p>
        </section>
        <!-- Desktop Primary Editorial Actions -->
        <section class="pane-actions">
          <button
            id="btn-open-poster"
            type="button"
            class="ed-btn-primary full-w"
            @click="emit('open-poster')"
          >
            {{ JOURNEY_COPY.report.save }}
          </button>

          <button
            id="btn-retake-test"
            type="button"
            class="ed-link-action retake-link"
            @click="emit('retake')"
          >
            {{ JOURNEY_COPY.report.retake }}
          </button>
        </section>
      </aside>

      <!-- Mobile Lightweight Fixed Bottom Action Bar (Safe-Area Aware) -->
      <footer class="mobile-bottom-bar mobile-only">
        <button type="button" class="ed-btn-ghost m-bar-btn" @click="emit('open-poster')">
          {{ JOURNEY_COPY.report.save }}
        </button>
        <button
          v-if="portraitV4"
          type="button"
          class="ed-btn-primary m-bar-btn"
          @click="emit('open-connections')"
        >
          {{ JOURNEY_COPY.invitation.cta }}
        </button>
        <button
          v-else
          type="button"
          class="ed-btn-primary m-bar-btn"
          @click="emit('retake')"
        >
          {{ JOURNEY_COPY.report.retake }}
        </button>
      </footer>
    </div>
  </Transition>
</template>

<style scoped>
/* Scoped to the final portrait; the universe retains its own animation. */
.portrait-reveal-enter-active { animation: portraitWorkspaceAppear 1000ms ease-out both; }
.portrait-reveal-leave-active { transition: opacity 240ms ease-out; }
.portrait-reveal-leave-to { opacity: 0; }
@keyframes portraitWorkspaceAppear {
  from { opacity: 0; }
  to { opacity: 1; }
}
[data-portrait-reveal] {
  transition: opacity 1200ms ease-out, transform 1400ms cubic-bezier(0.22, 1, 0.36, 1);
  transition-delay: var(--portrait-copy-delay, 80ms);
}
[data-portrait-reveal="pending"] { opacity: 0; transform: translateY(6px); }
[data-portrait-reveal="visible"] { opacity: 1; transform: none; }
.sig-title { --portrait-copy-delay: 180ms; }
.sig-zh { --portrait-copy-delay: 280ms; }
.sig-declaration { --portrait-copy-delay: 400ms; }
.hero-soundtrack { --portrait-copy-delay: 520ms; }
[data-portrait-reveal]:focus-within { opacity: 1; transform: none; transition: none; }
@media (prefers-reduced-motion: reduce) {
  .portrait-reveal-enter-active { animation: none; }
  .portrait-reveal-leave-active, [data-portrait-reveal] { transition: none; }
  [data-portrait-reveal] { opacity: 1; transform: none; }
}

.report-introduction {font-family:var(--font-body);font-size:13px;color:var(--ink-secondary);line-height:1.8;margin:12px 0 20px;}
.report-closing p {margin-bottom:12px;}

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
   First screen: Cosmos + Signature / Definition / Declaration / Lyrics; details below
   ============================================================================ */
@media (max-width: 959px) {
  .desktop-only {
    display: none !important;
  }

  .mobile-only {
    display: flex;
  }

  .portrait-workspace {
    --portrait-actions-height: calc(57px + max(14px, env(safe-area-inset-bottom)));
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

  .mobile-hero {
    gap: 8px;
    padding: 14px 20px 16px;
  }
  .mobile-identity {
    --portrait-copy-delay: 180ms;
    display: flex;
    align-items: baseline;
    flex-wrap: wrap;
    gap: 4px 12px;
  }
  .mobile-identity .sig-title { font-size: clamp(18px, 5vw, 23px); margin: 0; }
  .mobile-identity .sig-zh { margin: 0; }
  .sig-definition {
    font-family: var(--font-body);
    font-size: 12px;
    line-height: 1.5;
    color: var(--ink-secondary);
    margin: 0;
  }
  .mobile-hero .sig-declaration { margin: 0; font-size: 13px; line-height: 1.55; }
  .mobile-hero .hero-soundtrack { margin: 2px 0 0; padding: 10px 12px; }
  .mobile-hero .hero-soundtrack .sec-head { margin-bottom: 6px; }
  .mobile-hero .soundtrack-title-row { flex-wrap: wrap; gap: 3px 10px; }
  .mobile-hero .soundtrack-song { font-size: 13px; }
  .mobile-hero .soundtrack-artist { font-size: 10px; }
  .mobile-hero .soundtrack-lyric { margin: 6px 0 0; font-size: 14px; line-height: 1.5; }
  .mobile-report-context { flex-direction: column; gap: 8px; padding: 20px; }
  .mobile-report-context .report-introduction { margin: 0; }

  .sig-title {
    font-size: clamp(24px, 7vw, 32px);
  }

  .sig-declaration {
    font-size: 14px;
    line-height: 1.68;
  }

  .cosmos-stage-pane {
    width: 100%;
    height: max(140px, calc(100dvh - var(--nav-height) - env(safe-area-inset-top) - var(--portrait-actions-height) - var(--portrait-summary-height, 280px)));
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
  padding: 16px 16px;
  background: var(--bg-surface);
  border: 1px solid var(--hairline);
  border-left: 2px solid var(--ink-accent);
  border-radius: var(--radius-xs);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.hero-soundtrack {
  margin-top: 10px;
  padding: 13px 14px;
  gap: 8px;
}

.soundtrack-body {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.soundtrack-title-row {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px 12px;
}

.soundtrack-song {
  font-family: var(--font-display-zh, var(--font-body));
  font-size: 14px;
  font-weight: 500;
  color: var(--ink-accent);
  letter-spacing: 0.02em;
}

.soundtrack-artist {
  font-family: var(--font-mono);
  font-size: 10.5px;
  letter-spacing: 0.1em;
  color: var(--ink-secondary);
}

.soundtrack-lyric {
  font-family: var(--font-body);
  font-size: 14.5px;
  line-height: 1.68;
  color: var(--ink-primary);
  margin: 0;
}

.soundtrack-note {
  font-family: var(--font-body);
  font-size: 12.5px;
  line-height: 1.6;
  color: var(--ink-secondary);
  margin: 0;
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
@media (max-width: 959px) and (max-height: 700px) {
  .mobile-hero { gap: 6px; padding: 10px 16px 12px; }
  .mobile-identity { gap: 2px 8px; }
  .mobile-identity .sig-title { font-size: 18px; letter-spacing: 0.07em; }
  .mobile-hero .hero-soundtrack { padding: 8px 10px; }
  .mobile-hero .soundtrack-lyric { font-size: 13px; line-height: 1.45; }
}
</style>
