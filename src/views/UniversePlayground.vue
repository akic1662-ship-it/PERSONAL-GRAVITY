<script setup lang="ts">
import { computed, ref, shallowRef, onMounted, onBeforeUnmount } from 'vue'
import EditorialNav, {
  type EditorialNavTarget,
} from '../components/layout/EditorialNav.vue'
import ConnectionsPanel from '../components/profile/ConnectionsPanel.vue'
import LandingHeroOverlay from '../components/profile/LandingHeroOverlay.vue'
import PortraitDrawer from '../components/profile/PortraitDrawer.vue'
import QuestionnaireOverlay from '../components/profile/QuestionnaireOverlay.vue'
import ShareCardModal from '../components/profile/ShareCardModal.vue'
import UniverseCanvas from '../components/universe/UniverseCanvas.vue'
import BodyInspector from '../components/universe/BodyInspector.vue'
import BottomToolbar from '../components/universe/BottomToolbar.vue'
import SignatureLabDrawer from '../components/universe/SignatureLabDrawer.vue'
import TechnogenicPrototypeLab from '../components/universe/TechnogenicPrototypeLab.vue'
import {
  DEFAULT_SIMULATION_PARAMS,
  DEFAULT_VISUAL_LAYERS,
} from '../data/celestialBodies'
import {
  COSMIC_SIGNATURE_MAP,
  DEFAULT_DIMENSION_SCORES,
} from '../data/cosmicSignatures'
import { GRAVITIES } from '../data/psychology/model'
import { BODY_FOR_PULL, PULL_FOR_BODY } from '../data/assetSlots'
import { COSMIC_CONCEPTS } from '../data/cosmos/cosmicConcepts'
import {
  buildAtlas,
  type V4PortraitResult,
  type AtlasModule,
} from '../engines/atlas/portraitEngine'
import {
  loadSession,
  saveSession,
  freshSession,
  cleanOldBrowserData,
} from '../engines/atlas/session'
import type { Answers } from '../engines/atlas/gravityEngine'
import { atlasVisualProfile } from '../engines/atlas/visual'
import {
  fetchInvitation,
  validInvitationId,
} from '../engine/profile/pairingClient'
import { compatiblePair, type Invitation } from '../engine/profile/pairing'
import {
  personalTracks,
  findPersonalTrack,
  PREVIOUS_PERSONAL_LYRIC_LIBRARY,
} from '../data/personalLyricLibrary'
import type { UniverseSimulation } from '../engine/UniverseSimulation'
import {
  calculationStage,
  observationProgress,
} from '../data/productJourneyCopy'
import { DEFAULT_MOTION_CONFIG } from '../engine/motion/motionConfig'
import type { RevealMode } from '../engine/motion/motionConfig'
import type {
  CelestialBodyId,
  CosmicSignatureId,
  DimensionScores,
  SimulationTelemetry,
  VisualLayersConfig,
} from '../types/universe'
const mode = ref<
  'landing' | 'briefing' | 'questionnaire' | 'result' | 'connections' | 'lab'
>('landing')
const portraitV4 = shallowRef<V4PortraitResult | null>(null),
  simulationRef = shallowRef<UniverseSimulation | null>(null)
const incomingInvite = ref<Invitation | null>(null)
const shareNotice = ref<{ kind: 'error'; message: string } | null>(null)
const portraitOpen = ref(true),
  portraitUniverseHost = ref<HTMLElement | null>(null),
  posterModalOpen = ref(false),
  labOpen = ref(false),
  prototypeLabOpen = ref(false),
  connectionsCount = ref(0)
const layers = ref<VisualLayersConfig>({ ...DEFAULT_VISUAL_LAYERS }),
  dimensionScores = ref<DimensionScores>({ ...DEFAULT_DIMENSION_SCORES })
const telemetry = ref<SimulationTelemetry>({
  isRunning: true,
  isPausedByVisibility: false,
  elapsedTime: 0,
  seed: DEFAULT_SIMULATION_PARAMS.seed,
  signature: DEFAULT_SIMULATION_PARAMS.signature,
  zoom: 1,
  selectedBodyId: null,
  hoveredBodyId: null,
  bodies: [],
  totalKineticEnergy: 0,
  systemBoundsRadius: 0,
  reveal: {
    isActive: false,
    stage: 'COMPLETE',
    stageLabel: '',
    progress: 1,
    uiRevealProgress: 1,
  },
})
const selectedBody = computed(
  () =>
    telemetry.value.bodies.find(
      (b) => b.id === telemetry.value.selectedBodyId,
    ) ?? null,
)
const activeSignatureConfig = computed(
  () => COSMIC_SIGNATURE_MAP[telemetry.value.signature],
)
const activeCosmicId = computed(() => portraitV4.value?.cosmicId ?? null)
const savedArchive = computed(() =>
  portraitV4.value
    ? {
        cosmicId: portraitV4.value.cosmicId,
        signatureName:
          COSMIC_SIGNATURE_MAP[portraitV4.value.cosmicSignature].nameEn,
        signatureSubtitle:
          COSMIC_SIGNATURE_MAP[portraitV4.value.cosmicSignature].nameZh,
      }
    : null,
)
const zoomPercent = computed(() => `${Math.round(telemetry.value.zoom * 100)}%`)
const formattedEpoch = computed(
  () => `T+${telemetry.value.elapsedTime.toFixed(1).padStart(6, '0')}`,
)
const statusText = computed(() =>
  telemetry.value.isPausedByVisibility
    ? 'STANDBY'
    : telemetry.value.isRunning
      ? 'RUNNING'
      : 'PAUSED',
)
const isRevealing = computed(() => telemetry.value.reveal.isActive)
const uiRevealOpacity = computed(() => telemetry.value.reveal.uiRevealProgress)
const showStageChrome = computed(
  () => mode.value === 'result' || mode.value === 'lab',
)
const showInteractivePanels = computed(
  () => showStageChrome.value && uiRevealOpacity.value > 0.04,
)
const isSplitPortraitActive = computed(
  () =>
    mode.value === 'result' &&
    portraitOpen.value &&
    showInteractivePanels.value &&
    uiRevealOpacity.value > 0.35 &&
    !!portraitV4.value,
)
const showGlobalEditorialNav = computed(
  () =>
    !prototypeLabOpen.value &&
    (mode.value === 'landing' ||
      mode.value === 'briefing' ||
      mode.value === 'connections' ||
      (mode.value === 'result' && showInteractivePanels.value)),
)
const activeNavTarget = computed<EditorialNavTarget>(() =>
  mode.value === 'landing' || mode.value === 'briefing'
    ? 'home'
    : mode.value === 'connections'
      ? 'connections'
      : mode.value === 'result'
        ? portraitOpen.value
          ? 'portrait'
          : 'universe'
        : 'universe',
)
const fullObservationReveal = ref(false)
const calculationProgress = computed(() =>
  observationProgress(
    'reveal',
    telemetry.value.reveal.progress,
    DEFAULT_MOTION_CONFIG.synthesisDuration,
    DEFAULT_MOTION_CONFIG.revealDuration * 1000,
  ),
)
const loadingCopy = computed(() => calculationStage(calculationProgress.value))
let pendingReveal: RevealMode = 'none'
function onTelemetry(t: SimulationTelemetry) {
  telemetry.value = t
}
function onSimulationReady(sim: UniverseSimulation) {
  simulationRef.value = sim
  if (portraitV4.value) {
    sim.applyPortraitV4(atlasVisualProfile(portraitV4.value), pendingReveal)
    pendingReveal = 'none'
  }
}
function route(next: typeof mode.value) {
  mode.value = next
  const url = new URL(location.href)
  url.searchParams.set(
    'atlas',
    {
      landing: 'home',
      briefing: 'briefing',
      questionnaire: 'test',
      result: 'result',
      connections: 'connections',
      lab: 'lab',
    }[next],
  )
  history.replaceState(null, '', url)
}
function restoreTrack(
  report: V4PortraitResult,
  preserveExistingDefault = false,
) {
  try {
    const saved = localStorage.getItem('pg_atlas21_song_' + report.cosmicId)
    const previousDefault =
      PREVIOUS_PERSONAL_LYRIC_LIBRARY[report.cosmicSignature][
        report.universeSeed % 2
      ]?.lyricId
    const id =
      saved ??
      (preserveExistingDefault ? previousDefault : report.selectedLyricId)
    if (findPersonalTrack(report.cosmicSignature, id))
      report.selectedLyricId = id!
    localStorage.setItem(
      'pg_atlas21_song_' + report.cosmicId,
      report.selectedLyricId,
    )
  } catch {}
}
function showReport(answers: Partial<Answers>, reveal: RevealMode) {
  fullObservationReveal.value = reveal === 'full'
  const r = buildAtlas(answers)
  restoreTrack(r)
  portraitV4.value = r
  portraitOpen.value = true
  pendingReveal = reveal
  route('result')
  if (simulationRef.value) {
    simulationRef.value.applyPortraitV4(atlasVisualProfile(r), reveal)
    pendingReveal = 'none'
  }
}
function applyQuestionnairePortrait(answers: Answers) {
  showReport(answers, 'full')
}
function beginExploration() {
  route('questionnaire')
}
function startQuestionnaire() {
  route('briefing')
}
function cancelQuestionnaire() {
  route(portraitV4.value ? 'result' : 'landing')
}
function resumeLocalArchive() {
  if (portraitV4.value) showReport(portraitV4.value.answers, 'quick')
}
function clearSavedArchive() {
  saveSession(freshSession())
  portraitV4.value = null
  route('landing')
}
function retake() {
  saveSession(freshSession())
  startQuestionnaire()
}
function setV4Track(id: string) {
  if (
    !portraitV4.value ||
    !personalTracks(portraitV4.value.cosmicSignature).some(
      (t) => t.lyricId === id,
    )
  )
    return
  portraitV4.value = { ...portraitV4.value, selectedLyricId: id }
  try {
    localStorage.setItem('pg_atlas21_song_' + portraitV4.value.cosmicId, id)
  } catch {}
}
function handleEditorialNavigate(target: EditorialNavTarget) {
  if (isRevealing.value) return
  if (target === 'home') route('landing')
  else if (target === 'test') startQuestionnaire()
  else if (target === 'connections') route('connections')
  else if (portraitV4.value) {
    portraitOpen.value = target === 'portrait'
    route('result')
  } else startQuestionnaire()
}
function openPosterModal() {
  if (portraitV4.value) posterModalOpen.value = true
}
function togglePortrait() {
  portraitOpen.value = !portraitOpen.value
}
function selectBody(id: CelestialBodyId | null) {
  simulationRef.value?.selectBody(id)
}
function togglePlay() {
  simulationRef.value?.togglePlay()
}
function toggleLayer(key: keyof VisualLayersConfig) {
  layers.value = { ...layers.value, [key]: !layers.value[key] }
  simulationRef.value?.updateLayers(layers.value)
}
function zoomIn() {
  simulationRef.value?.zoomIn()
}
function zoomOut() {
  simulationRef.value?.zoomOut()
}
function resetView() {
  simulationRef.value?.resetView()
}
function enterLabMode() {
  route('lab')
  labOpen.value = true
}
function exitLabMode() {
  if (portraitV4.value) showReport(portraitV4.value.answers, 'quick')
  else route('landing')
}
function toggleLab() {
  labOpen.value = !labOpen.value
}
function onSelectSignature(signature: CosmicSignatureId) {
  simulationRef.value?.applySignaturePreview({ signature })
}
function onUpdateScores(scores: DimensionScores) {
  dimensionScores.value = scores
  simulationRef.value?.applySignaturePreview({ dimensionScores: scores })
}
function onApplySeed(seed: string) {
  simulationRef.value?.applySignaturePreview({ seed })
}
function onRandomSeed() {
  onApplySeed('LAB-' + Date.now().toString(36))
}
function onRegenerate() {
  simulationRef.value?.regenerateCurrent()
}
function observe(chapter: AtlasModule) {
  const r = portraitV4.value
  if (!r) return
  const pulls = [
    ...new Set(chapter.evidence.supportingSignals.map((s) => s.gravityId)),
  ]
  simulationRef.value?.selectBody(BODY_FOR_PULL[pulls[0] ?? r.primaryPull])
  simulationRef.value?.setNarrative({
    concept: chapter.moduleId,
    primaryId: BODY_FOR_PULL[pulls[0] ?? r.primaryPull],
    secondaryId: BODY_FOR_PULL[pulls[1] ?? r.secondaryPull],
    seed: r.universeSeed,
  })
  const mapping = COSMIC_CONCEPTS[chapter.moduleId]?.animationMapping
  layers.value = {
    ...layers.value,
    showField: ['field', 'lensing'].includes(mapping ?? ''),
    showTrails: true,
    showLabels: true,
  }
  simulationRef.value?.updateLayers(layers.value)
}
function keydown(e: KeyboardEvent) {
  if (
    (e.target as HTMLElement)?.closest('input,textarea,button,select') ||
    mode.value === 'questionnaire' ||
    posterModalOpen.value
  )
    return
  if (e.key === 'Escape') {
    labOpen.value = false
    return
  }
  if (mode.value === 'lab' && e.key.toLowerCase() === 'g') toggleLab()
  if (
    mode.value === 'lab' ||
    (mode.value === 'result' && !portraitOpen.value)
  ) {
    if (e.code === 'Space') {
      e.preventDefault()
      togglePlay()
    }
    if (e.key.toLowerCase() === 'r') resetView()
  }
}
const DEFAULT_DOC_TITLE = 'PERSONAL GRAVITY · Personal Cosmic Portrait'
const contemplationMode = ref(false)
let contemplationIdleTimer: number | null = null

function resetContemplationIdle(): void {
  if (contemplationIdleTimer !== null) {
    window.clearTimeout(contemplationIdleTimer)
    contemplationIdleTimer = null
  }
  if (contemplationMode.value) {
    contemplationMode.value = false
  }
  if (mode.value === 'result' && !posterModalOpen.value) {
    contemplationIdleTimer = window.setTimeout(() => {
      if (mode.value === 'result' && !posterModalOpen.value) {
        contemplationMode.value = true
      }
    }, 45000)
  }
}

function handleVisibilityWhisper(): void {
  if (typeof document === 'undefined') return
  document.title = document.hidden ? '✦ 你的宇宙仍在深空运转' : DEFAULT_DOC_TITLE
}

onMounted(async () => {
  try {
    await cleanOldBrowserData()
    const saved = loadSession()
    if (saved.completed) {
      const r = buildAtlas(saved.answers)
      restoreTrack(r, true)
      portraitV4.value = r
    }
  } catch {
    shareNotice.value = {
      kind: 'error',
      message: '浏览器限制了本地保存，刷新后可能需要重新作答。',
    }
  }
  const params = new URLSearchParams(location.search)
  const invite = params.get('invite')
  if (invite) {
    try {
      if (!validInvitationId(invite)) throw new Error('邀请链接无效。')
      const entry = await fetchInvitation(invite)
      if (!compatiblePair(entry.snapshot, entry.snapshot))
        throw new Error('此邀请版本不可用。')
      incomingInvite.value = entry
    } catch (e) {
      shareNotice.value = {
        kind: 'error',
        message: e instanceof Error ? e.message : String(e),
      }
    }
  }
  const page = params.get('atlas')
  if (params.get('mode') === 'lab' || page === 'lab') enterLabMode()
  else if (page === 'test') route('questionnaire')
  else if (page === 'briefing') startQuestionnaire()
  else if (page === 'connections' && portraitV4.value) route('connections')
  else if (incomingInvite.value) route('landing')
  else if (portraitV4.value) {
    showReport(portraitV4.value.answers, 'quick')
    if (page === 'connections') route('connections')
  }
  window.addEventListener('keydown', keydown)
  window.addEventListener('pointermove', resetContemplationIdle, { passive: true })
  window.addEventListener('pointerdown', resetContemplationIdle, { passive: true })
  document.addEventListener('visibilitychange', handleVisibilityWhisper)
  resetContemplationIdle()
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', keydown)
  window.removeEventListener('pointermove', resetContemplationIdle)
  window.removeEventListener('pointerdown', resetContemplationIdle)
  document.removeEventListener('visibilitychange', handleVisibilityWhisper)
  if (contemplationIdleTimer !== null) window.clearTimeout(contemplationIdleTimer)
})
</script>

<template>
  <main class="playground-root">
    <!-- Technogenic Celestial Bodies V2 7-Specimen Material Prototype Lab -->
    <TechnogenicPrototypeLab
      v-if="prototypeLabOpen"
      @close="prototypeLabOpen = false"
    />

    <!-- Fullscreen Autonomous Generative Cosmos (Shared Across All Modes) -->
    <Teleport
      :to="portraitUniverseHost ?? 'body'"
      :disabled="!portraitUniverseHost || !isSplitPortraitActive || contemplationMode"
    >
      <UniverseCanvas
        v-if="!prototypeLabOpen"
        :initial-layers="layers"
        @ready="onSimulationReady"
        @telemetry="onTelemetry"
      />
    </Teleport>

    <!-- Unified Lightweight Global Editorial Navigation (Home, Portrait, Universe, Connections) -->
    <EditorialNav
      v-if="showGlobalEditorialNav && !contemplationMode"
      :active="activeNavTarget"
      :has-portrait="Boolean(activeCosmicId)"
      :solid="mode === 'connections' || isSplitPortraitActive"
      :cosmic-id="mode === 'result' ? activeCosmicId : null"
      :connections-count="connectionsCount"
      @navigate="handleEditorialNavigate"
      @open-poster="openPosterModal"
    />

    <!-- Landing Entry Overlay -->
    <LandingHeroOverlay
      v-if="mode === 'landing' || mode === 'briefing'"
      :key="mode"
      :start-with-briefing="mode === 'briefing'"
      :saved-archive="savedArchive"
      :share-notice="shareNotice"
      :inviter-nickname="incomingInvite?.nickname"
      :invite-closed="incomingInvite?.accepting === false"
      @start="beginExploration"
      @briefing="startQuestionnaire"


      @resume-archive="resumeLocalArchive"
      @clear-archive="clearSavedArchive"
      @open-lab="enterLabMode"
    />

    <!-- Current Atlas Questionnaire Observatory -->
    <QuestionnaireOverlay
      v-if="mode === 'questionnaire'"


      @portrait="applyQuestionnairePortrait"
      @cancel="cancelQuestionnaire"
    />

    <!-- Standalone MY COSMIC CONNECTIONS & COSMIC SYNASTRY View -->
    <ConnectionsPanel
      v-if="mode === 'connections'"
      :key="activeCosmicId ?? 'empty'"
      :result="portraitV4"
      :incoming="incomingInvite"
      @start-test="startQuestionnaire()"
      @back-portrait="handleEditorialNavigate('portrait')"
      @count-change="connectionsCount = $event"
    />

    <!-- M6.5 5-Stage Cosmic Reveal Ceremony HUD -->
    <Transition name="reveal-hud-fade">
      <div
        v-if="showStageChrome && isRevealing && fullObservationReveal"
        id="cosmic-reveal-hud"
        class="reveal-hud"
        aria-live="polite"
      >
        <div class="reveal-stage-pill">
          <Transition name="obs-fade" mode="out-in">
            <div :key="loadingCopy.id" class="reveal-copy">
              <span class="reveal-stage-text">{{ loadingCopy.english }}</span>
              <p class="reveal-stage-copy">{{ loadingCopy.text }}</p>
            </div>
          </Transition>
          <span class="reveal-progress-bar">
            <span
              class="reveal-progress-fill"
              :style="{ width: `${Math.round(calculationProgress * 100)}%` }"
            />
          </span>
        </div>

      </div>
    </Transition>

    <!-- Developer Observatory Lab Top Bar (Shown ONLY in ?mode=lab, separate from standard user nav) -->
    <header
      v-if="mode === 'lab' && showInteractivePanels && !prototypeLabOpen"
      class="lab-header-bar"
      :style="{ opacity: uiRevealOpacity }"
    >
      <div class="brand-cluster">
        <div class="brand-titles">
          <button type="button" class="lab-wordmark-btn" @click="exitLabMode">
            <span class="brand-diamond" aria-hidden="true" />
            <span>PERSONAL GRAVITY</span>
          </button>
          <span class="lab-subtitle">OBSERVATORY LAB · DEVELOPER</span>
        </div>

        <div class="status-strip" aria-live="polite">
          <span
            class="status-dot"
            :class="{ live: telemetry.isRunning && !telemetry.isPausedByVisibility }"
          />
          <span class="status-label">{{ statusText }}</span>
          <span class="meta-sep">·</span>
          <span class="meta-mono">{{ formattedEpoch }}</span>
          <span class="meta-sep desktop-only">·</span>
          <span class="seed-readout desktop-only">SEED {{ telemetry.seed }}</span>
          <span class="meta-sep desktop-only">·</span>
          <span class="sig-readout">{{ activeSignatureConfig.index }} {{ activeSignatureConfig.nameEn }}</span>
        </div>
      </div>

      <div class="instrument-actions">
        <button
          id="btn-header-prototypes"
          type="button"
          class="lab-tool-btn"
          title="Inspect 7 Technogenic Celestial Body V2 Material Prototypes"
          @click="prototypeLabOpen = true"
        >
          BODIES V2
        </button>

        <button
          id="btn-toggle-lab"
          type="button"
          class="lab-tool-btn"
          :class="{ active: labOpen }"
          :aria-expanded="labOpen"
          title="Toggle Signature Preview Lab (G)"
          @click="toggleLab"
        >
          SIGNATURE LAB
        </button>

        <div class="zoom-cluster" aria-label="Viewport zoom controls">
          <button id="btn-zoom-out" type="button" class="zoom-btn" aria-label="Zoom out" @click="zoomOut">−</button>
          <button id="btn-zoom-fit" type="button" class="zoom-readout" title="Restore default view (R)" @click="resetView">
            {{ zoomPercent }}
          </button>
          <button id="btn-zoom-in" type="button" class="zoom-btn" aria-label="Zoom in" @click="zoomIn">+</button>
        </div>

        <button type="button" class="lab-tool-btn accent" @click="exitLabMode">
          EXIT LAB
        </button>
      </div>
    </header>

    <!-- Fullscreen Universe Mode Quick Return Pill (when user expanded cosmos to fullscreen from Portrait) -->
    <div
      v-if="mode === 'result' && !isSplitPortraitActive && showInteractivePanels && activeCosmicId"
      class="fullscreen-return-chip"
    >
      <button
        id="btn-toggle-portrait"
        type="button"
        class="ed-btn-ghost return-portrait-btn"
        @click="togglePortrait"
      >
        ← INNER PORTRAIT
      </button>
    </div>

    <!-- Lightweight Floating Celestial Inspection Card (Fullscreen Universe & Lab Modes Only) -->
    <BodyInspector
      v-if="showInteractivePanels && !isSplitPortraitActive"
      :body="selectedBody"
      :modern-gravity="Boolean(portraitV4)"
      :gravity-score="selectedBody && portraitV4 ? portraitV4.gravityProfile[PULL_FOR_BODY[selectedBody.id]] : null"
      :interpretation="selectedBody ? GRAVITIES[PULL_FOR_BODY[selectedBody.id]].meaning : undefined"
      @close="selectBody(null)"
    />

    <!-- Inner Portrait Editorial Split Workspace (68% Cosmos + 32% Editorial Chapters / Mobile Vertical Flow) -->
    <PortraitDrawer
      :open="isSplitPortraitActive"
      :style="{ opacity: uiRevealOpacity }"
      :inert="uiRevealOpacity < 0.5"
      :portrait-v4="portraitV4"







      :selected-body="selectedBody"
      :is-running="telemetry.isRunning"
      :layers="layers"
      :zoom-percent="zoomPercent"
      :has-incoming-invite="Boolean(incomingInvite)"
      @close="portraitOpen = false"
      @change-v4-track="setV4Track"
      @universe-host="portraitUniverseHost = $event"
      @observe="observe"
      @open-poster="openPosterModal"
      @open-connections="handleEditorialNavigate('connections')"
      @retake="retake"
      @select-body="selectBody"
      @toggle-play="togglePlay"
      @toggle-trails="toggleLayer('showTrails')"
      @toggle-field="toggleLayer('showField')"
      @toggle-labels="toggleLayer('showLabels')"
      @reset-view="resetView"
      @zoom-in="zoomIn"
      @zoom-out="zoomOut"


    />

    <!-- Developer Signature Preview Lab Drawer -->
    <SignatureLabDrawer
      :open="mode === 'lab' && showInteractivePanels && labOpen"
      :active-signature="telemetry.signature"
      :signature-config="activeSignatureConfig"
      :dimension-scores="dimensionScores"
      :seed="telemetry.seed"
      @close="labOpen = false"
      @select-signature="onSelectSignature"
      @update-scores="onUpdateScores"
      @apply-seed="onApplySeed"
      @random-seed="onRandomSeed"
      @regenerate="onRegenerate"
    />

    <!-- High-Resolution PNG Poster Modal -->
    <ShareCardModal :open="posterModalOpen" :report="portraitV4" @close="posterModalOpen = false" />

    <!-- Bottom Observatory Toolbar (Fullscreen Universe & Lab Modes Only) -->
    <BottomToolbar
      v-if="showInteractivePanels && !isSplitPortraitActive && !prototypeLabOpen"
      :style="{ opacity: uiRevealOpacity }"
      :is-running="telemetry.isRunning"
      :layers="layers"
      @toggle-play="togglePlay"
      @toggle-trails="toggleLayer('showTrails')"
      @toggle-field="toggleLayer('showField')"
      @toggle-labels="toggleLayer('showLabels')"
      @reset-view="resetView"
    />

    <!-- Quiet Spatial Observation Hint -->
    <p
      v-if="showInteractivePanels && !isSplitPortraitActive && !prototypeLabOpen && !contemplationMode"
      class="interaction-footnote desktop-only"
      :style="{ opacity: uiRevealOpacity }"
      aria-hidden="true"
    >
      PAN SPACE · SCROLL ZOOM · DRAG STAR · CLICK INSPECT
    </p>

    <!-- Subtle Contemplation Mode Toggle (✦ 纯粹凝视) in Result View -->
    <button
      v-if="mode === 'result' && !posterModalOpen"
      id="btn-contemplation-mode"
      type="button"
      class="contemplation-pill"
      :class="{ active: contemplationMode }"
      @click.stop="contemplationMode = !contemplationMode"
    >
      <span>✦</span>
      <span>{{ contemplationMode ? '轻触唤醒' : '纯粹凝视' }}</span>
    </button>
  </main>
</template>

<style scoped>
.reveal-copy {max-width:min(calc(100vw - 160px),480px);}
.reveal-stage-copy {font-family:var(--font-body);font-size:13px;color:var(--ink-secondary);line-height:1.7;margin:8px 0 0;}
.reveal-stage-pill {height:auto!important;min-height:34px;padding-top:12px!important;padding-bottom:12px!important;}

.playground-root {
  position: relative;
  width: 100vw;
  height: 100dvh;
  overflow: hidden;
  background: var(--bg-void);
}

.reveal-hud {
  position: fixed;
  left: 50%;
  bottom: 34px;
  transform: translateX(-50%);
  z-index: 44;
  display: inline-flex;
  align-items: center;
  gap: 12px;
  pointer-events: auto;
}

.reveal-stage-pill {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  height: 34px;
  padding: 0 16px;
  background: rgba(8, 10, 15, 0.84);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  border: 1px solid var(--hairline);
  border-radius: var(--radius-xs);
}

.reveal-stage-text {
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.2em;
  color: var(--ink-accent);
  white-space: nowrap;
}

.reveal-progress-bar {
  width: 72px;
  height: 1.5px;
  background: rgba(217, 220, 226, 0.14);
  overflow: hidden;
}

.reveal-progress-fill {
  display: block;
  height: 100%;
  background: var(--ink-accent);
  transition: width 80ms linear;
}





.reveal-hud-fade-enter-active,
.reveal-hud-fade-leave-active {
  transition: opacity 280ms var(--ease-editorial);
}

.reveal-hud-fade-enter-from,
.reveal-hud-fade-leave-to {
  opacity: 0;
}

/* Developer Observatory Lab Header Bar */
.lab-header-bar {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: max(14px, env(safe-area-inset-top)) var(--gutter-x) 14px;
  background: linear-gradient(180deg, rgba(8, 10, 15, 0.9) 0%, rgba(8, 10, 15, 0) 100%);
  border-bottom: 1px solid var(--hairline-subtle);
  z-index: 25;
  pointer-events: none;
}

.brand-cluster {
  display: flex;
  flex-direction: column;
  gap: 5px;
  pointer-events: auto;
}

.brand-titles {
  display: flex;
  align-items: baseline;
  gap: 12px;
  flex-wrap: wrap;
}

.lab-wordmark-btn {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  background: transparent;
  border: none;
  font-family: var(--font-display);
  font-size: 13px;
  font-weight: 500;
  letter-spacing: 0.22em;
  color: var(--ink-primary);
  cursor: pointer;
}

.brand-diamond {
  width: 6px;
  height: 6px;
  border: 1px solid var(--ink-accent);
  transform: rotate(45deg);
}

.lab-subtitle {
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.16em;
  color: var(--ink-accent);
}

.status-strip {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.12em;
  color: var(--ink-secondary);
}

.status-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--status-paused);
}

.status-dot.live {
  background: var(--status-live);
}

.meta-sep {
  color: var(--ink-muted);
}

.meta-mono {
  font-variant-numeric: tabular-nums;
}

.seed-readout {
  color: var(--ink-muted);
}

.sig-readout {
  color: var(--ink-primary);
}

.instrument-actions {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
  pointer-events: auto;
}

.lab-tool-btn {
  height: 34px;
  padding: 0 13px;
  background: rgba(13, 16, 23, 0.8);
  border: 1px solid var(--hairline);
  border-radius: var(--radius-xs);
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.14em;
  color: var(--ink-secondary);
  cursor: pointer;
  transition:
    color var(--dur-hover) ease-out,
    border-color var(--dur-hover) ease-out,
    background-color var(--dur-hover) ease-out,
    transform var(--dur-press) ease-out;
}

.lab-tool-btn:hover {
  color: var(--ink-primary);
  border-color: var(--hairline-strong);
}

.lab-tool-btn.active,
.lab-tool-btn.accent {
  color: var(--ink-accent);
  border-color: var(--hairline-accent);
}

.zoom-cluster {
  display: inline-flex;
  align-items: center;
  height: 34px;
  background: rgba(13, 16, 23, 0.8);
  border: 1px solid var(--hairline);
  border-radius: var(--radius-xs);
  padding: 0 4px;
}

.zoom-btn {
  width: 24px;
  height: 24px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: transparent;
  border: none;
  font-family: var(--font-mono);
  font-size: 13px;
  color: var(--ink-secondary);
  cursor: pointer;
}

.zoom-btn:hover {
  color: var(--ink-primary);
}

.zoom-readout {
  min-width: 44px;
  height: 24px;
  padding: 0 4px;
  background: transparent;
  border: none;
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.08em;
  color: var(--ink-secondary);
  font-variant-numeric: tabular-nums;
  cursor: pointer;
}

.fullscreen-return-chip {
  position: fixed;
  top: calc(var(--nav-height) + 16px + env(safe-area-inset-top));
  left: var(--gutter-x);
  z-index: 24;
  pointer-events: auto;
}

.return-portrait-btn {
  min-height: 36px;
  padding: 0 14px;
  background: rgba(8, 10, 15, 0.76);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}

.interaction-footnote {
  position: fixed;
  left: var(--gutter-x);
  bottom: 28px;
  font-family: var(--font-mono);
  font-size: 8.5px;
  letter-spacing: 0.14em;
  color: rgba(217, 220, 226, 0.28);
  z-index: 15;
  pointer-events: none;
}

@media (max-width: 1200px) {
  .interaction-footnote {
    display: none;
  }
}

@media (max-width: 767px) {
  .desktop-only {
    display: none !important;
  }

  .lab-header-bar {
    flex-direction: column;
    align-items: flex-start;
    gap: 10px;
  }

  .zoom-cluster {
    display: none;
  }

  .reveal-hud {
    bottom: calc(22px + env(safe-area-inset-bottom));
    max-width: calc(100% - 24px);
    flex-wrap: wrap;
    justify-content: center;
  }
}
.contemplation-pill {
  position: fixed;
  right: 22px;
  bottom: 22px;
  z-index: 45;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 13px;
  border-radius: 999px;
  border: 1px solid rgba(223, 196, 150, 0.20);
  background: rgba(16, 21, 36, 0.44);
  backdrop-filter: blur(10px);
  color: rgba(243, 237, 226, 0.56);
  font-family: var(--font-zh, 'Noto Serif SC', serif);
  font-size: 11px;
  letter-spacing: 0.1em;
  cursor: pointer;
  transition: opacity 0.5s ease, color 0.3s ease, border-color 0.3s ease;
}

.contemplation-pill:hover {
  color: #f3ede2;
  border-color: rgba(223, 196, 150, 0.52);
}

.contemplation-pill.active {
  opacity: 0.42;
}
</style>
