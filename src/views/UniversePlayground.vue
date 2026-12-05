<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import EditorialNav, { type EditorialNavTarget } from '../components/layout/EditorialNav.vue'
import ConnectionsPanel from '../components/profile/ConnectionsPanel.vue'
import { fetchInvitation, validInvitationId } from '../engine/profile/pairingClient'
import type { Invitation } from '../engine/profile/pairing'
import LandingHeroOverlay from '../components/profile/LandingHeroOverlay.vue'
import PortraitDrawer from '../components/profile/PortraitDrawer.vue'
import QuestionnaireOverlay from '../components/profile/QuestionnaireOverlay.vue'
import ShareCardModal from '../components/profile/ShareCardModal.vue'
import BodyInspector from '../components/universe/BodyInspector.vue'
import BottomToolbar from '../components/universe/BottomToolbar.vue'
import SignatureLabDrawer from '../components/universe/SignatureLabDrawer.vue'
import TechnogenicPrototypeLab from '../components/universe/TechnogenicPrototypeLab.vue'
import UniverseCanvas from '../components/universe/UniverseCanvas.vue'
import { DEFAULT_SIMULATION_PARAMS, DEFAULT_VISUAL_LAYERS } from '../data/celestialBodies'
import { COSMIC_SIGNATURE_MAP, DEFAULT_DIMENSION_SCORES } from '../data/cosmicSignatures'
import { generatePortraitV4, type PortraitResultV4 } from '../engine/profile/innerPortraitMatcher'
import { portraitCosmicIdV4 } from '../engine/profile/universeBindingV4'
import { QUESTION_BANK_V4 } from '../data/questionBankV4'
import { questionBankVersion, type QuestionnaireMode, type V3Answers } from '../data/questionBankV3'
import {
  completedV3Answers,
  getActiveV3Mode,
  loadV3Session,
  setActiveV3Mode,
} from '../engine/profile/questionnaireSessionV3'
import { generatePortraitV3 } from '../engine/profile/innerPortraitEngineV3'
import { portraitCosmicIdV3 } from '../engine/profile/universeBindingV3'
import type { PortraitResult } from '../types/portraitV3'
import { generateCatalogSeed } from '../engine/generator/seedRandom'
import {
  clearLocalPersonalArchive,
  getLocalShareRecordByCosmicId,
  loadLocalPersonalArchive,
  markLocalShareRevoked,
  saveLocalShareRecord,
} from '../engine/profile/localArchive'
import { generatePersonalGravityResult } from '../engine/profile/profileGenerator'
import {
  fetchPublicShare,
  publishPublicShare,
  revokePublicShare,
} from '../engine/profile/shareClient'
import { buildPublicShareSnapshot } from '../engine/profile/shareSnapshot'
import type { RevealMode } from '../engine/motion/motionConfig'
import type { UniverseSimulation } from '../engine/UniverseSimulation'
import type { PersonalGravityResult } from '../types/profile'
import type { LocalPersonalArchive, LocalShareRecord, PublicShareSnapshot } from '../types/share'
import type {
  CelestialBodyId,
  CosmicSignatureId,
  DimensionScores,
  SimulationTelemetry,
  VisualLayersConfig,
} from '../types/universe'

type ProductMode = 'landing' | 'questionnaire' | 'result' | 'connections' | 'lab'

const mode = ref<ProductMode>('landing')
const incomingInvite = ref<Invitation | null>(null)
const inviteId = ref<string | null>(null)
const questionnaireMode = ref<QuestionnaireMode>('normal')
const savedArchive = ref<LocalPersonalArchive | null>(loadLocalPersonalArchive())
const personalResult = ref<PersonalGravityResult | null>(null)
const portraitV4 = ref<PortraitResultV4 | null>(null)
const useV4Questionnaire = ref(false)
const portraitV3 = ref<PortraitResult | null>(null)
const sharedSnapshot = ref<PublicShareSnapshot | null>(null)
const activeShareRecord = ref<LocalShareRecord | null>(null)
const shareNotice = ref<{ kind: 'loading' | 'revoked' | 'not_found' | 'error'; message: string } | null>(null)

const isPublishingShare = ref(false)
const isRevokingShare = ref(false)
const shareError = ref<string | null>(null)

const portraitOpen = ref(false)
const portraitUniverseHost = ref<HTMLElement | null>(null)
const posterModalOpen = ref(false)
const labOpen = ref(false)
const prototypeLabOpen = ref(false)
const pendingRevealMode = ref<RevealMode>('none')
const connectionsCount = ref(0)

const simulationRef = ref<UniverseSimulation | null>(null)
const layers = ref<VisualLayersConfig>({ ...DEFAULT_VISUAL_LAYERS })
const dimensionScores = ref<DimensionScores>({ ...DEFAULT_DIMENSION_SCORES })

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

const activeSignatureConfig = computed(() => COSMIC_SIGNATURE_MAP[telemetry.value.signature])

const selectedBody = computed(() => {
  const id = telemetry.value.selectedBodyId
  if (!id) return null
  return telemetry.value.bodies.find((b) => b.id === id) ?? null
})

const formattedEpoch = computed(() => {
  const t = telemetry.value.elapsedTime
  return `T+${t.toFixed(1).padStart(6, '0')}`
})

const zoomPercent = computed(() => `${Math.round(telemetry.value.zoom * 100)}%`)

const statusText = computed(() => {
  if (telemetry.value.isPausedByVisibility) return 'STANDBY'
  return telemetry.value.isRunning ? 'RUNNING' : 'PAUSED'
})

const activeCosmicId = computed(() =>
  portraitV4.value ? portraitCosmicIdV4(portraitV4.value) : portraitV3.value
    ? portraitCosmicIdV3(portraitV3.value)
    : personalResult.value?.share.cosmicId ?? sharedSnapshot.value?.cosmicId ?? null,
)

const isRevealing = computed(() => telemetry.value.reveal.isActive)
const uiRevealOpacity = computed(() => telemetry.value.reveal.uiRevealProgress)
const showStageChrome = computed(() => mode.value === 'result' || mode.value === 'lab')
const showInteractivePanels = computed(
  () => showStageChrome.value && uiRevealOpacity.value > 0.04,
)

const isSplitPortraitActive = computed(
  () =>
    mode.value === 'result' &&
    portraitOpen.value &&
    showInteractivePanels.value &&
    uiRevealOpacity.value > 0.35 &&
    Boolean(portraitV4.value || portraitV3.value || personalResult.value || sharedSnapshot.value),
)

const showGlobalEditorialNav = computed(
  () =>
    !prototypeLabOpen.value &&
    (mode.value === 'landing' ||
      mode.value === 'connections' ||
      (mode.value === 'result' && showInteractivePanels.value)),
)

const activeNavTarget = computed<EditorialNavTarget>(() => {
  if (mode.value === 'landing') return 'home'
  if (mode.value === 'questionnaire') return 'test'
  if (mode.value === 'connections') return 'connections'
  if (mode.value === 'result') return portraitOpen.value ? 'portrait' : 'universe'
  return 'universe'
})

function replaceBrowserSearch(search: string): void {
  if (typeof window === 'undefined') return
  try {
    const url = new URL(window.location.href)
    url.search = search
    window.history.replaceState({}, '', url.toString())
  } catch {
    // Sandboxed iframe / srcdoc preview origins may disallow replaceState
  }
}

function hydrateSavedV3IfNeeded(): boolean {
  if (portraitV3.value) return true
  const saved = completedV3Answers(loadV3Session('normal'))
  if (!saved) return false
  const result = generatePortraitV3(saved)
  portraitV3.value = result
  if (simulationRef.value && !portraitV4.value) {
    simulationRef.value.applyPortraitV3(result, 'none')
    dimensionScores.value = { ...simulationRef.value.getParams().dimensionScores }
  }
  return true
}

function hydrateSavedPortrait(): boolean {
  if (activeCosmicId.value) return true
  if (!inviteId.value) {
    const saved = completedV3Answers(loadV3Session('normal', QUESTION_BANK_V4.version))
    if (saved) {
      applyV4Portrait(saved, 'none')
      return true
    }
  }
  return hydrateSavedV3IfNeeded()
}

function handleEditorialNavigate(target: EditorialNavTarget): void {
  if (target === 'home') {
    labOpen.value = false
    portraitOpen.value = false
    mode.value = 'landing'
    setExplorationRoute()
    return
  }
  if (target === 'test') {
    startQuestionnaire('normal')
    return
  }
  if (target === 'universe') {
    if (!activeCosmicId.value) hydrateSavedPortrait()
    labOpen.value = false
    portraitOpen.value = false
    mode.value = 'result'
    return
  }
  if (target === 'portrait') {
    if (!activeCosmicId.value) {
      if (!hydrateSavedPortrait()) {
        startQuestionnaire('normal')
        return
      }
    }
    labOpen.value = false
    mode.value = 'result'
    portraitOpen.value = true
    if (portraitV4.value) setExplorationRoute('portrait-v4')
    else if (portraitV3.value) setExplorationRoute('portrait')
    return
  }
  if (target === 'connections') {
    hydrateSavedV3IfNeeded()
    labOpen.value = false
    portraitOpen.value = false
    mode.value = 'connections'
    setExplorationRoute('connections')
  }
}

function applyPersonalResultToStage(
  result: PersonalGravityResult,
  revealMode: RevealMode,
): void {
  portraitV4.value = null
  portraitV3.value = null
  personalResult.value = result
  sharedSnapshot.value = null
  activeShareRecord.value = getLocalShareRecordByCosmicId(result.share.cosmicId)
  shareError.value = null
  shareNotice.value = null
  pendingRevealMode.value = revealMode
  mode.value = 'result'
  labOpen.value = false
  portraitOpen.value = true

  if (simulationRef.value) {
    simulationRef.value.applyPersonalResult(result, revealMode)
    dimensionScores.value = { ...simulationRef.value.getParams().dimensionScores }
  }
}

function setExplorationRoute(view?: 'portrait' | 'questionnaire' | 'connections' | 'portrait-v4' | 'questionnaire-v4'): void {
  const search = new URLSearchParams()
  if (inviteId.value) search.set('invite', inviteId.value)
  if (view) search.set('view', view)
  replaceBrowserSearch(search.toString())
}

function beginExploration(): void {
  const saved = inviteId.value && completedV3Answers(loadV3Session('normal'))
  if (saved) applyV3Portrait(saved, 'quick')
  else startQuestionnaire()
}

function applyQuestionnairePortrait(answers: V3Answers): void {
  if (useV4Questionnaire.value) applyV4Portrait(answers)
  else applyV3Portrait(answers)
}

function applyV4Portrait(answers: V3Answers, reveal: RevealMode = 'full'): void {
  const result = generatePortraitV4(answers)
  portraitV4.value = result
  portraitV3.value = null
  personalResult.value = null
  sharedSnapshot.value = null
  activeShareRecord.value = null
  shareNotice.value = null
  shareError.value = null
  setActiveV3Mode(null)
  setExplorationRoute('portrait-v4')
  pendingRevealMode.value = reveal
  mode.value = 'result'
  labOpen.value = false
  portraitOpen.value = true
  if (simulationRef.value) {
    simulationRef.value.applyPortraitV4(result, reveal)
    dimensionScores.value = { ...simulationRef.value.getParams().dimensionScores }
  }
}

function applyV3Portrait(answers: V3Answers, reveal: RevealMode = 'full'): void {
  const result = generatePortraitV3(answers)
  portraitV4.value = null
  setActiveV3Mode(null)
  setExplorationRoute('portrait')
  portraitV3.value = result
  personalResult.value = null
  sharedSnapshot.value = null
  activeShareRecord.value = null
  shareNotice.value = null
  shareError.value = null
  pendingRevealMode.value = reveal
  mode.value = 'result'
  labOpen.value = false
  portraitOpen.value = true
  if (simulationRef.value) {
    simulationRef.value.applyPortraitV3(result, reveal)
    dimensionScores.value = { ...simulationRef.value.getParams().dimensionScores }
  }
}

function applySharedSnapshotToStage(
  snapshot: PublicShareSnapshot,
  revealMode: RevealMode = 'quick',
): void {
  portraitV4.value = null
  portraitV3.value = null
  personalResult.value = null
  sharedSnapshot.value = snapshot
  activeShareRecord.value = null
  shareError.value = null
  shareNotice.value = null
  pendingRevealMode.value = revealMode
  mode.value = 'result'
  labOpen.value = false
  portraitOpen.value = true

  if (simulationRef.value) {
    simulationRef.value.applyPublicShareSnapshot(snapshot, revealMode)
    dimensionScores.value = { ...simulationRef.value.getParams().dimensionScores }
  }
}

function skipRevealCeremony(): void {
  simulationRef.value?.skipReveal()
}

async function hydrateInitialRoute(): Promise<void> {
  if (typeof window === 'undefined') return
  const sp = new URLSearchParams(window.location.search)

  const invite = sp.get('invite')
  if (invite) {
    if (!validInvitationId(invite)) {
      shareNotice.value = { kind: 'error', message: '邀请链接格式不正确。' }
      return
    }
    inviteId.value = invite
    shareNotice.value = { kind: 'loading', message: '正在读取双人引力邀请…' }
    try {
      incomingInvite.value = await fetchInvitation(invite)
      shareNotice.value = null
    } catch (error) {
      shareNotice.value = {
        kind: 'error',
        message: error instanceof Error ? error.message : '无法读取邀请。',
      }
    }
    if (sp.get('view') === 'questionnaire') {
      startQuestionnaire()
    } else if (sp.get('view') === 'connections') {
      hydrateSavedV3IfNeeded()
      mode.value = 'connections'
    } else if (sp.get('view') === 'portrait') {
      const saved = completedV3Answers(loadV3Session('normal'))
      if (saved) applyV3Portrait(saved, 'quick')
    }
    return
  }

  // M6-01: Opaque server-backed Share ID (?s=<shareId>)
  const shareId = sp.get('s')?.trim()
  if (shareId) {
    shareNotice.value = { kind: 'loading', message: '正在读取公开宇宙档案…' }
    const outcome = await fetchPublicShare(shareId)
    if (outcome.status === 'active') {
      applySharedSnapshotToStage(outcome.record.snapshot, 'quick')
      return
    }
    if (outcome.status === 'revoked') {
      mode.value = 'landing'
      shareNotice.value = {
        kind: 'revoked',
        message: '该分享链接已由创建者在服务端永久撤销，无法继续访问。',
      }
      return
    }
    if (outcome.status === 'not_found') {
      mode.value = 'landing'
      shareNotice.value = {
        kind: 'not_found',
        message: '未找到对应的公开宇宙分享档案，请确认链接是否正确。',
      }
      return
    }
    mode.value = 'landing'
    shareNotice.value = {
      kind: 'error',
      message: `无法连接分享服务：${outcome.message}`,
    }
    return
  }

  if (sp.has('u')) {
    replaceBrowserSearch('')
    shareNotice.value = {
      kind: 'not_found',
      message: '出于隐私保护，旧版明文答案链接已废弃。请使用新版安全分享链接（?s=）或重新开启探索。',
    }
    mode.value = 'landing'
    return
  }

  if (sp.get('mode') === 'prototypes') {
    mode.value = 'lab'
    prototypeLabOpen.value = true
    return
  }

  if (sp.get('mode') === 'lab') {
    mode.value = 'lab'
    labOpen.value = true
    return
  }

  if (sp.get('view') === 'portrait-v4' || sp.get('view') === 'questionnaire-v4') {
    const saved = completedV3Answers(loadV3Session('normal', QUESTION_BANK_V4.version))
    if (sp.get('view') === 'portrait-v4' && saved) applyV4Portrait(saved, 'quick')
    else startQuestionnaire()
    return
  }

  const activeMode = getActiveV3Mode()
  if (activeMode) {
    startQuestionnaire(activeMode, true)
  } else if (sp.get('view') === 'connections') {
    hydrateSavedV3IfNeeded()
    mode.value = 'connections'
  } else if (sp.get('view') === 'portrait') {
    const answers = completedV3Answers(loadV3Session('normal'))
    if (answers) applyV3Portrait(answers, 'quick')
  }
}

function onSimulationReady(sim: UniverseSimulation): void {
  simulationRef.value = sim
  layers.value = sim.getLayers()
  if (portraitV4.value) {
    sim.applyPortraitV4(portraitV4.value, pendingRevealMode.value)
  } else if (portraitV3.value) {
    sim.applyPortraitV3(portraitV3.value, pendingRevealMode.value)
  } else if (personalResult.value) {
    sim.applyPersonalResult(personalResult.value, pendingRevealMode.value)
  } else if (sharedSnapshot.value) {
    sim.applyPublicShareSnapshot(sharedSnapshot.value, pendingRevealMode.value)
  }
  dimensionScores.value = { ...sim.getParams().dimensionScores }
}

function onTelemetry(next: SimulationTelemetry): void {
  telemetry.value = next
}

function startQuestionnaire(nextMode: QuestionnaireMode = 'normal', legacy = false): void {
  questionnaireMode.value = nextMode
  useV4Questionnaire.value = !legacy && !inviteId.value && nextMode === 'normal'
  setActiveV3Mode(useV4Questionnaire.value ? null : nextMode)
  if (useV4Questionnaire.value) setExplorationRoute('questionnaire-v4')
  else if (inviteId.value || legacy) setExplorationRoute('questionnaire')
  labOpen.value = false
  portraitOpen.value = false
  posterModalOpen.value = false
  shareNotice.value = null
  mode.value = 'questionnaire'
}

function cancelQuestionnaire(): void {
  setActiveV3Mode(null)
  if (!activeCosmicId.value && new URLSearchParams(window.location.search).get('view') === 'portrait') {
    const answers = completedV3Answers(loadV3Session('normal'))
    if (answers) {
      applyV3Portrait(answers, 'quick')
      return
    }
  }
  if (activeCosmicId.value) {
    if (portraitV4.value) setExplorationRoute('portrait-v4')
    else if (portraitV3.value) setExplorationRoute('portrait')
    mode.value = 'result'
    portraitOpen.value = true
  } else {
    setExplorationRoute()
    mode.value = 'landing'
  }
}

function resumeLocalArchive(): void {
  const archive = savedArchive.value ?? loadLocalPersonalArchive()
  if (!archive) return
  const result = generatePersonalGravityResult(archive.answers, {
    questionBankVersion: archive.version,
  })
  replaceBrowserSearch('')
  applyPersonalResultToStage(result, 'quick')
}

function clearSavedArchive(): void {
  clearLocalPersonalArchive()
  savedArchive.value = null
}

async function onPublishShare(includeGravityProfile: boolean): Promise<void> {
  if (!personalResult.value || isPublishingShare.value) return
  isPublishingShare.value = true
  shareError.value = null
  try {
    const snapshot = buildPublicShareSnapshot(personalResult.value, { includeGravityProfile })
    const created = await publishPublicShare(snapshot)
    const record: LocalShareRecord = {
      shareId: created.shareId,
      manageToken: created.manageToken,
      cosmicId: personalResult.value.share.cosmicId,
      includeGravityProfile,
      publishedAt: created.createdAt,
      status: 'active',
    }
    saveLocalShareRecord(record)
    activeShareRecord.value = record
  } catch (err) {
    shareError.value =
      err instanceof Error ? `发布失败：${err.message}` : '无法连接分享服务，请稍后重试。'
  } finally {
    isPublishingShare.value = false
  }
}

async function onRevokeShare(): Promise<void> {
  const rec = activeShareRecord.value
  if (!rec || rec.status !== 'active' || isRevokingShare.value) return
  isRevokingShare.value = true
  shareError.value = null
  try {
    const outcome = await revokePublicShare(rec.shareId, rec.manageToken)
    if (outcome.status === 'revoked') {
      markLocalShareRevoked(rec.shareId, outcome.record.revokedAt)
      activeShareRecord.value = {
        ...rec,
        status: 'revoked',
        revokedAt: outcome.record.revokedAt,
      }
    } else {
      shareError.value = outcome.message
    }
  } finally {
    isRevokingShare.value = false
  }
}

function enterLabMode(): void {
  mode.value = 'lab'
  portraitOpen.value = false
  labOpen.value = true
  replaceBrowserSearch('?mode=lab')
}

function exitLabMode(): void {
  labOpen.value = false
  prototypeLabOpen.value = false
  replaceBrowserSearch('')
  if (activeCosmicId.value) {
    mode.value = 'result'
    portraitOpen.value = true
  } else {
    mode.value = 'landing'
  }
}

function togglePortrait(): void {
  if (!activeCosmicId.value) {
    if (!hydrateSavedPortrait()) {
      startQuestionnaire()
      return
    }
  }
  portraitOpen.value = !portraitOpen.value
  if (portraitOpen.value) {
    if (labOpen.value && portraitV4.value) simulationRef.value?.applyPortraitV4(portraitV4.value, 'none')
    else if (labOpen.value && portraitV3.value) simulationRef.value?.applyPortraitV3(portraitV3.value, 'none')
    labOpen.value = false
  }
}

function setV4Track(id: string | null): void {
  if (portraitV4.value) portraitV4.value = { ...portraitV4.value, selectedLyricId: id }
}

function openPosterModal(): void {
  if (!activeCosmicId.value) return
  posterModalOpen.value = true
}

function togglePlay(): void {
  simulationRef.value?.togglePlay()
}

function toggleLayer(key: keyof VisualLayersConfig): void {
  const nextVal = !layers.value[key]
  layers.value = { ...layers.value, [key]: nextVal }
  simulationRef.value?.updateLayers({ [key]: nextVal })
}

function selectBody(id: CelestialBodyId | null): void {
  simulationRef.value?.selectBody(id)
}

function zoomIn(): void {
  simulationRef.value?.zoomIn()
}

function zoomOut(): void {
  simulationRef.value?.zoomOut()
}

function resetView(): void {
  simulationRef.value?.resetView()
}

function toggleLab(): void {
  if (mode.value === 'landing' || mode.value === 'connections') {
    enterLabMode()
    return
  }
  if (mode.value !== 'lab') {
    enterLabMode()
    return
  }
  labOpen.value = !labOpen.value
}

function onSelectSignature(signature: CosmicSignatureId): void {
  simulationRef.value?.applySignaturePreview({ signature })
}

function onUpdateScores(nextScores: DimensionScores): void {
  dimensionScores.value = { ...nextScores }
  simulationRef.value?.applySignaturePreview({ dimensionScores: nextScores })
}

function onApplySeed(seed: string): void {
  simulationRef.value?.applySignaturePreview({ seed })
}

function onRandomSeed(): void {
  const nextSeed = generateCatalogSeed()
  simulationRef.value?.applySignaturePreview({ seed: nextSeed })
}

function onRegenerate(): void {
  simulationRef.value?.regenerateCurrent()
}

function handleKeyDown(e: KeyboardEvent): void {
  const target = e.target as HTMLElement | null
  if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
    return
  }

  if (mode.value === 'questionnaire') return

  if (posterModalOpen.value) {
    if (e.code === 'Escape') posterModalOpen.value = false
    return
  }

  if (mode.value === 'landing' || mode.value === 'connections') {
    if (e.code === 'KeyG') toggleLab()
    return
  }

  if (isRevealing.value && (e.code === 'Escape' || e.code === 'Space')) {
    e.preventDefault()
    skipRevealCeremony()
    return
  }

  switch (e.code) {
    case 'Space':
      e.preventDefault()
      togglePlay()
      break
    case 'KeyT':
      toggleLayer('showTrails')
      break
    case 'KeyF':
      toggleLayer('showField')
      break
    case 'KeyL':
      toggleLayer('showLabels')
      break
    case 'KeyP':
      if (activeCosmicId.value && mode.value === 'result') togglePortrait()
      break
    case 'KeyG':
      toggleLab()
      break
    case 'KeyR':
    case 'Digit0':
      resetView()
      break
    case 'ArrowRight':
    case 'ArrowLeft': {
      const list = telemetry.value.bodies
      if (!list.length) break
      e.preventDefault()
      const idx = list.findIndex((b) => b.id === telemetry.value.selectedBodyId)
      const dir = e.code === 'ArrowRight' ? 1 : -1
      const next = idx < 0 ? 0 : (idx + dir + list.length) % list.length
      selectBody(list[next]!.id)
      break
    }
    case 'Digit1':
    case 'Digit2':
    case 'Digit3':
    case 'Digit4':
    case 'Digit5':
    case 'Digit6':
    case 'Digit7': {
      const list = telemetry.value.bodies
      const targetIdx = Number(e.code.slice(5)) - 1
      if (list[targetIdx]) {
        selectBody(list[targetIdx]!.id)
      }
      break
    }
    case 'Escape':
      if (telemetry.value.selectedBodyId) {
        selectBody(null)
      } else if (labOpen.value) {
        labOpen.value = false
      } else if (portraitOpen.value) {
        portraitOpen.value = false
      }
      break
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleKeyDown)
  void hydrateInitialRoute()
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeyDown)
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
      :disabled="!portraitUniverseHost || !isSplitPortraitActive"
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
      v-if="showGlobalEditorialNav"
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
      v-if="mode === 'landing'"
      :saved-archive="savedArchive"
      :share-notice="shareNotice"
      :inviter-nickname="incomingInvite?.nickname"
      :invite-closed="incomingInvite?.accepting === false"
      @start="beginExploration"
      @start-legacy="startQuestionnaire('normal', true)"
      @start-cognitive="startQuestionnaire('cognitive_test')"
      @resume-archive="resumeLocalArchive"
      @clear-archive="clearSavedArchive"
      @open-lab="enterLabMode"
    />

    <!-- V3 Questionnaire Observatory -->
    <QuestionnaireOverlay
      v-if="mode === 'questionnaire'"
      :questionnaire-mode="questionnaireMode"
      :bank-version="useV4Questionnaire ? QUESTION_BANK_V4.version : questionBankVersion"
      @portrait="applyQuestionnairePortrait"
      @cancel="cancelQuestionnaire"
    />

    <!-- Standalone MY COSMIC CONNECTIONS & COSMIC SYNASTRY View -->
    <ConnectionsPanel
      v-if="mode === 'connections'"
      :key="activeCosmicId ?? 'empty'"
      :result="portraitV3"
      :incoming="incomingInvite"
      @start-test="startQuestionnaire('normal')"
      @back-portrait="handleEditorialNavigate('portrait')"
      @count-change="connectionsCount = $event"
    />

    <!-- M6.5 5-Stage Cosmic Reveal Ceremony HUD -->
    <Transition name="reveal-hud-fade">
      <div
        v-if="showStageChrome && isRevealing && telemetry.reveal.stageLabel"
        id="cosmic-reveal-hud"
        class="reveal-hud"
        aria-live="polite"
      >
        <div class="reveal-stage-pill">
          <span class="reveal-stage-text">{{ telemetry.reveal.stageLabel }}</span>
          <span class="reveal-progress-bar">
            <span
              class="reveal-progress-fill"
              :style="{ width: `${Math.round(telemetry.reveal.progress * 100)}%` }"
            />
          </span>
        </div>
        <button
          id="btn-skip-reveal"
          type="button"
          class="skip-reveal-btn"
          @click="skipRevealCeremony"
        >
          SKIP · 跳过
        </button>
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
      @close="selectBody(null)"
    />

    <!-- Inner Portrait Editorial Split Workspace (68% Cosmos + 32% Editorial Chapters / Mobile Vertical Flow) -->
    <PortraitDrawer
      :open="isSplitPortraitActive"
      :portrait-v4="portraitV4"
      :portrait-v3="portraitV3"
      :result="personalResult"
      :shared-snapshot="sharedSnapshot"
      :share-record="activeShareRecord"
      :is-publishing-share="isPublishingShare"
      :is-revoking-share="isRevokingShare"
      :share-error="shareError"
      :selected-body="selectedBody"
      :is-running="telemetry.isRunning"
      :layers="layers"
      :zoom-percent="zoomPercent"
      :has-incoming-invite="Boolean(incomingInvite)"
      @close="portraitOpen = false"
      @change-v4-track="setV4Track"
      @universe-host="portraitUniverseHost = $event"
      @open-poster="openPosterModal"
      @open-connections="handleEditorialNavigate('connections')"
      @retake="startQuestionnaire()"
      @select-body="selectBody"
      @toggle-play="togglePlay"
      @toggle-trails="toggleLayer('showTrails')"
      @toggle-field="toggleLayer('showField')"
      @toggle-labels="toggleLayer('showLabels')"
      @reset-view="resetView"
      @zoom-in="zoomIn"
      @zoom-out="zoomOut"
      @publish-share="onPublishShare"
      @revoke-share="onRevokeShare"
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
    <ShareCardModal
      :open="posterModalOpen"
      :portrait-v4="portraitV4"
      :portrait-v3="portraitV3"
      :result="personalResult"
      :shared-snapshot="sharedSnapshot"
      @close="posterModalOpen = false"
    />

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
      v-if="showInteractivePanels && !isSplitPortraitActive && !prototypeLabOpen"
      class="interaction-footnote desktop-only"
      :style="{ opacity: uiRevealOpacity }"
      aria-hidden="true"
    >
      PAN SPACE · SCROLL ZOOM · CLICK INSPECT
    </p>
  </main>
</template>

<style scoped>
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

.skip-reveal-btn {
  height: 34px;
  padding: 0 14px;
  background: rgba(8, 10, 15, 0.78);
  border: 1px solid var(--hairline-subtle);
  border-radius: var(--radius-xs);
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.14em;
  color: var(--ink-secondary);
  cursor: pointer;
  white-space: nowrap;
  transition:
    color var(--dur-hover) ease-out,
    border-color var(--dur-hover) ease-out,
    background-color var(--dur-hover) ease-out,
    transform var(--dur-press) ease-out;
}

.skip-reveal-btn:hover {
  color: var(--ink-primary);
  border-color: var(--hairline-strong);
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
  height: 32px;
  padding: 0 14px;
  background: rgba(12, 10, 22, 0.42);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 999px;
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
  border-color: rgba(255, 255, 255, 0.14);
}

.lab-tool-btn.active,
.lab-tool-btn.accent {
  color: var(--ink-accent);
  border-color: rgba(226, 179, 188, 0.28);
}

.zoom-cluster {
  display: inline-flex;
  align-items: center;
  height: 32px;
  background: rgba(12, 10, 22, 0.42);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 999px;
  padding: 0 6px;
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
</style>
