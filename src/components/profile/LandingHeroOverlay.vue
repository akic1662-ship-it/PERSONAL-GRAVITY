<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import {
  DEFAULT_MOTION_CONFIG,
  detectReducedMotion,
  getTestMotionCssVars,
} from '../../engine/motion/motionConfig'
import { CELESTIAL_BODY_MAP } from '../../data/celestialBodies'
import {
  GRAVITIES as fundamentalPulls,
  PULLS as GRAVITY_ORDER,
} from '../../data/psychology/model'
import { JOURNEY_COPY } from '../../data/productJourneyCopy'
import { setCursorHoldProgress, setCursorMorphOverride } from '../../engine/interaction/cursorState'
import { emitCosmicSculptStream } from '../../engine/rendering/pixiCosmicLayer'

import { BODY_FOR_PULL as BODY_FOR_PULL } from '../../data/assetSlots'
type LocalPersonalArchive = {
  cosmicId: string
  signatureName: string
  signatureSubtitle: string
}

const INTRO_SEEN_KEY = 'pg_intro_seen_v1'
const HOLD_ANCHOR_MS = 1450

const props = defineProps<{
  startWithBriefing?: boolean
  savedArchive: LocalPersonalArchive | null
  inviterNickname?: string
  inviteClosed?: boolean
  shareNotice: {
    kind: 'loading' | 'revoked' | 'not_found' | 'error'
    message: string
  } | null
}>()

const emit = defineEmits<{
  (e: 'start'): void
  (e: 'briefing'): void
  (e: 'resume-archive'): void
  (e: 'clear-archive'): void
  (e: 'open-lab'): void
}>()

const briefingOpen = ref(props.startWithBriefing ?? false)
const reducedMotion = ref(detectReducedMotion())
const introPlaying = ref(false)
const introSettled = ref(true)
const howItWorksOpen = ref(false)
const isLaunching = ref(false)
const reticleOffset = ref<{ x: number; y: number }>({ x: 0, y: 0 })
const foilPos = ref<{ x: number; y: number }>({ x: 50, y: 50 })
const holdProgress = ref(0)
const isHoldingAnchor = ref(false)

let introTimer: number | null = null
let introRaf: number | null = null
let launchTimer: number | null = null
let holdRaf: number | null = null
let holdStartAt = 0
let holdCompleted = false
let holdPointerDownAt = 0
let howTriggerEl: HTMLElement | null = null

const reticleTransformStyle = computed(() =>
  reducedMotion.value
    ? undefined
    : {
        transform: `translate3d(calc(-50% + ${reticleOffset.value.x.toFixed(1)}px), calc(-50% + ${reticleOffset.value.y.toFixed(1)}px), 0)`,
      },
)

const foilStyle = computed(() =>
  reducedMotion.value
    ? undefined
    : {
        '--foil-x': `${foilPos.value.x.toFixed(1)}%`,
        '--foil-y': `${foilPos.value.y.toFixed(1)}%`,
      },
)

function cancelHoldAnchor(): void {
  if (holdRaf !== null) {
    window.cancelAnimationFrame(holdRaf)
    holdRaf = null
  }
  isHoldingAnchor.value = false
  holdProgress.value = 0
  setCursorHoldProgress(0)
  setCursorMorphOverride(null)
}

function beginHoldAnchor(e: PointerEvent): void {
  if (props.shareNotice?.kind === 'loading' || isLaunching.value) return
  if (e.pointerType === 'mouse' && e.button !== 0) return
  holdCompleted = false
  holdPointerDownAt = performance.now()
  if (reducedMotion.value) return

  isHoldingAnchor.value = true
  holdStartAt = performance.now()
  setCursorMorphOverride('hold')
  const cx = e.clientX
  const cy = e.clientY

  const stepHold = (now: number) => {
    const p = Math.min(1, (now - holdStartAt) / HOLD_ANCHOR_MS)
    holdProgress.value = p
    setCursorHoldProgress(p)
    if (p >= 1) {
      holdCompleted = true
      cancelHoldAnchor()
      emitCosmicSculptStream(cx, cy, '#DFC496', 44)
      handleStart()
      return
    }
    holdRaf = window.requestAnimationFrame(stepHold)
  }
  holdRaf = window.requestAnimationFrame(stepHold)
}

function endHoldAnchor(): void {
  const heldMs = performance.now() - holdPointerDownAt
  const wasHolding = isHoldingAnchor.value
  cancelHoldAnchor()
  // Quick tap (< 240ms) or reduced motion still enters smoothly without frustrating users
  if (!holdCompleted && wasHolding && heldMs < 240) {
    handleStart()
  }
}

function openHowItWorks(e: MouseEvent): void {
  howTriggerEl = e.currentTarget as HTMLElement | null
  howItWorksOpen.value = true
  window.requestAnimationFrame(() => {
    document.getElementById('btn-close-how')?.focus()
  })
}

function closeHowItWorks(): void {
  howItWorksOpen.value = false
  window.requestAnimationFrame(() => {
    howTriggerEl?.focus()
  })
}

function onHeroPointerMove(e: PointerEvent): void {
  if (reducedMotion.value || e.pointerType !== 'mouse') return
  const nx = e.clientX / Math.max(1, window.innerWidth) - 0.5
  const ny = e.clientY / Math.max(1, window.innerHeight) - 0.5
  reticleOffset.value = { x: nx * -16, y: ny * -12 }
  foilPos.value = { x: 50 + nx * 36, y: 50 + ny * 32 }
}

const motionCssVars = computed(() =>
  getTestMotionCssVars(DEFAULT_MOTION_CONFIG, reducedMotion.value),
)

const sevenGravities = computed(() =>
  GRAVITY_ORDER.map((id) => ({
    id,
    nameZh: fundamentalPulls[id].nameZh,
    nameEn: fundamentalPulls[id].nameEn,
    meaning: fundamentalPulls[id].meaning,
    color: CELESTIAL_BODY_MAP[BODY_FOR_PULL[id]].color,
  })),
)

function readIntroSeen(): boolean {
  if (typeof window === 'undefined') return true
  try {
    return window.sessionStorage.getItem(INTRO_SEEN_KEY) === '1'
  } catch {
    return false
  }
}

function markIntroSeen(): void {
  if (typeof window === 'undefined') return
  try {
    window.sessionStorage.setItem(INTRO_SEEN_KEY, '1')
  } catch {
    // Ignore storage restriction
  }
}

function clearTimers(): void {
  if (introRaf !== null) {
    window.cancelAnimationFrame(introRaf)
    introRaf = null
  }
  if (introTimer !== null) {
    window.clearTimeout(introTimer)
    introTimer = null
  }
  if (launchTimer !== null) {
    window.clearTimeout(launchTimer)
    launchTimer = null
  }
}

function skipIntro(): void {
  if (introRaf !== null) {
    window.cancelAnimationFrame(introRaf)
    introRaf = null
  }
  if (introTimer !== null) {
    window.clearTimeout(introTimer)
    introTimer = null
  }
  introPlaying.value = false
  introSettled.value = true
  markIntroSeen()
}

function handleKeyDown(e: KeyboardEvent): void {
  if (howItWorksOpen.value && e.code === 'Escape') {
    closeHowItWorks()
    return
  }
  if (!introPlaying.value) return
  if (e.code === 'Escape' || e.code === 'Space' || e.code === 'Enter') {
    e.preventDefault()
    skipIntro()
  }
}

function handleStart(): void {
  if (isLaunching.value) return
  skipIntro()
  howItWorksOpen.value = false
  if (!briefingOpen.value && props.inviterNickname && props.savedArchive) {
    emit('resume-archive')
    return
  }
  if (!briefingOpen.value) {
    emit('briefing')
    return
  }
  if (reducedMotion.value) {
    emit('start')
    return
  }
  isLaunching.value = true
  launchTimer = window.setTimeout(() => {
    launchTimer = null
    isLaunching.value = false
    emit('start')
  }, 340)
}

onMounted(() => {
  window.addEventListener('keydown', handleKeyDown)
  window.addEventListener('pointermove', onHeroPointerMove, { passive: true })
  const shouldPlayIntro =
    !reducedMotion.value &&
    !briefingOpen.value &&
    !props.savedArchive &&
    !props.shareNotice &&
    !readIntroSeen()

  if (shouldPlayIntro) {
    introPlaying.value = true
    introSettled.value = false
    introRaf = window.requestAnimationFrame(() => {
      introRaf = null
      introTimer = window.setTimeout(() => {
        introTimer = null
        introPlaying.value = false
        introSettled.value = true
        markIntroSeen()
      }, DEFAULT_MOTION_CONFIG.introDuration)
    })
  } else {
    introPlaying.value = false
    introSettled.value = true
  }
})

onBeforeUnmount(() => {
  clearTimers()
  window.removeEventListener('keydown', handleKeyDown)
  window.removeEventListener('pointermove', onHeroPointerMove)
})
</script>

<template>
  <section
    id="landing-overlay"
    class="landing-overlay"
    :class="{
      'intro-active': introPlaying,
      'intro-settled': introSettled,
      'is-launching': isLaunching,
      'reduced-motion': reducedMotion,
    }"
    :style="motionCssVars"
    aria-label="Personal Gravity cosmic editorial entrance"
  >
    <!-- Asymmetric directional scrim: keeps center/right cosmos vivid while anchoring left editorial typography -->
    <div class="landing-scrim" aria-hidden="true" />
    <div v-if="introPlaying" class="intro-veil" aria-hidden="true" />

    <!-- Skip Intro control during first-visit ceremony -->
    <button
      v-if="introPlaying"
      id="btn-skip-intro"
      type="button"
      class="skip-intro-btn"
      @click="skipIntro"
    >
      SKIP INTRO · 跳过
    </button>

    <!-- Delicate Astrometric Orbital Arcs (Pointer-Responsive Spatial Parallax) -->
    <div class="observatory-reticle" :style="reticleTransformStyle" aria-hidden="true">
      <svg class="reticle-svg" viewBox="0 0 640 640" fill="none">
        <circle class="reticle-ring ring-outer" cx="320" cy="320" r="304" />
        <circle class="reticle-ring ring-mid" cx="320" cy="320" r="222" />
        <circle class="reticle-ring ring-inner" cx="320" cy="320" r="142" />
        <path class="reticle-arc" d="M 320 16 A 304 304 0 0 1 624 320" />
        <path class="reticle-arc" d="M 320 624 A 304 304 0 0 1 16 320" />
        <rect class="reticle-diamond" x="316" y="12" width="8" height="8" transform="rotate(45 320 16)" />
        <rect class="reticle-diamond" x="620" y="316" width="8" height="8" transform="rotate(45 624 320)" />
      </svg>
    </div>

    <!-- Asymmetric Editorial Canvas Grid -->
    <div class="editorial-frame">
      <!-- Left Column: Monumental Typographic Statement + Actions -->
      <div class="hero-editorial">
        <div class="hero-kicker-row">
          <span class="kicker-index">00</span>
          <span class="kicker-rule" aria-hidden="true" />
          <span class="kicker-label">GENERATIVE CELESTIAL STUDY · V4.0</span>
        </div>

        <template v-if="briefingOpen">
          <h1 class="briefing-title">{{ JOURNEY_COPY.briefing.title }}</h1>
          <p v-for="line in JOURNEY_COPY.briefing.paragraphs" :key="line" class="hero-copy">{{ line }}</p>
        </template>
        <template v-else-if="inviterNickname">
          <p class="hero-manifesto">{{ JOURNEY_COPY.invitation.receiverEyebrow }}</p>
          <h1 class="briefing-title">{{ JOURNEY_COPY.invitation.receiverTitle }}</h1>
        </template>
        <template v-else>
          <h1 class="hero-title" :style="foilStyle">PERSONAL<br />GRAVITY</h1>
          <p class="hero-manifesto">{{ JOURNEY_COPY.splash.subtitle }}</p>
        </template>

        <!-- Shared Link / Invitation Status Notice -->
        <div
          v-if="shareNotice"
          id="share-status-notice"
          class="editorial-notice"
          :class="shareNotice.kind"
          role="status"
        >
          {{ shareNotice.message }}
        </div>

        <div v-if="inviterNickname && !briefingOpen" id="invitation-intro" class="invite-dispatch">

          <p class="dispatch-copy">
            <strong>{{ inviterNickname }}</strong> {{ JOURNEY_COPY.invitation.receiverFirstLine }}<br />
            <template v-for="line in JOURNEY_COPY.invitation.receiverLines" :key="line">{{ line }}<br /></template>
            <span v-if="inviteClosed" class="dispatch-closed">（该邀请已停止接受新参与者，你仍可完成个人探索。）</span>
          </p>
        </div>

        <p v-if="!briefingOpen && !inviterNickname" class="hero-copy splash-introduction">
          <template v-for="line in JOURNEY_COPY.splash.introduction" :key="line">{{ line }}<br /></template>
        </p>

        <!-- Saved Local Archive Recovery Strip (M6-06) -->
        <div v-if="savedArchive && !inviterNickname && !briefingOpen" id="local-archive-card" class="archive-strip">
          <div class="archive-meta">
            <span class="archive-kicker">SAVED ARCHIVE · {{ savedArchive.cosmicId }}</span>
            <button
              id="btn-clear-archive"
              type="button"
              class="archive-clear"
              @click="emit('clear-archive')"
            >
              CLEAR
            </button>
          </div>
          <p class="archive-sig">
            {{ savedArchive.signatureName }} · {{ savedArchive.signatureSubtitle }}
          </p>
          <button
            id="btn-resume-archive"
            type="button"
            class="ed-link-action archive-resume"
            @click="emit('resume-archive')"
          >
            RESUME SAVED UNIVERSE · 恢复档案 →
          </button>
        </div>

        <div class="hero-actions">
          <button
            id="btn-begin-exploration"
            type="button"
            class="anchor-ring-btn"
            :class="{ 'is-holding': isHoldingAnchor }"
            :disabled="shareNotice?.kind === 'loading'"
            @pointerdown="beginHoldAnchor"
            @pointerup="endHoldAnchor"
            @pointercancel="cancelHoldAnchor"
            @pointerleave="cancelHoldAnchor"
            @keydown.enter.prevent="handleStart"
            @keydown.space.prevent="handleStart"
          >
            <svg class="anchor-svg" viewBox="0 0 64 64" aria-hidden="true">
              <circle class="anchor-track" cx="32" cy="32" r="28" />
              <circle
                class="anchor-progress"
                cx="32"
                cy="32"
                r="28"
                :style="{ strokeDashoffset: (175.93 * (1 - holdProgress)).toFixed(2) }"
              />
              <circle class="anchor-core" cx="32" cy="32" r="3" />
            </svg>
            <span class="anchor-copy">
              <span class="anchor-main">{{
                isHoldingAnchor
                  ? '正在坍缩星尘…'
                  : briefingOpen
                    ? JOURNEY_COPY.briefing.cta
                    : inviterNickname
                      ? JOURNEY_COPY.invitation.receiverCta
                      : '长按，静入深空'
              }}</span>
              <span class="anchor-sub">{{
                isHoldingAnchor ? `${Math.round(holdProgress * 100)}%` : 'HOLD TO ENTER · 亦可轻点'
              }}</span>
            </span>
          </button>

          <button
            v-if="!briefingOpen"
            id="btn-how-it-works"
            type="button"
            class="ed-btn-ghost hero-secondary"
            @click="openHowItWorks($event)"
          >
            HOW IT WORKS
          </button>
        </div>

        <p class="hero-footnote">
          {{ JOURNEY_COPY.splash.parameters }}
        </p>
      </div>

      <!-- Right Edge Precision Telemetry Column (Desktop Only — inspired by precision astrometry) -->
      <aside class="hero-telemetry desktop-only" aria-hidden="true">
        <div class="telemetry-node">
          <span class="node-num">07</span>
          <span class="node-label">FUNDAMENTAL<br />GRAVITIES</span>
        </div>
        <span class="telemetry-rail" />
        <div class="telemetry-node">
          <span class="node-num">21</span>
          <span class="node-label">ORBITAL<br />SCENARIOS</span>
        </div>
        <span class="telemetry-rail" />
        <div class="telemetry-dots">
          <span
            v-for="item in sevenGravities"
            :key="item.id"
            class="t-dot"
            :style="{ backgroundColor: item.color }"
          />
        </div>
      </aside>
    </div>

    <!-- Discreet Bottom Meta Strip (Developer Lab & Cognitive Mode tucked quietly out of primary hero) -->
    <footer class="landing-footer">
      <span class="footer-coords desktop-only">N-BODY GRAVITATIONAL ENGINE · REAL-TIME SIMULATION</span>
      <div v-if="!inviterNickname" class="footer-dev-links">


        <button
          id="btn-enter-lab"
          type="button"
          class="footer-micro-btn"
          @click="emit('open-lab')"
        >
          OBSERVATORY LAB
        </button>
      </div>
    </footer>

    <!-- Minimal Editorial "HOW IT WORKS" Overlay -->
    <Transition name="obs-fade">
      <div
        v-if="howItWorksOpen"
        id="how-it-works-modal"
        class="how-backdrop"
        role="dialog"
        aria-modal="true"
        aria-label="How Personal Gravity works"
        @click.self="closeHowItWorks"
      >
        <div class="how-panel ed-scroll">
          <header class="how-head">
            <div>
              <span class="how-kicker">METHODOLOGY · 观测原理</span>
              <h2 class="how-title">HOW PERSONAL GRAVITY WORKS</h2>
            </div>
            <button
              id="btn-close-how"
              type="button"
              class="how-close"
              aria-label="Close"
              @click="closeHowItWorks"
            >
              ESC ✕
            </button>
          </header>

          <div class="how-steps">
            <div class="how-step">
              <span class="step-idx">01</span>
              <div>
                <h3>二十一道现实情境</h3>
                <p>不问抽象标签，而是把你放进二十一个真实的取舍现场，记录你在压力、渴望与时间分配中的自然倾斜。</p>
              </div>
            </div>
            <div class="how-step">
              <span class="step-idx">02</span>
              <div>
                <h3>七股基础引力</h3>
                <p>每次选择都会映射到七颗天体的质量与轨道位置，勾勒出你的理想方向、近期投入与难以放下的保护区。</p>
              </div>
            </div>
            <div class="how-step">
              <span class="step-idx">03</span>
              <div>
                <h3>个人宇宙与双人共振</h3>
                <p>生成独一无二的实时 N-body 引力宇宙与五章内在画像，也可发起双人邀请，观测两条轨道的交会与互补。</p>
              </div>
            </div>
          </div>

          <div class="how-gravities">
            <span class="how-kicker">THE SEVEN FORCES · 七种基础引力</span>
            <div class="gravity-grid">
              <div v-for="g in sevenGravities" :key="g.id" class="gravity-item">
                <span class="g-head">
                  <span class="g-dot" :style="{ backgroundColor: g.color }" />
                  <span class="g-zh">{{ g.nameZh }}</span>
                  <span class="g-code">{{ g.id }}</span>
                </span>
                <p class="g-desc">{{ g.meaning }}</p>
              </div>
            </div>
          </div>

          <footer class="how-foot">
            <button type="button" class="ed-btn-primary" @click="handleStart">
              BEGIN EXPLORATION →
            </button>
          </footer>
        </div>
      </div>
    </Transition>
  </section>
</template>

<style scoped>
.briefing-title {font-family:var(--font-body);font-size:clamp(28px,3.3vw,44px);line-height:1.45;font-weight:500;margin:24px 0;max-width:660px;}
.splash-introduction {white-space:normal;}

.landing-overlay {
  position: fixed;
  inset: 0;
  z-index: 30;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding-top: calc(var(--nav-height) + env(safe-area-inset-top));
  padding-bottom: max(20px, env(safe-area-inset-bottom));
  overflow: hidden;
  pointer-events: none;
  transition: opacity 340ms var(--ease-editorial), transform 340ms var(--ease-editorial);
}

.landing-overlay.is-launching {
  opacity: 0;
  transform: scale(1.018);
}

.landing-scrim {
  position: absolute;
  inset: 0;
  background:
    linear-gradient(
      95deg,
      rgba(8, 10, 15, 0.88) 0%,
      rgba(8, 10, 15, 0.56) 38%,
      rgba(8, 10, 15, 0.14) 72%,
      rgba(8, 10, 15, 0.34) 100%
    ),
    radial-gradient(circle at 68% 48%, rgba(8, 10, 15, 0.04) 0%, rgba(8, 10, 15, 0.52) 86%);
  pointer-events: none;
}

.intro-veil {
  position: absolute;
  inset: 0;
  z-index: 5;
  background: var(--bg-void);
  pointer-events: none;
  animation: introVeilLift 1100ms var(--ease-editorial) forwards;
}

.skip-intro-btn {
  position: fixed;
  top: calc(var(--nav-height) + 12px + env(safe-area-inset-top));
  right: var(--gutter-x);
  z-index: 42;
  min-height: 34px;
  padding: 0 14px;
  background: rgba(8, 10, 15, 0.78);
  border: 1px solid var(--hairline);
  border-radius: var(--radius-xs);
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.14em;
  color: var(--ink-secondary);
  cursor: pointer;
  pointer-events: auto;
  transition: border-color var(--dur-hover) var(--ease-editorial), color var(--dur-hover) var(--ease-editorial);
}

.skip-intro-btn:hover {
  color: var(--ink-primary);
  border-color: var(--hairline-strong);
}

/* Precision Astrometric Reticle floating subtly in the right cosmic space */
.observatory-reticle {
  position: absolute;
  top: 50%;
  left: 64%;
  width: min(620px, 56vw);
  height: min(620px, 56vw);
  transform: translate3d(-50%, -50%, 0);
  transition: transform 380ms var(--ease-editorial);
  z-index: 1;
  pointer-events: none;
  opacity: 0.55;
}

.reticle-svg {
  width: 100%;
  height: 100%;
  overflow: visible;
}

.reticle-ring {
  stroke: rgba(217, 220, 226, 0.08);
  stroke-width: 0.75;
}

.ring-mid {
  stroke: rgba(197, 169, 135, 0.13);
  stroke-dasharray: 4 10;
}

.reticle-arc {
  stroke: rgba(217, 220, 226, 0.24);
  stroke-width: 1;
}

.reticle-diamond {
  fill: none;
  stroke: var(--ink-accent);
  stroke-width: 1;
  opacity: 0.65;
}

.editorial-frame {
  position: relative;
  z-index: 3;
  flex: 1;
  width: 100%;
  max-width: var(--grid-max);
  margin: 0 auto;
  padding: clamp(24px, 5vh, 64px) var(--gutter-x) 24px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 40px;
  min-height: 0;
}

.hero-editorial {
  max-width: 520px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 18px;
  pointer-events: auto;
}

.hero-kicker-row {
  display: inline-flex;
  align-items: center;
  gap: 12px;
}

.kicker-index {
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--ink-accent);
  letter-spacing: 0.14em;
}

.kicker-rule {
  width: 28px;
  height: 1px;
  background: var(--hairline-strong);
}

.kicker-label {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.2em;
  color: var(--ink-muted);
}

.hero-title {
  font-family: var(--font-display);
  font-size: clamp(38px, 4.8vw, 66px);
  font-weight: 500;
  line-height: 0.98;
  letter-spacing: 0.12em;
  color: var(--ink-primary);
  background: radial-gradient(
    circle at var(--foil-x, 50%) var(--foil-y, 50%),
    #fffaf0 0%,
    #f3ede2 38%,
    #dfc496 76%,
    #c6b8a2 100%
  );
  -webkit-background-clip: text;
  background-clip: text;
  -webkit-text-fill-color: transparent;
}

.hero-manifesto {
  font-family: var(--font-display);
  font-size: clamp(13px, 1.15vw, 15.5px);
  font-weight: 400;
  letter-spacing: 0.22em;
  color: var(--ink-accent);
  padding-top: 2px;
}

.hero-copy {
  max-width: 440px;
  font-family: var(--font-body);
  font-size: 14.5px;
  line-height: 1.82;
  color: var(--ink-secondary);
}

.editorial-notice {
  width: 100%;
  padding: 12px 14px;
  border-left: 2px solid var(--ink-accent);
  background: rgba(13, 16, 23, 0.76);
  font-family: var(--font-body);
  font-size: 13px;
  line-height: 1.65;
  color: var(--ink-primary);
}

.editorial-notice.revoked,
.editorial-notice.not_found,
.editorial-notice.error {
  border-left-color: var(--gravity-re);
  color: #f2c3a4;
}

.invite-dispatch {
  width: 100%;
  padding: 14px 0 14px 16px;
  border-left: 1px solid var(--ink-accent);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.dispatch-kicker {
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.18em;
  color: var(--ink-accent);
}

.dispatch-copy {
  font-family: var(--font-body);
  font-size: 13.5px;
  line-height: 1.72;
  color: var(--ink-primary);
}

.dispatch-closed {
  color: var(--ink-secondary);
}

.archive-strip {
  width: 100%;
  max-width: 420px;
  padding: 14px 0;
  border-top: 1px solid var(--hairline);
  border-bottom: 1px solid var(--hairline);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.anchor-ring-btn {
  display: inline-flex;
  align-items: center;
  gap: 14px;
  padding: 6px 18px 6px 6px;
  border-radius: 999px;
  border: 1px solid rgba(223, 196, 150, 0.24);
  background: rgba(16, 21, 36, 0.42);
  backdrop-filter: blur(10px);
  color: #f3ede2;
  cursor: pointer;
  user-select: none;
  touch-action: manipulation;
  transition: border-color 0.35s ease, background 0.35s ease, transform 0.4s cubic-bezier(0.22, 1, 0.36, 1);
}

.anchor-ring-btn:hover {
  border-color: rgba(223, 196, 150, 0.56);
  background: rgba(22, 26, 46, 0.62);
}

.anchor-ring-btn.is-holding {
  transform: scale(0.985);
  border-color: rgba(223, 196, 150, 0.85);
}

.anchor-svg {
  width: 46px;
  height: 46px;
  flex-shrink: 0;
}

.anchor-track {
  fill: none;
  stroke: rgba(223, 196, 150, 0.34);
  stroke-width: 1.1;
  stroke-dasharray: 3 4;
  animation: anchor-breathe 4.8s ease-in-out infinite;
}

.anchor-progress {
  fill: none;
  stroke: #dfc496;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-dasharray: 175.93;
  transform: rotate(-90deg);
  transform-origin: 32px 32px;
}

.anchor-core {
  fill: #f3ede2;
  transition: r 0.25s ease, fill 0.25s ease;
}

.anchor-ring-btn.is-holding .anchor-core {
  fill: #dfc496;
}

.anchor-copy {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  text-align: left;
  gap: 2px;
}

.anchor-main {
  font-family: var(--font-zh, 'Noto Serif SC', serif);
  font-size: 14px;
  font-weight: 500;
  letter-spacing: 0.12em;
  color: #f3ede2;
}

.anchor-sub {
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.16em;
  color: rgba(223, 196, 150, 0.72);
}

@keyframes anchor-breathe {
  0%, 100% {
    opacity: 0.55;
  }
  50% {
    opacity: 1;
  }
}

.archive-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.archive-kicker {
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.15em;
  color: var(--ink-accent);
}

.archive-clear {
  background: transparent;
  border: none;
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.12em;
  color: var(--ink-muted);
  cursor: pointer;
  padding: 2px 4px;
}

.archive-clear:hover {
  color: var(--ink-primary);
}

.archive-sig {
  font-family: var(--font-display);
  font-size: 13.5px;
  letter-spacing: 0.08em;
  color: var(--ink-primary);
}

.archive-resume {
  align-self: flex-start;
  color: var(--ink-primary);
}

.hero-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 6px;
}

.hero-cta {
  min-height: 46px;
  padding: 0 26px;
}

.cta-arrow {
  transition: transform 200ms var(--ease-editorial);
}

.hero-cta:hover .cta-arrow {
  transform: translateX(3px);
}

.hero-secondary {
  min-height: 46px;
}

.hero-footnote {
  margin-top: 4px;
  font-family: var(--font-body);
  font-size: 11.5px;
  letter-spacing: 0.03em;
  color: var(--ink-muted);
}

/* Right Precision Telemetry Column */
.hero-telemetry {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 16px;
  padding-right: 4px;
  pointer-events: none;
}

.telemetry-node {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 4px;
  text-align: right;
}

.node-num {
  font-family: var(--font-display);
  font-size: 20px;
  font-weight: 400;
  letter-spacing: 0.1em;
  color: var(--ink-primary);
  opacity: 0.85;
}

.node-label {
  font-family: var(--font-mono);
  font-size: 8.5px;
  line-height: 1.45;
  letter-spacing: 0.16em;
  color: var(--ink-muted);
}

.telemetry-rail {
  width: 1px;
  height: 36px;
  background: var(--hairline);
}

.telemetry-dots {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding-top: 4px;
}

.t-dot {
  width: 4px;
  height: 4px;
  border-radius: 50%;
  opacity: 0.72;
}

/* Discreet Bottom Meta Footer */
.landing-footer {
  position: relative;
  z-index: 3;
  width: 100%;
  max-width: var(--grid-max);
  margin: 0 auto;
  padding: 12px var(--gutter-x) 0;
  border-top: 1px solid var(--hairline-subtle);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  pointer-events: auto;
}

.footer-coords {
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.18em;
  color: var(--ink-muted);
}

.footer-dev-links {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  margin-left: auto;
}

.footer-micro-btn {
  background: transparent;
  border: none;
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.14em;
  color: var(--ink-muted);
  cursor: pointer;
  padding: 6px 2px;
  transition: color var(--dur-hover) var(--ease-editorial);
}

.footer-micro-btn:hover {
  color: var(--ink-accent);
}

.footer-sep {
  color: var(--hairline-strong);
  font-size: 9px;
}

/* Intro Ceremony Stagger */
.intro-active .hero-kicker-row {
  animation: introTextRise 600ms var(--ease-editorial) 1320ms both;
}
.intro-active .hero-title {
  animation: introTextRise 760ms var(--ease-editorial) 1480ms both;
}
.intro-active .hero-manifesto {
  animation: introTextRise 640ms var(--ease-editorial) 1740ms both;
}
.intro-active .hero-copy,
.intro-active .invite-dispatch {
  animation: introTextRise 640ms var(--ease-editorial) 1940ms both;
}
.intro-active .hero-actions,
.intro-active .archive-strip {
  animation: introTextRise 680ms var(--ease-editorial) 2160ms both;
}
.intro-active .hero-footnote,
.intro-active .hero-telemetry,
.intro-active .landing-footer {
  animation: introFadeIn 640ms var(--ease-editorial) 2440ms both;
}

@keyframes introVeilLift {
  from {
    opacity: 0.96;
  }
  to {
    opacity: 0;
  }
}

@keyframes introTextRise {
  from {
    opacity: 0;
    transform: translateY(12px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes introFadeIn {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

/* HOW IT WORKS Editorial Modal */
.how-backdrop {
  position: fixed;
  inset: 0;
  z-index: 60;
  background: rgba(5, 7, 11, 0.84);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  pointer-events: auto;
}

.how-panel {
  width: 100%;
  max-width: 720px;
  max-height: calc(100dvh - 40px);
  overflow-y: auto;
  background: var(--bg-secondary);
  border: 1px solid var(--hairline);
  border-radius: var(--radius-xs);
  padding: clamp(22px, 4vw, 38px);
  display: flex;
  flex-direction: column;
  gap: 28px;
}

.how-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding-bottom: 18px;
  border-bottom: 1px solid var(--hairline);
}

.how-kicker {
  display: block;
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.18em;
  color: var(--ink-accent);
  margin-bottom: 6px;
}

.how-title {
  font-family: var(--font-display);
  font-size: clamp(18px, 2.4vw, 24px);
  font-weight: 500;
  letter-spacing: 0.1em;
  color: var(--ink-primary);
}

.how-close {
  background: transparent;
  border: 1px solid var(--hairline);
  border-radius: var(--radius-xs);
  padding: 6px 12px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.14em;
  color: var(--ink-secondary);
  cursor: pointer;
}

.how-close:hover {
  color: var(--ink-primary);
  border-color: var(--hairline-strong);
}

.how-steps {
  display: grid;
  gap: 18px;
}

.how-step {
  display: grid;
  grid-template-columns: 36px 1fr;
  gap: 14px;
  padding-bottom: 18px;
  border-bottom: 1px solid var(--hairline-subtle);
}

.how-step:last-child {
  padding-bottom: 0;
  border-bottom: none;
}

.step-idx {
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--ink-accent);
  padding-top: 2px;
}

.how-step h3 {
  font-family: var(--font-body);
  font-size: 15px;
  font-weight: 500;
  color: var(--ink-primary);
  margin-bottom: 6px;
}

.how-step p {
  font-family: var(--font-body);
  font-size: 13.5px;
  line-height: 1.72;
  color: var(--ink-secondary);
}

.how-gravities {
  padding-top: 20px;
  border-top: 1px solid var(--hairline);
}

.gravity-grid {
  margin-top: 14px;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 14px 20px;
}

.gravity-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding-top: 10px;
  border-top: 1px solid var(--hairline-subtle);
}

.g-head {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.g-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
}

.g-zh {
  font-family: var(--font-body);
  font-size: 13.5px;
  font-weight: 500;
  color: var(--ink-primary);
}

.g-code {
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.12em;
  color: var(--ink-muted);
}

.g-desc {
  font-family: var(--font-body);
  font-size: 12px;
  line-height: 1.6;
  color: var(--ink-secondary);
}

.how-foot {
  padding-top: 16px;
  border-top: 1px solid var(--hairline);
  display: flex;
  justify-content: flex-end;
}

@media (prefers-reduced-motion: reduce) {
  .intro-veil,
  .intro-active .hero-kicker-row,
  .intro-active .hero-title,
  .intro-active .hero-manifesto,
  .intro-active .hero-copy,
  .intro-active .invite-dispatch,
  .intro-active .hero-actions,
  .intro-active .archive-strip,
  .intro-active .hero-footnote,
  .intro-active .hero-telemetry,
  .intro-active .landing-footer {
    animation: none !important;
    opacity: 1 !important;
    transform: none !important;
  }
}

/* Mobile Dedicated Vertical Editorial Home (375×812 / 390×844 / 430×932) */
@media (max-width: 900px) {
  .desktop-only {
    display: none !important;
  }

  .landing-scrim {
    background: linear-gradient(
      180deg,
      rgba(8, 10, 15, 0.56) 0%,
      rgba(8, 10, 15, 0.06) 26%,
      rgba(8, 10, 15, 0.72) 50%,
      rgba(8, 10, 15, 0.95) 66%,
      rgba(8, 10, 15, 0.99) 100%
    );
  }

  .observatory-reticle {
    top: 30%;
    left: 50%;
    width: min(300px, 78vw);
    height: min(300px, 78vw);
    opacity: 0.42;
  }

  .editorial-frame {
    padding: 0 var(--gutter-x) 16px;
    align-items: flex-end;
  }

  .hero-editorial {
    width: 100%;
    max-width: none;
    gap: 12px;
  }

  .hero-title {
    font-size: clamp(30px, 8.8vw, 42px);
    line-height: 1.02;
    letter-spacing: 0.1em;
  }

  .hero-manifesto {
    font-size: 11.5px;
    letter-spacing: 0.16em;
  }

  .hero-copy {
    font-size: 13.5px;
    line-height: 1.68;
  }

  .hero-actions {
    width: 100%;
    flex-direction: column;
    align-items: stretch;
    gap: 10px;
    margin-top: 4px;
  }

  .hero-cta,
  .hero-secondary {
    width: 100%;
    min-height: 46px;
  }

  .hero-footnote {
    font-size: 11px;
  }

  .landing-footer {
    padding: 10px var(--gutter-x) 0;
  }
}
</style>
