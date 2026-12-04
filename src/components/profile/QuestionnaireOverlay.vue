<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { QUESTION_ORDER } from '../../data/questionBank'
import { categoryLabels, questionBankV3, V3_QUESTION_MAP, type QuestionnaireMode, type V3OptionId, type V3Answers } from '../../data/questionBankV3'
import {
  completedV3Answers, createV3Session, exportV3Session, loadV3Session, recordV3Confirmation,
  restoreV3Machine, saveV3Session,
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

const props = defineProps<{ questionnaireMode: QuestionnaireMode }>()
const emit = defineEmits<{ (e: 'cancel'): void; (e: 'portrait', answers: V3Answers): void }>()

const restored = loadV3Session(props.questionnaireMode)
const session = ref(restored ?? createV3Session(props.questionnaireMode))
const state = reactive(restoreV3Machine(session.value))
const showIntro = ref(!restored)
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
  if (currentObservation.value && !document.hidden && !showIntro.value && !showRecord.value && !state.isLocked) {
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
  session.value.status = 'exited'
  session.value.explicitlyExited = true
  showRecord.value = true
  saveProgress()
}

function restartSession(): void {
  session.value = createV3Session(props.questionnaireMode)
  Object.assign(state, restoreV3Machine(session.value))
  showRecord.value = false
  showIntro.value = true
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

// Orbital progress traveling light state
const orbitalPulse = ref<{ active: boolean; fromIdx: number; toIdx: number; key: number }>({
  active: false,
  fromIdx: 0,
  toIdx: 0,
  key: 0,
})

// Final Signal Synthesis state (after Q09 confirmed)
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
const currentQuestion = computed(() => V3_QUESTION_MAP[state.currentQuestionId])
const totalQuestions = questionBankV3.questions.length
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
  const count = 11
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.42
    const dist = 34 + Math.random() * 44
    const sx = targetX + Math.cos(angle) * dist
    const sy = targetY + Math.sin(angle) * dist
    // Slight tangential curvature so motes glide like orbital dust rather than linear darts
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
      size: 1.1 + Math.random() * 1.1,
      alpha: 0.45 + Math.random() * 0.35,
      startMs: now + i * 10,
      durationMs: dur + Math.random() * 80,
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
    // Smooth cubic-out convergence
    const t = 1 - Math.pow(1 - raw, 3)
    const inv = 1 - t
    const x = inv * inv * m.sx + 2 * inv * t * m.cpx + t * t * m.tx
    const y = inv * inv * m.sy + 2 * inv * t * m.cpy + t * t * m.ty
    const fade = Math.sin(raw * Math.PI) * m.alpha

    ctx.fillStyle = `rgba(235, 200, 154, ${fade.toFixed(3)})`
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

  // Compute radial wave origin and particle convergence reticle coordinates
  const btn = event?.currentTarget as HTMLElement | null
  if (btn) {
    const rect = btn.getBoundingClientRect()
    const reticle = btn.querySelector('.opt-reticle') as HTMLElement | null
    const rRect = reticle?.getBoundingClientRect()
    const rx = rRect ? rRect.left + rRect.width * 0.5 : rect.left + 28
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
        const cy = h * 0.48
        const maxR = Math.min(w, h) * 0.36
        const ease = 1 - Math.pow(1 - p, 3)

        // 1. Background starlight gently intensifies
        for (let i = 0; i < 42; i++) {
          const a = i * 2.39996 + p * 0.12
          const dist = maxR * (0.45 + ((i * 73) % 100) / 110) * (1 - ease * 0.16)
          const sx = cx + Math.cos(a) * dist
          const sy = cy + Math.sin(a) * dist
          const lum = (0.14 + 0.42 * Math.sin(p * Math.PI)) * (0.6 + (i % 3) * 0.2)
          ctx.fillStyle = `rgba(234, 231, 224, ${lum.toFixed(3)})`
          ctx.beginPath()
          ctx.arc(sx, sy, i % 5 === 0 ? 1.5 : 0.95, 0, Math.PI * 2)
          ctx.fill()
        }

        // 2. Nine choice signals converge along curved gravity spirals to central focus
        for (let n = 0; n < 9; n++) {
          const baseAng = (n / 9) * Math.PI * 2 - Math.PI * 0.5
          const startR = maxR * (0.94 + (n % 2) * 0.14)
          const curR = startR * Math.pow(1 - ease, 1.35)
          const swirlAng = baseAng + ease * 1.15

          // Faint curved convergence wake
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
          ctx.strokeStyle = `rgba(229, 185, 138, ${(0.26 * (1 - p * 0.35)).toFixed(3)})`
          ctx.lineWidth = 0.85
          ctx.stroke()

          // Converging signal orb
          const ox = cx + Math.cos(swirlAng) * curR
          const oy = cy + Math.sin(swirlAng) * curR
          ctx.fillStyle = `rgba(245, 224, 192, ${(0.88 * (1 - p * 0.18)).toFixed(3)})`
          ctx.beginPath()
          ctx.arc(ox, oy, 2.3 - ease * 0.7, 0, Math.PI * 2)
          ctx.fill()
        }

        // 3. Concentric orbital structure materializes around central gravity center
        const ringFade = Math.max(0, (p - 0.25) / 0.75)
        const rings = [0.22, 0.42, 0.64]
        rings.forEach((mul, idx) => {
          const r = maxR * mul * (0.86 + 0.14 * ease)
          const sweep = Math.min(Math.PI * 2, ringFade * Math.PI * 2.25)
          ctx.beginPath()
          ctx.arc(cx, cy, r, -Math.PI * 0.5 + idx * 0.7, -Math.PI * 0.5 + idx * 0.7 + sweep)
          ctx.strokeStyle = `rgba(229, 185, 138, ${(0.28 - idx * 0.06) * ringFade})`
          ctx.lineWidth = idx === 0 ? 1.0 : 0.7
          ctx.stroke()
        })

        // 4. Central singularity ignition (restrained warm glow, never white flash)
        const coreR = 8 + ease * 36
        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreR)
        grad.addColorStop(0, `rgba(247, 232, 206, ${(0.35 + 0.52 * ease).toFixed(3)})`)
        grad.addColorStop(0.45, `rgba(229, 185, 138, ${(0.24 * ease).toFixed(3)})`)
        grad.addColorStop(1, 'rgba(229, 185, 138, 0)')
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
  const exitMs = reducedMotion.value ? 160 : Math.round(DEFAULT_MOTION_CONFIG.transitionDuration * 0.48)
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
  if (event.repeat && (event.code === 'Enter' || event.code === 'Space')) {
    event.preventDefault()
    return
  }
  if (event.code === 'Escape') {
    event.preventDefault()
    returnToRecord()
    return
  }
  if (event.code === 'Enter' && selectedOptionId.value) {
    const active = document.activeElement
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
    class="quest-overlay"
    :class="{ 'reduced-motion': reducedMotion, 'is-synthesizing': synthesisActive }"
    :style="motionCssVars"
    aria-label="Personal Gravity self-exploration observatory"
  >
    <div class="quest-backdrop" />

    <!-- Micro-particle convergence canvas (selection feedback) -->
    <canvas ref="fxCanvasRef" class="fx-canvas" aria-hidden="true" />

    <!-- Q09 confirmation ceremony -->
    <div
      v-if="synthesisActive"
      id="signal-synthesis-stage"
      class="synthesis-stage"
      role="status"
      aria-live="polite"
    >
      <canvas ref="synthesisCanvasRef" class="synthesis-canvas" aria-hidden="true" />

      <div class="synthesis-hud">
        <!-- All 9 orbital nodes illuminated -->
        <div class="orbital-progress synthesis-nodes" aria-hidden="true">
          <div class="orbital-track-base" />
          <div class="orbital-track-active" style="width: 100%" />
          <div class="orbital-nodes">
            <span v-for="qid in QUESTION_ORDER" :key="qid" class="orbital-node completed" />
          </div>
        </div>

        <span class="synthesis-kicker">
          RECORD COMPLETE · 09 / 09 ORBITS LOCKED · {{ Math.round(synthesisProgress * 100) }}%
        </span>
        <p class="synthesis-title">正在确认九道题的答题记录</p>
      </div>
    </div>

    <section v-else-if="showIntro || showRecord" class="quest-shell candidate-panel">
      <p class="q-meta">{{ questionBankV3.title }} · {{ props.questionnaireMode === 'cognitive_test' ? '认知测试' : '探索模式' }}</p>
      <h2 class="q-title-zh">{{ showIntro ? 'REAL LIFE. HIDDEN FORCES.' : session.status === 'completed' ? '答题完成' : '已退出答题' }}</h2>
      <p v-if="showIntro">{{ questionBankV3.instructions }}</p>
      <p v-else>{{ answeredCount }} / {{ totalQuestions }} 题已确认。可下载本机记录。</p>
      <p v-if="showIntro">这是尚未经过心理测量学验证的自我探索问卷。{{ props.questionnaireMode === 'normal' ? '完成后可查看引力画像。' : '完成后可下载答题记录。' }}</p>
      <p v-if="showIntro && props.questionnaireMode === 'cognitive_test'">
        此模式在本机记录答题用时、修改次数和你主动勾选的反馈，供题目优化使用。
      </p>
      <p v-if="!savedLocally" role="alert">浏览器存储不可用。刷新或关闭前请下载记录。</p>
      <div class="candidate-actions">
        <button v-if="showIntro || session.status === 'exited'" id="btn-start-v3" class="nav-btn" type="button" @click="beginSession">
          {{ showIntro ? '开始答题' : '继续答题' }}
        </button>
        <button v-if="showRecord && session.status === 'completed' && props.questionnaireMode === 'normal'" id="btn-view-v3-portrait" class="nav-btn" type="button" @click="openPortrait">查看引力画像</button>
        <button v-if="showRecord" id="btn-export-v3" class="nav-btn" type="button" @click="downloadRecord">下载答题记录 JSON</button>
        <button v-if="showRecord && session.status === 'completed'" class="nav-btn" type="button" @click="restartSession">开始新一轮</button>
        <button class="nav-btn" type="button" @click="emit('cancel')">返回</button>
      </div>
    </section>

    <div v-else class="quest-shell" :aria-busy="state.isLocked">
      <header class="quest-top">
        <div class="quest-brand">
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

      <!-- 9-Node Orbital Progress Indicator (Fine Observatory Track) -->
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
              :title="`${String(idx + 1).padStart(2, '0')} · ${V3_QUESTION_MAP[qid].title}`"
            >
              <span class="orbital-node-halo" aria-hidden="true" />
              <span class="orbital-node-core" aria-hidden="true" />
            </span>
          </div>
        </div>
      </div>

      <!-- Explicit Missing-Answer Validation Banner -->
      <div v-if="state.validationError" id="quest-validation-error" class="validation-banner" role="alert">
        {{ state.validationError }}
      </div>

      <!-- Single Question Content Stage -->
      <div
        ref="bodyScrollRef"
        :key="`${currentQuestion.id}-${revealSeed}`"
        class="quest-body"
        :class="{ 'quest-body-exit': isExiting }"
      >
        <div class="q-meta q-reveal-meta">
          <span class="q-code">{{ currentQuestion.id }}</span>
          <span class="q-sep">·</span>
          <span class="q-title-en">{{ categoryLabels[currentQuestion.category] }}</span>
        </div>

        <h2 class="q-title-zh q-reveal-title">{{ currentQuestion.title }}</h2>
        <p class="q-prompt q-reveal-desc">{{ currentQuestion.prompt }}</p>

        <div
          class="options-list"
          :class="{
            compact: currentQuestion.options.length > 5,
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
            class="option-card q-reveal-option"
            :class="{
              selected: selectedOptionId === opt.id,
              dimmed: Boolean(selectedOptionId) && selectedOptionId !== opt.id,
            }"
            :style="{ '--opt-index': optIndex }"
            :aria-checked="selectedOptionId === opt.id"
            :disabled="state.isLocked || state.submitted"
            @click="chooseOption(opt.id, $event)"
          >
            <!-- Soft radial light ripple on selection -->
            <span
              v-if="pulseWaveOptionId === opt.id"
              class="opt-radial-wave"
              :style="{ left: `${pulseWaveOrigin.x}px`, top: `${pulseWaveOrigin.y}px` }"
              aria-hidden="true"
            />

            <!-- Non-color-dependent circular confirmation reticle -->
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

            <!-- Accessible non-color selected marker -->
            <span
              class="opt-selected-tag"
              :class="{ 'tag-hidden': selectedOptionId !== opt.id }"
              aria-hidden="true"
            >
              {{ state.isLocked ? 'CONFIRMING' : state.confirmedIds[currentQuestion.id] ? 'CONFIRMED' : 'SELECTED' }}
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
      <!-- Observatory Footer: Previous + Explicit Confirm Selection -->
      <footer class="quest-footer">
        <button
          id="btn-q-prev"
          type="button"
          class="nav-btn"
          :disabled="currentIdx === 0 || state.isLocked || state.submitted"
          @click="goPrev"
        >
          ← PREVIOUS
        </button>

        <span class="quest-note">
          {{ String(answeredCount).padStart(2, '0') }} / {{ String(totalQuestions).padStart(2, '0') }} OBSERVED
        </span>

        <button
          :id="isLastQuestion ? 'btn-q-submit' : 'btn-q-confirm'"
          type="button"
          class="nav-btn confirm-btn"
          :class="{
            ready: Boolean(selectedOptionId) && !state.isLocked && !state.submitted,
            final: isLastQuestion,
          }"
          :disabled="!selectedOptionId || state.isLocked || state.submitted"
          @click="confirmSelection"
        >
          <span class="confirm-dot" aria-hidden="true" />
          <span>{{ isLastQuestion ? 'CONFIRM & FINISH →' : 'CONFIRM SELECTION →' }}</span>
        </button>
      </footer>
    </div>
  </section>
</template>

<style scoped>
.quest-overlay {
  position: fixed;
  inset: 0;
  z-index: 40;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  overflow: hidden;
  pointer-events: auto;
}

.quest-backdrop {
  position: absolute;
  inset: 0;
  background: radial-gradient(circle at 50% 42%, rgba(6, 7, 10, 0.72), rgba(4, 5, 8, 0.93));
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
}

.fx-canvas {
  position: fixed;
  inset: 0;
  width: 100vw;
  height: 100dvh;
  z-index: 45;
  pointer-events: none;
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
  padding-bottom: max(12dvh, 72px);
}

.synthesis-canvas {
  position: fixed;
  inset: 0;
  width: 100vw;
  height: 100dvh;
  pointer-events: none;
}

.synthesis-hud {
  position: relative;
  z-index: 4;
  width: 100%;
  max-width: 440px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  text-align: center;
  animation: qContentReveal 420ms var(--ease-editorial) both;
}

.synthesis-nodes {
  width: 100%;
  padding: 0 12px;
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
  font-size: 14px;
  letter-spacing: 0.06em;
  color: var(--ink-primary);
}

/* Single-Question Observatory Shell */
.quest-shell {
  position: relative;
  z-index: 2;
  width: 100%;
  max-width: 692px;
  max-height: calc(100dvh - 32px);
  display: flex;
  flex-direction: column;
  background: rgba(9, 11, 16, 0.88);
  border: 1px solid var(--hairline);
  border-radius: var(--radius-md);
  box-shadow: 0 32px 84px rgba(0, 0, 0, 0.72);
  overflow: hidden;
}

.candidate-panel {
  overflow-y: auto;
  padding: clamp(18px, 5vw, 32px);
  gap: 12px;
  color: var(--ink-secondary);
  font-family: var(--font-zh);
}

.candidate-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.candidate-feedback {
  margin-top: 16px;
  color: var(--ink-secondary);
  font-size: 13px;
}

.candidate-feedback label {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 36px;
}

.quest-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 18px 26px 12px;
}

.quest-brand {
  display: inline-flex;
  align-items: center;
  gap: 14px;
  min-width: 0;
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
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.14em;
  color: var(--ink-accent);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.quest-exit-btn {
  min-height: 32px;
  background: transparent;
  border: 1px solid var(--hairline-subtle);
  border-radius: var(--radius-pill);
  padding: 0 12px;
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.12em;
  color: var(--ink-secondary);
  cursor: pointer;
  white-space: nowrap;
  transition: border-color 150ms var(--ease-instrument), color 150ms var(--ease-instrument);
}

.quest-exit-btn:hover:not(:disabled) {
  color: var(--ink-primary);
  border-color: var(--hairline-strong);
}

.quest-exit-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

/* Section VIII: 9-Node Orbital Progress Indicator */
.orbital-progress {
  padding: 8px 26px 14px;
  border-bottom: 1px solid var(--hairline-subtle);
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
  background: rgba(234, 231, 224, 0.11);
}

.orbital-track-active {
  position: absolute;
  left: 0;
  top: 50%;
  height: 1px;
  transform: translateY(-50%);
  background: linear-gradient(90deg, rgba(229, 185, 138, 0.35), rgba(229, 185, 138, 0.85));
  transition: width var(--motion-progress, 460ms) var(--ease-editorial);
}

.orbital-pulse-orb {
  position: absolute;
  top: 50%;
  left: var(--pulse-from);
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #f6e4c8;
  box-shadow:
    0 0 10px rgba(229, 185, 138, 0.9),
    0 0 20px rgba(229, 185, 138, 0.42);
  transform: translate(-50%, -50%);
  pointer-events: none;
  z-index: 3;
  animation: orbitalPulseTravel var(--motion-progress, 460ms) var(--ease-editorial) forwards;
}

.orbital-nodes {
  position: relative;
  z-index: 2;
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.orbital-node {
  position: relative;
  width: 14px;
  height: 14px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.orbital-node-halo {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  border: 1px solid transparent;
  transition: border-color var(--motion-progress, 460ms) var(--ease-editorial),
    box-shadow var(--motion-progress, 460ms) var(--ease-editorial),
    transform var(--motion-progress, 460ms) var(--ease-editorial);
}

.orbital-node-core {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: rgba(234, 231, 224, 0.22);
  transition: background-color var(--motion-progress, 460ms) var(--ease-editorial),
    box-shadow var(--motion-progress, 460ms) var(--ease-editorial),
    transform var(--motion-progress, 460ms) var(--ease-editorial);
}

.orbital-node.completed .orbital-node-core {
  background: var(--ink-accent);
  box-shadow: 0 0 6px rgba(229, 185, 138, 0.45);
}

.orbital-node.current .orbital-node-halo {
  border-color: rgba(229, 185, 138, 0.65);
  box-shadow: 0 0 10px rgba(229, 185, 138, 0.32);
}

.orbital-node.current .orbital-node-core {
  background: #f5e6cf;
  transform: scale(1.22);
  box-shadow: 0 0 8px rgba(229, 185, 138, 0.8);
}

.validation-banner {
  padding: 10px 26px;
  background: rgba(223, 138, 88, 0.14);
  border-bottom: 1px solid rgba(223, 138, 88, 0.36);
  font-family: var(--font-body);
  font-size: 12px;
  color: #f4c6a8;
}

/* Single Question Body & Reveal Choreography (Section V) */
.quest-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  touch-action: pan-y;
  padding: 26px 28px 22px;
  display: flex;
  flex-direction: column;
  transition: opacity 200ms var(--ease-editorial);
}

.quest-body-exit {
  opacity: 0;
  pointer-events: none;
}

.q-meta {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.16em;
  color: var(--ink-accent);
  margin-bottom: 9px;
}

.q-sep {
  color: var(--ink-muted);
}

.q-title-en {
  color: var(--ink-secondary);
}

.q-title-zh {
  font-family: var(--font-body);
  font-size: 21px;
  font-weight: 400;
  letter-spacing: 0.04em;
  line-height: 1.42;
  color: var(--ink-primary);
  margin-bottom: 10px;
}

.q-prompt {
  white-space: pre-line;
  font-family: var(--font-body);
  font-size: 14px;
  line-height: 1.78;
  color: var(--ink-secondary);
  margin-bottom: 22px;
}

/* Stagger opacity so each line stays in its reading position. */
.q-reveal-meta {
  animation: qContentReveal 240ms var(--ease-editorial) 0ms both;
}

.q-reveal-title {
  animation: qContentReveal var(--motion-question-enter, 350ms) var(--ease-editorial) 50ms both;
}

.q-reveal-desc {
  animation: qContentReveal var(--motion-desc-enter, 450ms) var(--ease-editorial) 120ms both;
}

.q-reveal-option {
  animation: qContentReveal 320ms var(--ease-editorial)
    calc(180ms + var(--opt-index, 0) * var(--motion-option-stagger, 80ms)) both;
}

.options-list {
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.options-list.compact {
  gap: 7px;
}

.option-card {
  position: relative;
  overflow: hidden;
  width: 100%;
  min-height: 48px;
  display: flex;
  align-items: flex-start;
  gap: 14px;
  padding: 13px 16px;
  text-align: left;
  background: rgba(234, 231, 224, 0.022);
  border: 1px solid var(--hairline-subtle);
  border-radius: var(--radius-sm);
  cursor: pointer;
  transition:
    background-color var(--motion-selection, 340ms) var(--ease-editorial),
    border-color var(--motion-selection, 340ms) var(--ease-editorial),
    box-shadow var(--motion-selection, 340ms) var(--ease-editorial),
    opacity var(--motion-selection, 340ms) var(--ease-editorial);
}

.options-list.compact .option-card {
  min-height: 44px;
  padding: 10px 14px;
}

.option-card:hover:not(:disabled) {
  background: rgba(234, 231, 224, 0.055);
  border-color: var(--hairline-strong);
}

.option-card:focus-visible {
  outline: 1px solid var(--ink-accent);
  outline-offset: 2px;
}

.option-card:disabled {
  cursor: default;
}

.option-card.dimmed {
  opacity: 0.72;
}

.option-card.dimmed:hover:not(:disabled) {
  opacity: 0.94;
}

.option-card.selected {
  background: rgba(229, 185, 138, 0.095);
  border-color: rgba(229, 185, 138, 0.68);
  box-shadow:
    inset 0 0 0 1px rgba(229, 185, 138, 0.14),
    0 0 22px rgba(229, 185, 138, 0.08);
  opacity: 1;
}

/* Soft radial light ripple on click (zero white flash) */
.opt-radial-wave {
  position: absolute;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(229, 185, 138, 0.34) 0%, rgba(229, 185, 138, 0) 70%);
  transform: translate(-50%, -50%) scale(0.6);
  pointer-events: none;
  animation: optRadialWave var(--motion-selection, 340ms) var(--ease-editorial) forwards;
}

/* Circular Reticle (Non-Color Confirmation State) */
.opt-reticle {
  position: relative;
  width: 22px;
  height: 22px;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--hairline);
  border-radius: 50%;
  color: var(--ink-secondary);
  margin-top: 1px;
  transition:
    background-color var(--motion-selection, 340ms) var(--ease-editorial),
    border-color var(--motion-selection, 340ms) var(--ease-editorial),
    color var(--motion-selection, 340ms) var(--ease-editorial);
}

.opt-reticle-ring {
  position: absolute;
  inset: -4px;
  border-radius: 50%;
  border: 1px solid transparent;
  transition: border-color var(--motion-selection, 340ms) var(--ease-editorial);
}

.option-card.selected .opt-reticle {
  background: var(--ink-accent);
  border-color: var(--ink-accent);
  color: #06070a;
}

.option-card.selected .opt-reticle-ring {
  border-color: rgba(229, 185, 138, 0.42);
}

.opt-letter {
  font-family: var(--font-mono);
  font-size: 10px;
  line-height: 1;
}

.opt-check-svg {
  width: 12px;
  height: 12px;
}

.opt-text {
  flex: 1;
  font-family: var(--font-body);
  font-size: 13.5px;
  line-height: 1.62;
  color: var(--ink-primary);
}

.opt-selected-tag.tag-hidden {
  visibility: hidden;
}

.opt-selected-tag {
  min-width: 12ch;
  text-align: center;
  flex-shrink: 0;
  align-self: center;
  font-family: var(--font-mono);
  font-size: 8.5px;
  letter-spacing: 0.14em;
  color: var(--ink-accent);
  padding: 2px 6px;
  border: 1px solid rgba(229, 185, 138, 0.36);
  border-radius: 2px;
}

/* Footer with Explicit Confirmation Control */
.quest-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 26px;
  border-top: 1px solid var(--hairline-subtle);
  background: rgba(6, 7, 10, 0.52);
}

.quest-note {
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.14em;
  color: var(--ink-muted);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.nav-btn {
  min-height: 36px;
  padding: 0 15px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  background: transparent;
  border: 1px solid var(--hairline);
  border-radius: var(--radius-pill);
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.13em;
  color: var(--ink-secondary);
  cursor: pointer;
  white-space: nowrap;
  transition:
    background-color 180ms var(--ease-editorial),
    border-color 180ms var(--ease-editorial),
    color 180ms var(--ease-editorial),
    opacity 220ms var(--ease-editorial);
}

.nav-btn:hover:not(:disabled) {
  color: var(--ink-primary);
  border-color: var(--hairline-strong);
  background: var(--surface-hover);
}

.nav-btn:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}

.confirm-btn {
  opacity: 0.35;
}

.confirm-btn.ready {
  opacity: 1;
  color: #06070a;
  background: var(--ink-accent);
  border-color: var(--ink-accent);
  font-weight: 500;
  box-shadow: 0 0 18px rgba(229, 185, 138, 0.22);
}

.confirm-btn.ready:hover:not(:disabled) {
  background: #f0ca9e;
  border-color: #f0ca9e;
  color: #06070a;
}

.confirm-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: currentColor;
  opacity: 0.72;
}

@keyframes qContentReveal {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

@keyframes optRadialWave {
  0% {
    opacity: 0.9;
    transform: translate(-50%, -50%) scale(0.8);
  }
  100% {
    opacity: 0;
    transform: translate(-50%, -50%) scale(15);
  }
}

@keyframes orbitalPulseTravel {
  0% {
    left: var(--pulse-from);
    opacity: 0.4;
  }
  25% {
    opacity: 1;
  }
  85% {
    opacity: 0.95;
  }
  100% {
    left: var(--pulse-to);
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .q-reveal-meta,
  .q-reveal-title,
  .q-reveal-desc,
  .q-reveal-option,
  .opt-radial-wave,
  .orbital-pulse-orb {
    animation: none !important;
    transform: none !important;
  }

  .quest-body {
    transition: none !important;
  }
}

@media (max-width: 720px) {
  .quest-overlay {
    padding: max(10px, env(safe-area-inset-top)) 10px max(10px, env(safe-area-inset-bottom));
  }

  .quest-shell {
    max-height: 100%;
  }

  .quest-top {
    padding: 14px 16px 10px;
  }

  .quest-wordmark {
    font-size: 11px;
    letter-spacing: 0.18em;
  }

  .orbital-progress {
    padding: 6px 16px 12px;
  }

  .quest-body {
    padding: 18px 16px 16px;
  }

  .q-title-zh {
    font-size: 18px;
  }

  .q-prompt {
    font-size: 13px;
    margin-bottom: 16px;
  }

  .option-card {
    min-height: 48px;
    padding: 12px 13px;
    gap: 11px;
  }

  .opt-text {
    font-size: 13px;
  }

  .opt-selected-tag {
    display: none;
  }

  .quest-footer {
    padding: 12px 14px;
    gap: 8px;
  }

  .quest-note {
    display: none;
  }

  .nav-btn {
    min-height: 44px;
    min-width: 0;
    white-space: normal;
    padding: 0 13px;
    font-size: 9px;
  }
}
@media (max-width: 600px) and (orientation: portrait) {
  .quest-shell:not(.candidate-panel) {
    height: 100%;
  }
}
</style>
