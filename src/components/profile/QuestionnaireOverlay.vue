<script setup lang="ts">
import {
  computed,
  watch,
  nextTick,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
} from 'vue'
import {
  QUESTION_BANK_V4,
  type AtlasOptionId,
  type AtlasQuestionId,
} from '../../data/questionnaire/questionBankV4'
import {
  freshSession,
  loadSession,
  saveSession,
  type AtlasSession,
} from '../../engines/atlas/session'
import {
  JOURNEY_COPY,
  calculationStage,
  observationProgress,
} from '../../data/productJourneyCopy'
import type { Answers } from '../../engines/atlas/gravityEngine'
import {
  DEFAULT_MOTION_CONFIG,
  detectReducedMotion,
  getTestMotionCssVars,
} from '../../engine/motion/motionConfig'
import {
  createQuestionnaireState,
  selectOptionInState,
  confirmCurrentQuestion,
  commitScheduledAdvance,
  stepPreviousQuestion,
} from '../../engines/atlas/questionnairePresentation'
import { emitCosmicSculptStream } from '../../engine/rendering/pixiCosmicLayer'

const SCULPT_TINTS = ['#9CB6D4', '#D6AAB8', '#DFC496', '#B2A6CE', '#8BB2C4', '#E6C7BA', '#DCB3B6']
const HESITATION_STORAGE_KEY = 'pg_hesitation_art_v1'

type QuestionId = AtlasQuestionId
type QuestionnaireOptionId = AtlasOptionId
const emit = defineEmits<{
  (e: 'cancel'): void
  (e: 'portrait', answers: Answers): void
}>()

const hoveredOptionId = ref<QuestionnaireOptionId | null>(null)
let questionEnteredAt = typeof performance !== 'undefined' ? performance.now() : 0
let hoverSwitches = 0
let lastChosenPos = { x: 480, y: 420 }

function onOptionHover(id: QuestionnaireOptionId | null): void {
  if (id && hoveredOptionId.value && hoveredOptionId.value !== id) {
    hoverSwitches++
  }
  hoveredOptionId.value = id
}

function recordHesitationBrushstroke(qid: QuestionId, dwellMs: number, switches: number): void {
  if (typeof window === 'undefined') return
  try {
    const raw = window.localStorage.getItem(HESITATION_STORAGE_KEY)
    const map = raw ? (JSON.parse(raw) as Record<string, { dwellMs: number; switches: number }>) : {}
    map[qid] = { dwellMs: Math.round(dwellMs), switches }
    window.localStorage.setItem(HESITATION_STORAGE_KEY, JSON.stringify(map))
  } catch {
    // Ignore storage restriction
  }
}
const bank = QUESTION_BANK_V4
const QUESTION_ORDER = bank.questions.map((q) => q.questionId)
const questionMap = Object.fromEntries(
  bank.questions.map((q) => [
    q.questionId,
    {
      ...q,
      id: q.questionId,
      prompt: q.scenario,
      options: q.options.map((o) => ({ id: o.optionId, text: o.optionText })),
    },
  ]),
) as Record<
  AtlasQuestionId,
  {
    id: AtlasQuestionId
    title: string
    prompt: string
    category: string
    options: { id: AtlasOptionId; text: string }[]
  }
>
const categoryLabels: Record<string, string> = {
  desire: '渴望与吸引',
  sensitivity: '情绪触动',
  protection: '保护方式',
  action: '现实与未来',
}
const session = ref<AtlasSession>(loadSession())
const state = reactive(createQuestionnaireState(session.value))
const savedLocally = ref(true)
function getQuestionIndex(id: AtlasQuestionId) {
  return QUESTION_ORDER.indexOf(id)
}
let discarded = false
const exitDialog = ref<HTMLDialogElement | null>(null)
const idleHintVisible = ref(false)
let idleTimer: number | undefined
function saveProgress() {
  if (discarded) return
  session.value.answers = { ...state.answersById }
  session.value.current = getQuestionIndex(state.currentQuestionId)
  session.value.completed = state.submitted
  session.value.confirmedQuestionIds = QUESTION_ORDER.filter(
    (id) => state.confirmedIds[id],
  )
  savedLocally.value = saveSession(session.value)
}
function checkpoint() {
  saveProgress()
}
function returnToRecord() {
  if (!state.isLocked && !state.submitted && !exitDialog.value?.open)
    exitDialog.value?.showModal()
}
function continueObservation() {
  exitDialog.value?.close()
  document.getElementById('btn-exit-questionnaire')?.focus()
}
function leaveObservation() {
  if (state.isLocked || state.submitted) return
  discarded = true
  saveSession(freshSession())
  exitDialog.value?.close()
  emit('cancel')
}
function completedAnswers(s: AtlasSession): Answers | null {
  return bank.questions.every((q) => s.answers[q.questionId])
    ? (s.answers as Answers)
    : null
}
const reducedMotion = ref(detectReducedMotion())

const bodyScrollRef = ref<HTMLElement | null>(null)
const fxCanvasRef = ref<HTMLCanvasElement | null>(null)
const synthesisCanvasRef = ref<HTMLCanvasElement | null>(null)

const isExiting = ref(false)
const revealSeed = ref(0)
const pulseWaveOptionId = ref<QuestionnaireOptionId | null>(null)
const pulseWaveOrigin = ref<{ x: number; y: number }>({ x: 26, y: 24 })

const orbitalPulse = ref<{
  active: boolean
  fromIdx: number
  toIdx: number
  key: number
}>({
  active: false,
  fromIdx: 0,
  toIdx: 0,
  key: 0,
})

const synthesisActive = ref(false)
const synthesisProgress = ref(0)
const synthesisSequenceProgress = computed(() => observationProgress('synthesis', synthesisProgress.value, DEFAULT_MOTION_CONFIG.synthesisDuration, DEFAULT_MOTION_CONFIG.revealDuration * 1000))
const synthesisCopy = computed(() => calculationStage(synthesisSequenceProgress.value))
watch(
  [
    () => state.currentQuestionId,
    () => state.answersById[state.currentQuestionId],
  ],
  () => {
    clearTimeout(idleTimer)
    idleHintVisible.value = false
    if (!state.answersById[state.currentQuestionId])
      idleTimer = window.setTimeout(() => {
        idleHintVisible.value = true
      }, JOURNEY_COPY.quiz.idleAfterMs)
  },
  { immediate: true },
)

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
const selectedOptionId = computed(
  () => state.answersById[state.currentQuestionId] ?? null,
)
const isLastQuestion = computed(() => currentIdx.value === totalQuestions - 1)
const answeredCount = computed(
  () => QUESTION_ORDER.filter((qid) => Boolean(state.confirmedIds[qid])).length,
)

const motionCssVars = computed(() =>
  getTestMotionCssVars(DEFAULT_MOTION_CONFIG, reducedMotion.value),
)

const orbitalProgressTrackStyle = computed(() => {
  const pct =
    totalQuestions > 1 ? (currentIdx.value / (totalQuestions - 1)) * 100 : 0
  return { width: `${pct}%` }
})

const orbitalPulseStyle = computed(() => {
  const fromPct =
    totalQuestions > 1
      ? (orbitalPulse.value.fromIdx / (totalQuestions - 1)) * 100
      : 0
  const toPct =
    totalQuestions > 1
      ? (orbitalPulse.value.toIdx / (totalQuestions - 1)) * 100
      : 0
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
  if (
    canvas.width !== Math.floor(w * dpr) ||
    canvas.height !== Math.floor(h * dpr)
  ) {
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

function chooseOption(
  optionId: QuestionnaireOptionId,
  event?: MouseEvent,
): void {
  const qid: QuestionId = state.currentQuestionId
  const outcome = selectOptionInState(state, qid, optionId)
  if (!outcome.accepted) return
  // Selection state is saved through the current Atlas session.
  saveProgress()

  const btn = event?.currentTarget as HTMLElement | null
  if (btn) {
    const rect = btn.getBoundingClientRect()
    const reticle = btn.querySelector('.opt-reticle') as HTMLElement | null
    const rRect = reticle?.getBoundingClientRect()
    const rx = rRect ? rRect.left + rRect.width * 0.5 : rect.left + 20
    const ry = rRect
      ? rRect.top + rRect.height * 0.5
      : rect.top + rect.height * 0.5

    pulseWaveOrigin.value = {
      x:
        event && event.clientX > 0 ? event.clientX - rect.left : rx - rect.left,
      y: event && event.clientY > 0 ? event.clientY - rect.top : ry - rect.top,
    }
    lastChosenPos = { x: rx, y: ry }
    const tint = SCULPT_TINTS[currentIdx.value % SCULPT_TINTS.length]!
    emitCosmicSculptStream(rx, ry, tint, 20)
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
  const answers = completedAnswers(session.value)
  if (answers) emit('portrait', answers)
}

function showCompletion(): void {
  synthesisActive.value = false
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
      if (
        canvas.width !== Math.floor(w * dpr) ||
        canvas.height !== Math.floor(h * dpr)
      ) {
        canvas.width = Math.floor(w * dpr)
        canvas.height = Math.floor(h * dpr)
      }
      const ctx = canvas.getContext('2d')
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        ctx.clearRect(0, 0, w, h)
        const cx = w * 0.5
        const cy = h * 0.46
        const maxR = Math.min(w, h) * 0.36
        const ease = 1 - Math.pow(1 - p, 3)

        ctx.save()
        ctx.globalCompositeOperation = 'screen'

        // 1. Soft atmospheric watercolor nebula bloom
        const bloomR = maxR * (0.48 + 0.34 * ease)
        const nebulaGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, bloomR)
        nebulaGrad.addColorStop(0, `rgba(229, 206, 160, ${(0.18 * ease).toFixed(3)})`)
        nebulaGrad.addColorStop(0.35, `rgba(226, 179, 188, ${(0.12 * (0.3 + 0.7 * ease)).toFixed(3)})`)
        nebulaGrad.addColorStop(0.7, `rgba(146, 179, 221, ${(0.07 * (1 - p * 0.3)).toFixed(3)})`)
        nebulaGrad.addColorStop(1, 'rgba(0, 0, 0, 0)')
        ctx.fillStyle = nebulaGrad
        ctx.beginPath()
        ctx.arc(cx, cy, bloomR, 0, Math.PI * 2)
        ctx.fill()

        // 2. 210 organic golden-angle stardust motes condensing softly toward the core
        const motePalette = [
          '243, 237, 226', // pearl
          '229, 206, 160', // champagne gold
          '226, 179, 188', // dusty rose
          '172, 166, 220', // lavender mist
        ]
        const moteCount = 210
        for (let i = 0; i < moteCount; i++) {
          const seedA = i * 2.399963
          const radialSeed = 0.22 + ((i * 73) % 100) / 115
          const driftAng = seedA + ease * (0.42 + (i % 5) * 0.08)
          const r = maxR * radialSeed * (1 - ease * 0.68)
          const sx = cx + Math.cos(driftAng) * r
          const sy = cy + Math.sin(driftAng) * r * 0.86

          const tailAng = driftAng - 0.16 * (1 - ease * 0.4)
          const tailR = r * 1.07
          const tx = cx + Math.cos(tailAng) * tailR
          const ty = cy + Math.sin(tailAng) * tailR * 0.86

          const rgb = motePalette[i % motePalette.length]!
          const alpha = (0.12 + 0.44 * Math.sin(p * Math.PI * 0.92)) * (0.45 + (i % 4) * 0.16)

          ctx.strokeStyle = `rgba(${rgb}, ${(alpha * 0.52).toFixed(3)})`
          ctx.lineWidth = i % 7 === 0 ? 1.2 : 0.75
          ctx.beginPath()
          ctx.moveTo(tx, ty)
          ctx.lineTo(sx, sy)
          ctx.stroke()

          ctx.fillStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`
          ctx.beginPath()
          ctx.arc(sx, sy, i % 9 === 0 ? 1.7 : 0.95, 0, Math.PI * 2)
          ctx.fill()
        }

        // 3. Whisper-thin astrometric hairline arcs (no turbine spokes)
        const arcFade = Math.sin(p * Math.PI) * 0.22
        if (arcFade > 0.01) {
          ;[0.34, 0.58].forEach((mul, idx) => {
            const r = maxR * mul * (1.06 - 0.14 * ease)
            const startAng = -Math.PI * 0.4 + ease * (idx === 0 ? 0.9 : -0.65)
            ctx.beginPath()
            ctx.arc(cx, cy, r, startAng, startAng + Math.PI * (idx === 0 ? 1.15 : 0.85))
            ctx.strokeStyle = `rgba(229, 206, 160, ${(arcFade * (idx === 0 ? 1 : 0.65)).toFixed(3)})`
            ctx.lineWidth = 0.75
            ctx.stroke()
          })
        }

        // 4. Luminous Star-Seed Core + Delicate 4-Point Glint
        const coreR = 14 + ease * 42
        const coreGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreR)
        coreGrad.addColorStop(0, `rgba(255, 250, 240, ${(0.55 + 0.42 * ease).toFixed(3)})`)
        coreGrad.addColorStop(0.22, `rgba(229, 206, 160, ${(0.34 * ease).toFixed(3)})`)
        coreGrad.addColorStop(0.55, `rgba(226, 179, 188, ${(0.14 * ease).toFixed(3)})`)
        coreGrad.addColorStop(1, 'rgba(0, 0, 0, 0)')
        ctx.fillStyle = coreGrad
        ctx.beginPath()
        ctx.arc(cx, cy, coreR, 0, Math.PI * 2)
        ctx.fill()

        const glintLen = 14 + ease * 36
        const glintAlpha = 0.25 + 0.55 * ease
        const gH = ctx.createLinearGradient(cx - glintLen, cy, cx + glintLen, cy)
        gH.addColorStop(0, 'rgba(243, 237, 226, 0)')
        gH.addColorStop(0.5, `rgba(243, 237, 226, ${glintAlpha.toFixed(3)})`)
        gH.addColorStop(1, 'rgba(243, 237, 226, 0)')
        ctx.strokeStyle = gH
        ctx.lineWidth = 1.0
        ctx.beginPath()
        ctx.moveTo(cx - glintLen, cy)
        ctx.lineTo(cx + glintLen, cy)
        ctx.stroke()

        const gV = ctx.createLinearGradient(cx, cy - glintLen, cx, cy + glintLen)
        gV.addColorStop(0, 'rgba(243, 237, 226, 0)')
        gV.addColorStop(0.5, `rgba(243, 237, 226, ${glintAlpha.toFixed(3)})`)
        gV.addColorStop(1, 'rgba(243, 237, 226, 0)')
        ctx.strokeStyle = gV
        ctx.beginPath()
        ctx.moveTo(cx, cy - glintLen)
        ctx.lineTo(cx, cy + glintLen)
        ctx.stroke()

        ctx.restore()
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
  hoveredOptionId.value = null
  questionEnteredAt = typeof performance !== 'undefined' ? performance.now() : 0
  hoverSwitches = 0
  revealSeed.value += 1
  saveProgress()
}

function confirmSelection(event?: MouseEvent): void {
  if (event && event.detail > 1) return
  const fromId = state.currentQuestionId
  const fromIdx = currentIdx.value
  const optionId = selectedOptionId.value
  if (!optionId || state.isLocked || state.submitted) return
  const outcome = confirmCurrentQuestion(state, fromId)
  if (!outcome.accepted) {
    if (outcome.reason === 'missing_answers') {
      session.value.current = currentIdx.value
      saveProgress()
      resetQuestionScroll()
      revealSeed.value += 1
    }
    return
  }

  const dwellMs = Math.max(0, (typeof performance !== 'undefined' ? performance.now() : 0) - questionEnteredAt)
  recordHesitationBrushstroke(fromId, dwellMs, hoverSwitches)
  const sculptTint = SCULPT_TINTS[fromIdx % SCULPT_TINTS.length]!
  const particleCount = dwellMs > 8000 ? 44 : 28
  emitCosmicSculptStream(lastChosenPos.x, lastChosenPos.y, sculptTint, particleCount)

  // Confirmation is tracked once per question by the presentation state.
  if (outcome.action === 'synthesize') {
    session.value.completed = true
    saveProgress()
    startFinalSignalSynthesis()
    return
  }

  // Current position is committed after the exit animation.
  saveProgress()
  triggerOrbitalPulse(fromIdx, fromIdx + 1)

  isExiting.value = !reducedMotion.value
  const exitMs = reducedMotion.value
    ? 150
    : Math.round(DEFAULT_MOTION_CONFIG.transitionDuration * 0.48)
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
  if (stepPreviousQuestion(state)) {
    session.value.current = currentIdx.value

    saveProgress()
    isExiting.value = false
    triggerOrbitalPulse(fromIdx, fromIdx - 1)
    resetQuestionScroll()
    revealSeed.value += 1
  }
}

function handleKeyDown(event: KeyboardEvent): void {
  if (synthesisActive.value) return
  if (exitDialog.value?.open) {
    if (event.code === 'Escape') {
      event.preventDefault()
      continueObservation()
    }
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
    const currentIndex = options.findIndex(
      (o) => o.id === selectedOptionId.value,
    )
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
  window.addEventListener('keydown', handleKeyDown)
  window.addEventListener('pagehide', checkpoint)
  document.addEventListener('visibilitychange', checkpoint)
})

onBeforeUnmount(() => {
  clearTimeout(idleTimer)
  saveProgress()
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
          {{ synthesisCopy.english }} · {{ Math.round(synthesisSequenceProgress * 100) }}%
        </span>
        <p class="synthesis-title">{{ synthesisCopy.text }}</p>
      </div>
    </div>



    <!-- Main Single-Question Editorial Stage (Frameless, Hairline-Separated) -->
    <div v-else class="quest-editorial-column" :aria-busy="state.isLocked">
      <header class="quest-top">
        <div class="quest-brand">
          <span class="brand-diamond" aria-hidden="true" />
          <span class="quest-wordmark">✦ The Many Within</span>
          <span class="quest-step">
            {{ JOURNEY_COPY.quiz.progressPrefix }} {{ String(currentIdx + 1).padStart(2, '0') }} / {{ String(totalQuestions).padStart(2, '0') }}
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

      <!-- Orbital Progress Hairline -->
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
              'hover-dimmed': Boolean(hoveredOptionId) && hoveredOptionId !== opt.id && !selectedOptionId,
              'gravity-sink': isExiting && selectedOptionId !== opt.id,
            }"
            :style="{ '--opt-index': optIndex }"
            :aria-checked="selectedOptionId === opt.id"
            :disabled="state.isLocked || state.submitted"
            @pointerenter="onOptionHover(opt.id)"
            @pointerleave="onOptionHover(null)"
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


      </div>

      <p v-if="!savedLocally" class="validation-banner" role="alert">浏览器存储不可用。退出前可下载记录。</p>

      <p class="quest-note idle-hint" :class="{ visible: idleHintVisible && !selectedOptionId }" aria-live="polite">{{ idleHintVisible && !selectedOptionId ? JOURNEY_COPY.quiz.idleHint : '\u00a0' }}</p>
      <!-- Fixed Bottom Editorial Confirmation Bar -->
      <footer class="quest-footer">
        <button
          id="btn-q-prev"
          type="button"
          class="ed-link-action prev-btn"
          :disabled="currentIdx === 0 || state.isLocked || state.submitted"
          @click="goPrev"
        >
          {{ JOURNEY_COPY.quiz.previous }}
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
    <dialog ref="exitDialog" class="observation-exit" aria-labelledby="exit-observation-title" aria-describedby="exit-observation-body" @cancel.prevent="continueObservation">
      <h2 id="exit-observation-title">{{ JOURNEY_COPY.quiz.exit.title }}</h2>
      <p id="exit-observation-body">{{ JOURNEY_COPY.quiz.exit.body }}</p>
      <div class="exit-actions">
        <button autofocus type="button" class="ed-btn-primary" @click="continueObservation">{{ JOURNEY_COPY.quiz.exit.continue }}</button>
        <button type="button" class="ed-btn-ghost" @click="leaveObservation">{{ JOURNEY_COPY.quiz.exit.leave }}</button>
      </div>
    </dialog>
  </section>
</template>

<style scoped>
.idle-hint {min-height:1.8em;margin:0 0 8px;opacity:0;transition:opacity 450ms ease;line-height:1.8;white-space:normal;}
.idle-hint.visible {opacity:1;}
.observation-exit {max-width:440px;width:calc(100vw - 40px);box-sizing:border-box;padding:28px;background:var(--bg-secondary);color:var(--ink-primary);border:1px solid var(--hairline-strong);border-radius:var(--radius-xs);}
.observation-exit::backdrop {background:rgba(0,0,0,.72);}
.observation-exit h2 {font-size:22px;font-weight:500;margin:0 0 20px;}
.observation-exit p {color:var(--ink-secondary);line-height:1.8;margin:0 0 24px;}
.exit-actions {display:flex;gap:12px;flex-wrap:wrap;}
@media(prefers-reduced-motion:reduce){.idle-hint{transition:none;}}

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

/* Orbital Progress Hairline */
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

.option-row.hover-dimmed {
  opacity: 0.42;
}

.option-row.gravity-sink {
  opacity: 0;
  transform: translateY(8px);
  filter: blur(2px);
  transition: opacity 0.42s cubic-bezier(0.22, 1, 0.36, 1), transform 0.42s cubic-bezier(0.22, 1, 0.36, 1), filter 0.42s ease;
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
@media (max-width: 767px) {
  .quest-top {align-items:flex-start;}
  .quest-brand {flex-wrap:wrap;row-gap:8px;}
  .quest-step {flex-basis:100%;margin-left:0;padding-left:0;border-left:0;}
}
</style>
