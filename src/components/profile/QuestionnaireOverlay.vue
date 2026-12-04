<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { QUESTION_ORDER } from '../../data/questionBank'
import {
  categoryLabels,
  questionBankV3,
  questionBankVersion,
  type QuestionnaireMode,
  type V3OptionId,
  type V3Answers,
} from '../../data/questionBankV3'
import {
  completedV3Answers,
  questionMapForSession,
  type SessionBankVersion,
  createV3Session,
  exportV3Session,
  loadV3Session,
  recordV3Confirmation,
  restoreV3Machine,
  saveV3Session,
} from '../../engine/profile/questionnaireSessionV3'
import {
  DEFAULT_MOTION_CONFIG,
  detectReducedMotion,
  getTestMotionCssVars,
} from '../../engine/motion/motionConfig'
import {
  commitScheduledAdvance,
  confirmCurrentQuestion,
  getQuestionIndex,
  selectOptionInState,
  stepPreviousQuestion,
} from '../../engine/profile/questionnaireState'
import type { QuestionId } from '../../types/profile'

import { QUESTION_BANK_V4 } from '../../data/questionBankV4'

const props = defineProps<{ questionnaireMode: QuestionnaireMode; bankVersion?: SessionBankVersion }>()
const version = props.bankVersion ?? questionBankVersion
const bank = version === QUESTION_BANK_V4.version ? QUESTION_BANK_V4 : questionBankV3
const questionMap = questionMapForSession(version)
const emit = defineEmits<{ (e: 'cancel'): void; (e: 'portrait', answers: V3Answers): void }>()

const restored = loadV3Session(props.questionnaireMode, version)
const session = ref(restored ?? createV3Session(props.questionnaireMode, version))
const state = reactive(restoreV3Machine(session.value))
// For normal exploration from Home, start immediately on Q01 if fresh (cognitive_test keeps its briefing intro)
const showIntro = ref(!restored && props.questionnaireMode === 'cognitive_test')
const showRecord = ref(restored?.status === 'completed' || restored?.status === 'exited')
const savedLocally = ref(true)
let timingStartedAt: number | null = null

const currentObservation = computed(() => session.value.questions[state.currentQuestionId].observation)

function saveProgress(): void {
  savedLocally.value = saveV3Session(session.value)
}

function stopTiming(): void {
  if (timingStartedAt === null) return
  const observation = currentObservation.value
  if (observation) observation.durationMs += Math.max(0, Math.round(performance.now() - timingStartedAt))
  timingStartedAt = null
}

function startTiming(): void {
  if (
    currentObservation.value &&
    !document.hidden &&
    !showIntro.value &&
    !showRecord.value &&
    !state.isLocked
  ) {
    timingStartedAt = performance.now()
  }
}

function checkpoint(): void {
  stopTiming()
  if (!showIntro.value) saveProgress()
  startTiming()
}

function beginSession(): void {
  showRecord.value = false
  showIntro.value = false
  session.value.status = 'in_progress'
  saveProgress()
  startTiming()
}

function returnToRecord(): void {
  if (state.isLocked) return
  stopTiming()
  if (answeredCount.value === 0 && props.questionnaireMode === 'normal') {
    emit('cancel')
    return
  }
  session.value.status = 'exited'
  session.value.explicitlyExited = true
  showRecord.value = true
  saveProgress()
}

function restartSession(): void {
  session.value = createV3Session(props.questionnaireMode, version)
  Object.assign(state, restoreV3Machine(session.value))
  showRecord.value = false
  showIntro.value = props.questionnaireMode === 'cognitive_test'
  if (!showIntro.value) {
    beginSession()
  }
}

function downloadRecord(): void {
  const json = JSON.stringify(exportV3Session(session.value), null, 2)
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `personal-gravity-${session.value.version}-${session.value.mode}.json`
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const reducedMotion = ref(detectReducedMotion())

const bodyScrollRef = ref<HTMLElement | null>(null)
const fxCanvasRef = ref<HTMLCanvasElement | null>(null)
const synthesisCanvasRef = ref<HTMLCanvasElement | null>(null)

const isExiting = ref(false)
const revealSeed = ref(0)
const pulseWaveOptionId = ref<V3OptionId | null>(null)
const pulseWaveOrigin = ref<{ x: number; y: number }>({ x: 26, y: 24 })

const orbitalPulse = ref<{ active: boolean; fromIdx: number; toIdx: number; key: number }>({
  active: false,
  fromIdx: 0,
  toIdx: 0,
  key: 0,
})

const synthesisActive = ref(false)
const synthesisProgress = ref(0)

let transitionTimer: number | null = null
let orbitalPulseTimer: number | null = null
let waveTimer: number | null = null
let synthesisTimer: number | null = null
let fxRafId: number | null = null
let synthesisRafId: number | null = null

interface ConvergeMote {
  sx: number
  sy: number
  tx: number
  ty: number
  cpx: number
  cpy: number
  size: number
  alpha: number
  startMs: number
  durationMs: number
}

let activeMotes: ConvergeMote[] = []

const currentIdx = computed(() => getQuestionIndex(state.currentQuestionId))
const currentQuestion = computed(() => questionMap[state.currentQuestionId])
const totalQuestions = bank.questions.length
const selectedOptionId = computed(() => state.answersById[state.currentQuestionId] ?? null)
const isLastQuestion = computed(() => currentIdx.value === totalQuestions - 1)
const answeredCount = computed(
  () => QUESTION_ORDER.filter((qid) => Boolean(state.confirmedIds[qid])).length,
)

const motionCssVars = computed(() =>
  getTestMotionCssVars(DEFAULT_MOTION_CONFIG, reducedMotion.value),
)

const orbitalProgressTrackStyle = computed(() => {
  const pct = totalQuestions > 1 ? (currentIdx.value / (totalQuestions - 1)) * 100 : 0
  return { width: `${pct}%` }
})

const orbitalPulseStyle = computed(() => {
  const fromPct = totalQuestions > 1 ? (orbitalPulse.value.fromIdx / (totalQuestions - 1)) * 100 : 0
  const toPct = totalQuestions > 1 ? (orbitalPulse.value.toIdx / (totalQuestions - 1)) * 100 : 0
  return {
    '--pulse-from': `${fromPct}%`,
    '--pulse-to': `${toPct}%`,
  }
})

function isNodeCompleted(qid: QuestionId): boolean {
  if (synthesisActive.value) return true
  return Boolean(state.confirmedIds[qid]) && qid !== state.currentQuestionId
}

function isNodeCurrent(qid: QuestionId): boolean {
  if (synthesisActive.value) return false
  return qid === state.currentQuestionId
}

function clearTimers(): void {
  if (transitionTimer !== null) {
    window.clearTimeout(transitionTimer)
    transitionTimer = null
  }
  if (orbitalPulseTimer !== null) {
    window.clearTimeout(orbitalPulseTimer)
    orbitalPulseTimer = null
  }
  if (waveTimer !== null) {
    window.clearTimeout(waveTimer)
    waveTimer = null
  }
  if (synthesisTimer !== null) {
    window.clearTimeout(synthesisTimer)
    synthesisTimer = null
  }
  if (fxRafId !== null) {
    window.cancelAnimationFrame(fxRafId)
    fxRafId = null
  }
  if (synthesisRafId !== null) {
    window.cancelAnimationFrame(synthesisRafId)
    synthesisRafId = null
  }
}

function spawnSelectionParticles(targetX: number, targetY: number): void {
  if (reducedMotion.value) return
  const canvas = fxCanvasRef.value
  if (!canvas) return

  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const w = window.innerWidth
  const h = window.innerHeight
  if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
    canvas.width = Math.floor(w * dpr)
    canvas.height = Math.floor(h * dpr)
  }

  const now = performance.now()
  const dur = DEFAULT_MOTION_CONFIG.selectionDuration
  const count = 12
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.42
    const dist = 30 + Math.random() * 44
    const sx = targetX + Math.cos(angle) * dist
    const sy = targetY + Math.sin(angle) * dist
    const swirl = (i % 2 === 0 ? 1 : -1) * (10 + Math.random() * 14)
    const mx = (sx + targetX) * 0.5 - Math.sin(angle) * swirl
    const my = (sy + targetY) * 0.5 + Math.cos(angle) * swirl
    activeMotes.push({
      sx,
      sy,
      tx: targetX,
      ty: targetY,
      cpx: mx,
      cpy: my,
      size: 1.0 + Math.random() * 1.1,
      alpha: 0.42 + Math.random() * 0.34,
      startMs: now + i * 9,
      durationMs: dur + Math.random() * 75,
    })
  }

  if (fxRafId === null) {
    fxRafId = window.requestAnimationFrame(renderFxCanvas)
  }
}

function renderFxCanvas(now: number): void {
  const canvas = fxCanvasRef.value
  if (!canvas) {
    fxRafId = null
    return
  }
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    fxRafId = null
    return
  }
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, window.innerWidth, window.innerHeight)

  const remaining: ConvergeMote[] = []
  for (const m of activeMotes) {
    const raw = (now - m.startMs) / m.durationMs
    if (raw < 0) {
      remaining.push(m)
      continue
    }
    if (raw >= 1) continue
    const t = 1 - Math.pow(1 - raw, 3)
    const inv = 1 - t
    const x = inv * inv * m.sx + 2 * inv * t * m.cpx + t * t * m.tx
    const y = inv * inv * m.sy + 2 * inv * t * m.cpy + t * t * m.ty
    const fade = Math.sin(raw * Math.PI) * m.alpha

    ctx.fillStyle = `rgba(197, 169, 135, ${fade.toFixed(3)})`
    ctx.beginPath()
    ctx.arc(x, y, m.size, 0, Math.PI * 2)
    ctx.fill()
    remaining.push(m)
  }

  activeMotes = remaining
  if (activeMotes.length > 0) {
    fxRafId = window.requestAnimationFrame(renderFxCanvas)
  } else {
    fxRafId = null
  }
}

function chooseOption(optionId: V3OptionId, event?: MouseEvent): void {
  const qid: QuestionId = state.currentQuestionId
  const outcome = selectOptionInState(state, qid, optionId)
  if (!outcome.accepted) return
  session.value.questions[qid].selectedOptionId = optionId
  saveProgress()

  const btn = event?.currentTarget as HTMLElement | null
  if (btn) {
    const rect = btn.getBoundingClientRect()
    const reticle = btn.querySelector('.opt-reticle') as HTMLElement | null
    const rRect = reticle?.getBoundingClientRect()
    const rx = rRect ? rRect.left + rRect.width * 0.5 : rect.left + 20
    const ry = rRect ? rRect.top + rRect.height * 0.5 : rect.top + rect.height * 0.5

    pulseWaveOrigin.value = {
      x: event && event.clientX > 0 ? event.clientX - rect.left : rx - rect.left,
      y: event && event.clientY > 0 ? event.clientY - rect.top : ry - rect.top,
    }
    spawnSelectionParticles(rx, ry)
  }

  if (!reducedMotion.value) {
    pulseWaveOptionId.value = null
    if (waveTimer !== null) window.clearTimeout(waveTimer)
    void nextTick(() => {
      pulseWaveOptionId.value = optionId
      waveTimer = window.setTimeout(() => {
        pulseWaveOptionId.value = null
        waveTimer = null
      }, DEFAULT_MOTION_CONFIG.selectionDuration + 40)
    })
  }
}

function triggerOrbitalPulse(fromIdx: number, toIdx: number): void {
  if (reducedMotion.value) return
  if (orbitalPulseTimer !== null) {
    window.clearTimeout(orbitalPulseTimer)
    orbitalPulseTimer = null
  }
  orbitalPulse.value = {
    active: true,
    fromIdx,
    toIdx,
    key: orbitalPulse.value.key + 1,
  }
  orbitalPulseTimer = window.setTimeout(() => {
    orbitalPulse.value.active = false
    orbitalPulseTimer = null
  }, DEFAULT_MOTION_CONFIG.progressDuration + 40)
}

function resetQuestionScroll(): void {
  if (bodyScrollRef.value) {
    bodyScrollRef.value.scrollTop = 0
  }
}

function openPortrait(): void {
  const answers = completedV3Answers(session.value)
  if (props.questionnaireMode === 'normal' && answers) emit('portrait', answers)
}

function showCompletion(): void {
  synthesisActive.value = false
  showRecord.value = true
  openPortrait()
}

function startFinalSignalSynthesis(): void {
  if (reducedMotion.value) {
    showCompletion()
    return
  }

  synthesisActive.value = true
  synthesisProgress.value = 0
  const startMs = performance.now()
  const totalMs = DEFAULT_MOTION_CONFIG.synthesisDuration

  const drawSynthesis = (now: number) => {
    const elapsed = now - startMs
    const p = Math.min(1, Math.max(0, elapsed / totalMs))
    synthesisProgress.value = p

    const canvas = synthesisCanvasRef.value
    if (canvas) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const w = window.innerWidth
      const h = window.innerHeight
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr)
        canvas.height = Math.floor(h * dpr)
      }
      const ctx = canvas.getContext('2d')
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        ctx.clearRect(0, 0, w, h)
        const cx = w * 0.5
        const cy = h * 0.46
        const maxR = Math.min(w, h) * 0.34
        const ease = 1 - Math.pow(1 - p, 3)

        for (let i = 0; i < 42; i++) {
          const a = i * 2.39996 + p * 0.12
          const dist = maxR * (0.45 + ((i * 73) % 100) / 110) * (1 - ease * 0.16)
          const sx = cx + Math.cos(a) * dist
          const sy = cy + Math.sin(a) * dist
          const lum = (0.14 + 0.4 * Math.sin(p * Math.PI)) * (0.6 + (i % 3) * 0.2)
          ctx.fillStyle = `rgba(217, 220, 226, ${lum.toFixed(3)})`
          ctx.beginPath()
          ctx.arc(sx, sy, i % 5 === 0 ? 1.4 : 0.9, 0, Math.PI * 2)
          ctx.fill()
        }

        for (let n = 0; n < 9; n++) {
          const baseAng = (n / 9) * Math.PI * 2 - Math.PI * 0.5
          const startR = maxR * (0.94 + (n % 2) * 0.14)
          const curR = startR * Math.pow(1 - ease, 1.35)
          const swirlAng = baseAng + ease * 1.15

          ctx.beginPath()
          for (let s = 0; s <= 16; s++) {
            const frac = s / 16
            const stepEase = Math.max(0, ease - (1 - frac) * 0.36)
            const r = startR * Math.pow(1 - stepEase, 1.35)
            const ang = baseAng + stepEase * 1.15
            const px = cx + Math.cos(ang) * r
            const py = cy + Math.sin(ang) * r
            if (s === 0) ctx.moveTo(px, py)
            else ctx.lineTo(px, py)
          }
          ctx.strokeStyle = `rgba(197, 169, 135, ${(0.28 * (1 - p * 0.35)).toFixed(3)})`
          ctx.lineWidth = 0.85
          ctx.stroke()

          const ox = cx + Math.cos(swirlAng) * curR
          const oy = cy + Math.sin(swirlAng) * curR
          ctx.fillStyle = `rgba(228, 229, 232, ${(0.88 * (1 - p * 0.18)).toFixed(3)})`
          ctx.beginPath()
          ctx.arc(ox, oy, 2.2 - ease * 0.7, 0, Math.PI * 2)
          ctx.fill()
        }

        const ringFade = Math.max(0, (p - 0.25) / 0.75)
        const rings = [0.22, 0.42, 0.64]
        rings.forEach((mul, idx) => {
          const r = maxR * mul * (0.86 + 0.14 * ease)
          const sweep = Math.min(Math.PI * 2, ringFade * Math.PI * 2.25)
          ctx.beginPath()
          ctx.arc(cx, cy, r, -Math.PI * 0.5 + idx * 0.7, -Math.PI * 0.5 + idx * 0.7 + sweep)
          ctx.strokeStyle = `rgba(197, 169, 135, ${(0.28 - idx * 0.06) * ringFade})`
          ctx.lineWidth = idx === 0 ? 1.0 : 0.7
          ctx.stroke()
        })

        const coreR = 8 + ease * 36
        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreR)
        grad.addColorStop(0, `rgba(228, 229, 232, ${(0.34 + 0.48 * ease).toFixed(3)})`)
        grad.addColorStop(0.45, `rgba(197, 169, 135, ${(0.24 * ease).toFixed(3)})`)
        grad.addColorStop(1, 'rgba(197, 169, 135, 0)')
        ctx.fillStyle = grad
        ctx.beginPath()
        ctx.arc(cx, cy, coreR, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    if (p < 1) {
      synthesisRafId = window.requestAnimationFrame(drawSynthesis)
    } else {
      synthesisRafId = null
    }
  }

  void nextTick(() => {
    synthesisRafId = window.requestAnimationFrame(drawSynthesis)
  })

  synthesisTimer = window.setTimeout(() => {
    synthesisTimer = null
    if (synthesisRafId !== null) {
      window.cancelAnimationFrame(synthesisRafId)
      synthesisRafId = null
    }
    showCompletion()
  }, totalMs)
}

function finishAdvance(fromId: QuestionId): void {
  if (!commitScheduledAdvance(state, fromId)) return
  resetQuestionScroll()
  isExiting.value = false
  revealSeed.value += 1
  startTiming()
}

function confirmSelection(event?: MouseEvent): void {
  if (event && event.detail > 1) return
  const fromId = state.currentQuestionId
  const fromIdx = currentIdx.value
  const optionId = selectedOptionId.value
  if (!optionId || state.isLocked || state.submitted) return
  stopTiming()
  const outcome = confirmCurrentQuestion(state, fromId)
  if (!outcome.accepted) {
    if (outcome.reason === 'missing_answers') {
      session.value.currentQuestionId = state.currentQuestionId
      saveProgress()
      resetQuestionScroll()
      revealSeed.value += 1
    }
    startTiming()
    return
  }

  recordV3Confirmation(session.value, fromId, optionId)
  if (outcome.action === 'synthesize') {
    session.value.status = 'completed'
    saveProgress()
    startFinalSignalSynthesis()
    return
  }

  if (outcome.toQuestionId) session.value.currentQuestionId = outcome.toQuestionId
  saveProgress()
  triggerOrbitalPulse(fromIdx, fromIdx + 1)

  isExiting.value = !reducedMotion.value
  const exitMs = reducedMotion.value ? 150 : Math.round(DEFAULT_MOTION_CONFIG.transitionDuration * 0.48)
  transitionTimer = window.setTimeout(() => {
    transitionTimer = null
    finishAdvance(fromId)
  }, exitMs)
}

function goPrev(): void {
  if (state.isLocked || state.submitted || currentIdx.value === 0) return
  if (transitionTimer !== null) {
    window.clearTimeout(transitionTimer)
    transitionTimer = null
  }
  const fromIdx = currentIdx.value
  stopTiming()
  if (stepPreviousQuestion(state)) {
    session.value.currentQuestionId = state.currentQuestionId
    if (currentObservation.value) currentObservation.value.returnCount += 1
    saveProgress()
    isExiting.value = false
    triggerOrbitalPulse(fromIdx, fromIdx - 1)
    resetQuestionScroll()
    revealSeed.value += 1
  }
  startTiming()
}

function handleKeyDown(event: KeyboardEvent): void {
  if (synthesisActive.value) return
  if (showIntro.value || showRecord.value) {
    if (event.code === 'Escape' && !event.repeat) emit('cancel')
    return
  }
  const active = document.activeElement
  if (active?.closest('input, textarea, select')) return

  if (event.repeat && (event.code === 'Enter' || event.code === 'Space')) {
    event.preventDefault()
    return
  }
  if (event.code === 'Escape') {
    event.preventDefault()
    returnToRecord()
    return
  }
  if (state.isLocked || state.submitted) return

  const options = currentQuestion.value.options
  if (event.code === 'ArrowDown' || event.code === 'ArrowUp') {
    event.preventDefault()
    const currentIndex = options.findIndex((o) => o.id === selectedOptionId.value)
    const delta = event.code === 'ArrowDown' ? 1 : -1
    const nextIndex =
      currentIndex < 0
        ? event.code === 'ArrowDown'
          ? 0
          : options.length - 1
        : (currentIndex + delta + options.length) % options.length
    const nextOpt = options[nextIndex]
    if (nextOpt) {
      chooseOption(nextOpt.id)
      document.getElementById(`opt-${nextOpt.id}`)?.focus()
    }
    return
  }

  // Direct 1..6 numeric shortcut for swift keyboard selection
  if (/^Digit[1-9]$/.test(event.code)) {
    const idx = Number(event.code.slice(5)) - 1
    const picked = options[idx]
    if (picked) {
      event.preventDefault()
      chooseOption(picked.id)
      document.getElementById(`opt-${picked.id}`)?.focus()
    }
    return
  }

  if (event.code === 'ArrowLeft' && currentIdx.value > 0) {
    event.preventDefault()
    goPrev()
    return
  }

  if (event.code === 'Enter' && selectedOptionId.value) {
    if (active?.closest('button:not([role="radio"]), input')) return
    event.preventDefault()
    confirmSelection()
  }
}

onMounted(() => {
  if (!showIntro.value && !showRecord.value) beginSession()
  window.addEventListener('keydown', handleKeyDown)
  window.addEventListener('pagehide', checkpoint)
  document.addEventListener('visibilitychange', checkpoint)
})

onBeforeUnmount(() => {
  stopTiming()
  if (!showIntro.value) saveProgress()
  clearTimers()
  window.removeEventListener('keydown', handleKeyDown)
  window.removeEventListener('pagehide', checkpoint)
  document.removeEventListener('visibilitychange', checkpoint)
})
</script>

<template>
  <section
    id="questionnaire-overlay"
    class="quest-overlay cosmic-microgrid"
    :class="{ 'reduced-motion': reducedMotion, 'is-synthesizing': synthesisActive }"
    :style="motionCssVars"
    aria-label="Personal Gravity self-exploration observatory"
  >
    <div class="quest-backdrop" aria-hidden="true" />
    <canvas ref="fxCanvasRef" class="fx-canvas" aria-hidden="true" />

    <!-- Final Signal Synthesis Ceremony -->
    <div
      v-if="synthesisActive"
      id="signal-synthesis-stage"
      class="synthesis-stage"
      role="status"
      aria-live="polite"
    >
      <canvas ref="synthesisCanvasRef" class="synthesis-canvas" aria-hidden="true" />

      <div class="synthesis-hud">
        <div class="orbital-progress synthesis-nodes" aria-hidden="true">
          <div class="orbital-track-wrap">
            <div class="orbital-track-base" />
            <div class="orbital-track-active" style="width: 100%" />
            <div class="orbital-nodes">
              <span v-for="qid in QUESTION_ORDER" :key="qid" class="orbital-node completed">
                <span class="orbital-node-core" />
              </span>
            </div>
          </div>
        </div>

        <span class="synthesis-kicker">
          SIGNAL SYNTHESIS · 09 / 09 ORBITS LOCKED · {{ Math.round(synthesisProgress * 100) }}%
        </span>
        <p class="synthesis-title">正在汇聚九道引力信号，生成你的个人宇宙…</p>
      </div>
    </div>

    <!-- Frameless Editorial Briefing / Record State -->
    <section v-else-if="showIntro || showRecord" class="quest-editorial-column candidate-stage ed-scroll">
      <header class="quest-top">
        <div class="quest-brand">
          <span class="brand-diamond" aria-hidden="true" />
          <span class="quest-wordmark">PERSONAL GRAVITY</span>
        </div>
        <button type="button" class="quest-exit-btn" @click="emit('cancel')">
          ESC · RETURN
        </button>
      </header>

      <div class="candidate-body">
        <p class="q-meta">
          <span class="q-code">{{ bank.title }}</span>
          <span class="q-sep">·</span>
          <span class="q-title-en">{{ props.questionnaireMode === 'cognitive_test' ? '认知测试模式' : '观测档案' }}</span>
        </p>

        <h2 class="q-title-zh">
          {{ showIntro ? 'REAL LIFE. HIDDEN FORCES.' : session.status === 'completed' ? '观测记录已完成' : '已暂停当前观测' }}
        </h2>

        <p v-if="showIntro" class="q-prompt">{{ bank.instructions }}</p>
        <p v-else class="q-prompt">
          已完成 {{ answeredCount }} / {{ totalQuestions }} 道情境确认。你可以继续完成、查看个人引力画像，或导出本机记录。
        </p>

        <p v-if="showIntro" class="candidate-note">
          这是一套尚未经过心理测量学验证的自我探索问卷。{{ props.questionnaireMode === 'normal' ? '完成后将为你生成实时引力宇宙与内在画像。' : '此模式会在本机记录答题用时、修改次数与题目反馈，供题目优化使用。' }}
        </p>

        <p v-if="!savedLocally" class="validation-banner" role="alert">
          浏览器存储不可用。刷新或关闭前请下载记录。
        </p>

        <div class="candidate-actions">
          <button
            v-if="showIntro || session.status === 'exited'"
            id="btn-start-v3"
            class="ed-btn-primary"
            type="button"
            @click="beginSession"
          >
            {{ showIntro ? '开始观测 →' : '继续观测 →' }}
          </button>
          <button
            v-if="showRecord && session.status === 'completed' && props.questionnaireMode === 'normal'"
            id="btn-view-v3-portrait"
            class="ed-btn-primary"
            type="button"
            @click="openPortrait"
          >
            查看我的引力画像 →
          </button>
          <button
            v-if="showRecord && session.status === 'completed'"
            class="ed-btn-ghost"
            type="button"
            @click="restartSession"
          >
            开始新一轮观测
          </button>
          <button
            v-if="showRecord"
            id="btn-export-v3"
            class="ed-btn-ghost"
            type="button"
            @click="downloadRecord"
          >
            下载记录 JSON
          </button>
          <button class="ed-link-action" type="button" @click="emit('cancel')">
            ← 返回
          </button>
        </div>
      </div>
    </section>

    <!-- Main Single-Question Editorial Stage (Frameless, Hairline-Separated) -->
    <div v-else class="quest-editorial-column" :aria-busy="state.isLocked">
      <header class="quest-top">
        <div class="quest-brand">
          <span class="brand-diamond" aria-hidden="true" />
          <span class="quest-wordmark">PERSONAL GRAVITY</span>
          <span class="quest-step">
            {{ String(currentIdx + 1).padStart(2, '0') }} / {{ String(totalQuestions).padStart(2, '0') }}
          </span>
        </div>

        <button
          id="btn-exit-questionnaire"
          type="button"
          class="quest-exit-btn"
          :disabled="state.isLocked || state.submitted"
          @click="returnToRecord"
        >
          ESC · EXIT
        </button>
      </header>

      <!-- 9-Node Orbital Progress Hairline -->
      <div
        id="orbital-progress"
        class="orbital-progress"
        role="progressbar"
        :aria-valuenow="currentIdx + 1"
        aria-valuemin="1"
        :aria-valuemax="totalQuestions"
        :aria-label="`Observation step ${currentIdx + 1} of ${totalQuestions}`"
      >
        <div class="orbital-track-wrap">
          <div class="orbital-track-base" />
          <div class="orbital-track-active" :style="orbitalProgressTrackStyle" />
          <span
            v-if="orbitalPulse.active"
            :key="orbitalPulse.key"
            class="orbital-pulse-orb"
            :style="orbitalPulseStyle"
            aria-hidden="true"
          />
          <div class="orbital-nodes">
            <span
              v-for="(qid, idx) in QUESTION_ORDER"
              :key="qid"
              :id="`orbital-node-${qid}`"
              class="orbital-node"
              :class="{
                completed: isNodeCompleted(qid),
                current: isNodeCurrent(qid),
                pending: !isNodeCompleted(qid) && !isNodeCurrent(qid),
              }"
              :title="`${String(idx + 1).padStart(2, '0')} · ${questionMap[qid].title}`"
            >
              <span class="orbital-node-halo" aria-hidden="true" />
              <span class="orbital-node-core" aria-hidden="true" />
            </span>
          </div>
        </div>
      </div>

      <!-- Validation Banner -->
      <div v-if="state.validationError" id="quest-validation-error" class="validation-banner" role="alert">
        {{ state.validationError }}
      </div>

      <!-- Scrollable Question & Hairline-Separated Options Stage -->
      <div
        ref="bodyScrollRef"
        :key="`${currentQuestion.id}-${revealSeed}`"
        class="quest-body ed-scroll"
        :class="{ 'quest-body-exit': isExiting }"
      >
        <div class="q-header-block">
          <div class="q-meta q-reveal-meta">
            <span class="q-code">{{ currentQuestion.id }}</span>
            <span class="q-sep">·</span>
            <span class="q-title-en">{{ categoryLabels[currentQuestion.category] }}</span>
          </div>

          <h2 class="q-title-zh q-reveal-title">{{ currentQuestion.title }}</h2>
          <p class="q-prompt q-reveal-desc">{{ currentQuestion.prompt }}</p>
        </div>

        <div
          class="options-list"
          :class="{
            'has-selection': Boolean(selectedOptionId),
          }"
          role="radiogroup"
          :aria-label="currentQuestion.title"
        >
          <button
            v-for="(opt, optIndex) in currentQuestion.options"
            :key="opt.id"
            :id="`opt-${opt.id}`"
            type="button"
            role="radio"
            class="option-row q-reveal-option"
            :class="{
              selected: selectedOptionId === opt.id,
              dimmed: Boolean(selectedOptionId) && selectedOptionId !== opt.id,
            }"
            :style="{ '--opt-index': optIndex }"
            :aria-checked="selectedOptionId === opt.id"
            :disabled="state.isLocked || state.submitted"
            @click="chooseOption(opt.id, $event)"
          >
            <!-- Soft radial light wave on selection -->
            <span
              v-if="pulseWaveOptionId === opt.id"
              class="opt-radial-wave"
              :style="{ left: `${pulseWaveOrigin.x}px`, top: `${pulseWaveOrigin.y}px` }"
              aria-hidden="true"
            />

            <span class="opt-reticle" aria-hidden="true">
              <span class="opt-reticle-ring" />
              <svg
                v-if="selectedOptionId === opt.id"
                class="opt-check-svg"
                viewBox="0 0 12 12"
                fill="none"
              >
                <path
                  d="M2.6 6.2L5.0 8.5L9.5 3.6"
                  stroke="currentColor"
                  stroke-width="1.5"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
              <span v-else class="opt-letter">{{ opt.id.slice(-1) }}</span>
            </span>

            <span class="opt-text">{{ opt.text }}</span>

            <span
              class="opt-selected-tag"
              :class="{ 'tag-hidden': selectedOptionId !== opt.id }"
              aria-hidden="true"
            >
              {{ state.isLocked ? 'LOCKING' : state.confirmedIds[currentQuestion.id] ? 'CONFIRMED' : 'SELECTED' }}
            </span>
          </button>
        </div>

        <details v-if="currentObservation" class="candidate-feedback">
          <summary>题目反馈（选填）</summary>
          <label><input v-model="currentObservation.difficultyUnderstanding" type="checkbox" @change="saveProgress" /> 这题不容易理解</label>
          <label><input v-model="currentObservation.multipleOptionsFit" type="checkbox" @change="saveProgress" /> 有多个选项同时符合</label>
        </details>
      </div>

      <p v-if="!savedLocally" class="validation-banner" role="alert">浏览器存储不可用。退出前可下载记录。</p>

      <!-- Fixed Bottom Editorial Confirmation Bar -->
      <footer class="quest-footer">
        <button
          id="btn-q-prev"
          type="button"
          class="ed-link-action prev-btn"
          :disabled="currentIdx === 0 || state.isLocked || state.submitted"
          @click="goPrev"
        >
          ← BACK
        </button>

        <span class="quest-note desktop-only">
          {{ String(answeredCount).padStart(2, '0') }} / {{ String(totalQuestions).padStart(2, '0') }} OBSERVED
        </span>

        <button
          :id="isLastQuestion ? 'btn-q-submit' : 'btn-q-confirm'"
          type="button"
          class="confirm-btn"
          :class="{
            ready: Boolean(selectedOptionId) && !state.isLocked && !state.submitted,
            final: isLastQuestion,
          }"
          :disabled="!selectedOptionId || state.isLocked || state.submitted"
          @click="confirmSelection"
        >
          <span class="confirm-dot" aria-hidden="true" />
          <span>{{ isLastQuestion ? 'CONFIRM & GENERATE →' : 'CONFIRM SELECTION →' }}</span>
        </button>
      </footer>
    </div>
  </section>
</template>

<style scoped>
.quest-overlay {
  position: fixed;
  inset: 0;
  z-index: 42;
  display: flex;
  justify-content: center;
  overflow: hidden;
  pointer-events: auto;
}

.quest-backdrop {
  position: absolute;
  inset: 0;
  background: radial-gradient(circle at 50% 34%, rgba(8, 10, 15, 0.78), rgba(8, 10, 15, 0.94));
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
}

.fx-canvas,
.synthesis-canvas {
  position: fixed;
  inset: 0;
  width: 100vw;
  height: 100dvh;
  pointer-events: none;
}

.fx-canvas {
  z-index: 48;
}

/* Final Signal Synthesis Ceremony */
.synthesis-stage {
  position: relative;
  z-index: 3;
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  padding: 24px var(--gutter-x) max(12dvh, 72px);
}

.synthesis-hud {
  position: relative;
  z-index: 4;
  width: 100%;
  max-width: 460px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  text-align: center;
  animation: qContentReveal 420ms var(--ease-editorial) both;
}

.synthesis-nodes {
  width: 100%;
  padding: 0;
  border-bottom: none;
}

.synthesis-kicker {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.2em;
  color: var(--ink-accent);
  font-variant-numeric: tabular-nums;
}

.synthesis-title {
  font-family: var(--font-body);
  font-size: 14.5px;
  letter-spacing: 0.05em;
  color: var(--ink-primary);
}

/* Frameless Editorial Column (Desktop 760-860px, Mobile Full-Bleed 100dvh) */
.quest-editorial-column {
  position: relative;
  z-index: 2;
  width: 100%;
  max-width: 840px;
  height: 100dvh;
  padding: max(20px, env(safe-area-inset-top)) var(--gutter-x) 0;
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.candidate-stage {
  justify-content: flex-start;
  overflow-y: auto;
  padding-bottom: max(32px, env(safe-area-inset-bottom));
}

.candidate-body {
  margin-top: clamp(32px, 10vh, 96px);
  max-width: 620px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.candidate-note {
  font-family: var(--font-body);
  font-size: 13.5px;
  line-height: 1.75;
  color: var(--ink-muted);
}

.candidate-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  margin-top: 10px;
}

/* Top Observatory Bar */
.quest-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 8px 0 18px;
  flex-shrink: 0;
}

.quest-brand {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.brand-diamond {
  width: 6px;
  height: 6px;
  border: 1px solid var(--ink-accent);
  transform: rotate(45deg);
  flex-shrink: 0;
}

.quest-wordmark {
  font-family: var(--font-display);
  font-size: 12.5px;
  font-weight: 500;
  letter-spacing: 0.22em;
  color: var(--ink-primary);
  white-space: nowrap;
}

.quest-step {
  padding-left: 12px;
  border-left: 1px solid var(--hairline);
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.16em;
  color: var(--ink-accent);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.quest-exit-btn {
  min-height: 32px;
  padding: 0 4px;
  background: transparent;
  border: none;
  border-bottom: 1px solid transparent;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.16em;
  color: var(--ink-muted);
  cursor: pointer;
  white-space: nowrap;
  transition: color var(--dur-hover) var(--ease-editorial), border-color var(--dur-hover) var(--ease-editorial);
}

.quest-exit-btn:hover:not(:disabled) {
  color: var(--ink-primary);
  border-bottom-color: var(--hairline-strong);
}

.quest-exit-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

/* 9-Node Orbital Progress Hairline */
.orbital-progress {
  padding: 6px 0 22px;
  flex-shrink: 0;
}

.orbital-track-wrap {
  position: relative;
  height: 18px;
  display: flex;
  align-items: center;
}

.orbital-track-base {
  position: absolute;
  left: 0;
  right: 0;
  top: 50%;
  height: 1px;
  transform: translateY(-50%);
  background: var(--hairline);
}

.orbital-track-active {
  position: absolute;
  left: 0;
  top: 50%;
  height: 1px;
  transform: translateY(-50%);
  background: linear-gradient(90deg, rgba(197, 169, 135, 0.36), rgba(197, 169, 135, 0.92));
  transition: width var(--pg-progress-dur, 400ms) var(--ease-editorial);
}

.orbital-pulse-orb {
  position: absolute;
  top: 50%;
  left: var(--pulse-from, 0%);
  width: 6px;
  height: 6px;
  border-radius: 50%;
  transform: translate(-50%, -50%);
  background: var(--ink-primary);
  box-shadow: 0 0 12px rgba(197, 169, 135, 0.85);
  animation: orbitalTravel var(--pg-progress-dur, 400ms) var(--ease-editorial) forwards;
}

@keyframes orbitalTravel {
  0% {
    left: var(--pulse-from, 0%);
    opacity: 0.95;
  }
  100% {
    left: var(--pulse-to, 100%);
    opacity: 0;
  }
}

.orbital-nodes {
  position: relative;
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.orbital-node {
  position: relative;
  width: 12px;
  height: 12px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.orbital-node-core {
  width: 4.5px;
  height: 4.5px;
  border-radius: 50%;
  background: var(--bg-void);
  border: 1px solid rgba(217, 220, 226, 0.28);
  transition:
    transform 240ms var(--ease-editorial),
    background-color 240ms ease-out,
    border-color 240ms ease-out,
    box-shadow 240ms ease-out;
}

.orbital-node.completed .orbital-node-core {
  width: 5px;
  height: 5px;
  border-radius: 0;
  transform: rotate(45deg);
  background: var(--ink-accent);
  border-color: var(--ink-accent);
}

.orbital-node.current .orbital-node-core {
  width: 6px;
  height: 6px;
  background: var(--ink-primary);
  border-color: var(--ink-primary);
  box-shadow: 0 0 10px rgba(217, 220, 226, 0.65);
}

.orbital-node-halo {
  position: absolute;
  inset: -3px;
  border-radius: 50%;
  border: 1px solid transparent;
  transition: border-color 240ms var(--ease-editorial);
}

.orbital-node.current .orbital-node-halo {
  border-color: rgba(197, 169, 135, 0.52);
}

.validation-banner {
  margin-bottom: 12px;
  padding: 10px 14px;
  border-left: 2px solid var(--gravity-re);
  background: rgba(223, 138, 88, 0.08);
  font-family: var(--font-body);
  font-size: 13px;
  color: #f3c6a8;
  flex-shrink: 0;
}

/* Main Scrollable Editorial Question Body */
.quest-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  touch-action: pan-y;
  padding: clamp(12px, 3vh, 32px) 0 28px;
  transition: opacity 200ms var(--ease-editorial), transform 200ms var(--ease-editorial);
}

.quest-body-exit {
  opacity: 0;
  transform: translateY(-6px);
}

.q-header-block {
  margin-bottom: clamp(22px, 3.6vh, 36px);
}

.q-meta {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  font-family: var(--font-mono);
  font-size: 10.5px;
  letter-spacing: 0.18em;
  color: var(--ink-muted);
  margin-bottom: 12px;
}

.q-code {
  color: var(--ink-accent);
}

.q-title-zh {
  font-family: var(--font-body);
  font-size: clamp(22px, 2.6vw, 30px);
  font-weight: 500;
  line-height: 1.36;
  letter-spacing: 0.01em;
  color: var(--ink-primary);
  margin-bottom: 10px;
}

.q-prompt {
  max-width: 680px;
  font-family: var(--font-body);
  font-size: clamp(14.5px, 1.3vw, 16px);
  font-weight: 400;
  line-height: 1.75;
  color: var(--ink-secondary);
}

/* Hairline-Separated Options (No Heavy Rectangular Box Cards) */
.options-list {
  display: flex;
  flex-direction: column;
  border-top: 1px solid var(--hairline);
  border-bottom: 1px solid var(--hairline);
}

.option-row {
  position: relative;
  overflow: hidden;
  width: 100%;
  display: grid;
  grid-template-columns: 32px 1fr auto;
  align-items: center;
  gap: 16px;
  padding: 18px 14px 18px 8px;
  background: transparent;
  border: none;
  border-bottom: 1px solid var(--hairline-subtle);
  text-align: left;
  cursor: pointer;
  transition:
    background-color var(--dur-hover) var(--ease-editorial),
    opacity var(--dur-select) var(--ease-editorial),
    border-color var(--dur-hover) var(--ease-editorial);
}

.option-row:last-child {
  border-bottom: none;
}

.option-row::before {
  content: '';
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 2px;
  background: var(--ink-accent);
  transform: scaleY(0);
  transform-origin: center;
  transition: transform 240ms var(--ease-editorial);
}

.option-row:hover:not(:disabled) {
  background: rgba(217, 220, 226, 0.035);
}

.option-row.dimmed {
  opacity: 0.46;
}

.option-row.dimmed:hover:not(:disabled) {
  opacity: 0.85;
}

.option-row.selected {
  opacity: 1;
  background: linear-gradient(90deg, rgba(197, 169, 135, 0.1) 0%, rgba(197, 169, 135, 0.02) 78%, transparent 100%);
}

.option-row.selected::before {
  transform: scaleY(1);
}

.option-row:disabled {
  cursor: default;
}

.opt-radial-wave {
  position: absolute;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  transform: translate(-50%, -50%) scale(0.3);
  background: radial-gradient(circle, rgba(197, 169, 135, 0.28) 0%, rgba(197, 169, 135, 0) 70%);
  pointer-events: none;
  animation: optionWave var(--pg-select-dur, 320ms) var(--ease-editorial) forwards;
}

@keyframes optionWave {
  to {
    transform: translate(-50%, -50%) scale(16);
    opacity: 0;
  }
}

.opt-reticle {
  position: relative;
  width: 24px;
  height: 24px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.opt-reticle-ring {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  border: 1px solid var(--hairline-strong);
  transition: border-color var(--dur-hover) var(--ease-editorial), background-color var(--dur-hover) var(--ease-editorial);
}

.option-row:hover .opt-reticle-ring {
  border-color: var(--ink-primary);
}

.option-row.selected .opt-reticle-ring {
  border-color: var(--ink-accent);
  background: rgba(197, 169, 135, 0.16);
}

.opt-letter {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.06em;
  color: var(--ink-muted);
}

.opt-check-svg {
  width: 12px;
  height: 12px;
  color: var(--ink-accent);
}

.opt-text {
  font-family: var(--font-body);
  font-size: clamp(14.5px, 1.3vw, 15.5px);
  line-height: 1.68;
  color: var(--ink-primary);
}

.opt-selected-tag {
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.16em;
  color: var(--ink-accent);
  white-space: nowrap;
  transition: opacity 200ms var(--ease-editorial);
}

.opt-selected-tag.tag-hidden {
  opacity: 0;
}

.candidate-feedback {
  margin-top: 20px;
  color: var(--ink-secondary);
  font-size: 13px;
}

.candidate-feedback label {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 36px;
}

/* Staggered Editorial Reveal Animations */
.q-reveal-meta {
  animation: qContentReveal var(--pg-q-enter-dur, 420ms) var(--ease-editorial) both;
}

.q-reveal-title {
  animation: qContentReveal var(--pg-q-enter-dur, 420ms) var(--ease-editorial) 45ms both;
}

.q-reveal-desc {
  animation: qContentReveal var(--pg-q-enter-dur, 420ms) var(--ease-editorial) 90ms both;
}

.q-reveal-option {
  animation: qContentReveal var(--pg-q-enter-dur, 420ms) var(--ease-editorial)
    calc(115ms + var(--opt-index, 0) * var(--pg-opt-stagger, 36ms)) both;
}

@keyframes qContentReveal {
  from {
    opacity: 0;
    transform: translateY(7px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

/* Fixed Bottom Confirmation Bar */
.quest-footer {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 16px 0 max(20px, env(safe-area-inset-bottom));
  border-top: 1px solid var(--hairline);
  background: rgba(8, 10, 15, 0.88);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}

.prev-btn:disabled {
  opacity: 0.28;
  cursor: not-allowed;
}

.quest-note {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.16em;
  color: var(--ink-muted);
  font-variant-numeric: tabular-nums;
}

.confirm-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  min-height: 44px;
  padding: 0 22px;
  background: transparent;
  border: 1px solid var(--hairline);
  border-radius: var(--radius-xs);
  font-family: var(--font-mono);
  font-size: 10.5px;
  font-weight: 500;
  letter-spacing: 0.15em;
  color: var(--ink-muted);
  cursor: not-allowed;
  white-space: nowrap;
  transition:
    background-color var(--dur-hover) ease-out,
    border-color var(--dur-hover) ease-out,
    color var(--dur-hover) ease-out,
    transform var(--dur-press) ease-out;
}

.confirm-btn.ready {
  background: var(--ink-cold);
  border-color: var(--ink-cold);
  color: var(--bg-void);
  cursor: pointer;
}

@media (hover: hover) {
  .confirm-btn.ready:hover {
    background: var(--ink-accent);
    border-color: var(--ink-accent);
  }
}

.confirm-btn.ready:not(:disabled):active {
  transform: scale(0.96);
}

.confirm-btn.ready.final {
  background: var(--ink-accent);
  border-color: var(--ink-accent);
  color: var(--bg-void);
}

.confirm-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: currentColor;
  opacity: 0.72;
}

@media (prefers-reduced-motion: reduce) {
  .q-reveal-meta,
  .q-reveal-title,
  .q-reveal-desc,
  .q-reveal-option,
  .opt-radial-wave,
  .orbital-pulse-orb {
    animation: none !important;
    opacity: 1 !important;
    transform: none !important;
  }
}

/* Dedicated Mobile Vertical Questionnaire (375×812 / 390×844 / 430×932) */
@media (max-width: 767px) {
  .desktop-only {
    display: none !important;
  }

  .quest-editorial-column {
    padding: max(12px, env(safe-area-inset-top)) 20px 0;
  }

  .quest-top {
    padding: 4px 0 12px;
  }

  .quest-wordmark {
    font-size: 11px;
    letter-spacing: 0.16em;
  }

  .quest-step {
    padding-left: 10px;
    font-size: 10.5px;
  }

  .orbital-progress {
    padding: 2px 0 14px;
  }

  .quest-body {
    padding: 10px 0 22px;
  }

  .q-header-block {
    margin-bottom: 18px;
  }

  .q-title-zh {
    font-size: 21px;
    line-height: 1.38;
  }

  .q-prompt {
    font-size: 14px;
    line-height: 1.68;
  }

  .option-row {
    grid-template-columns: 28px 1fr;
    gap: 12px;
    padding: 15px 6px 15px 6px;
  }

  .opt-selected-tag {
    display: none;
  }

  .opt-text {
    font-size: 14.5px;
    line-height: 1.58;
  }

  .quest-footer {
    padding: 12px 0 max(16px, env(safe-area-inset-bottom));
    gap: 12px;
  }

  .confirm-btn {
    flex: 1;
    min-height: 46px;
    padding: 0 14px;
    font-size: 10px;
    letter-spacing: 0.12em;
  }
}
</style>
