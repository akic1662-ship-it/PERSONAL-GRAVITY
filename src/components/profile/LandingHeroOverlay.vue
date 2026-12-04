<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import {
  DEFAULT_MOTION_CONFIG,
  detectReducedMotion,
  getTestMotionCssVars,
} from '../../engine/motion/motionConfig'
import { questionBankV3 } from '../../data/questionBankV3'
import type { LocalPersonalArchive } from '../../types/share'

const INTRO_SEEN_KEY = 'pg_intro_seen_v1'

const props = defineProps<{
  savedArchive: LocalPersonalArchive | null
  inviterNickname?: string
  inviteClosed?: boolean
  shareNotice: { kind: 'loading' | 'revoked' | 'not_found' | 'error'; message: string } | null
}>()

const emit = defineEmits<{
  (e: 'start'): void
  (e: 'start-cognitive'): void
  (e: 'resume-archive'): void
  (e: 'clear-archive'): void
  (e: 'open-lab'): void
}>()

const reducedMotion = ref(detectReducedMotion())
const introPlaying = ref(false)
const introSettled = ref(true)
let introTimer: number | null = null

const motionCssVars = computed(() =>
  getTestMotionCssVars(DEFAULT_MOTION_CONFIG, reducedMotion.value),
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
    // Ignore storage restriction in private/sandboxed contexts
  }
}

let introRaf: number | null = null

function clearIntroTimer(): void {
  if (introRaf !== null) {
    window.cancelAnimationFrame(introRaf)
    introRaf = null
  }
  if (introTimer !== null) {
    window.clearTimeout(introTimer)
    introTimer = null
  }
}

function skipIntro(): void {
  clearIntroTimer()
  introPlaying.value = false
  introSettled.value = true
  markIntroSeen()
}

function handleKeyDown(e: KeyboardEvent): void {
  if (!introPlaying.value) return
  if (e.code === 'Escape' || e.code === 'Space' || e.code === 'Enter') {
    e.preventDefault()
    skipIntro()
  }
}

function handleStart(): void {
  skipIntro()
  emit('start')
}

onMounted(() => {
  window.addEventListener('keydown', handleKeyDown)
  const shouldPlayIntro =
    !reducedMotion.value &&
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
  clearIntroTimer()
  window.removeEventListener('keydown', handleKeyDown)
})
</script>

<template>
  <section
    id="landing-overlay"
    class="landing-overlay"
    :class="{
      'intro-active': introPlaying,
      'intro-settled': introSettled,
      'reduced-motion': reducedMotion,
    }"
    :style="motionCssVars"
    aria-label="Personal Gravity observatory entrance"
  >
    <!-- Deep cosmic veil that gently parts over the shared starfield -->
    <div class="landing-vignette" />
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

    <!-- Celestial Reticle & Orbital Rings (forms during intro, remains quietly behind card) -->
    <div class="observatory-reticle" aria-hidden="true">
      <svg class="reticle-svg" viewBox="0 0 420 420" fill="none">
        <circle class="reticle-ring ring-outer" cx="210" cy="210" r="196" />
        <circle class="reticle-ring ring-mid" cx="210" cy="210" r="144" />
        <circle class="reticle-ring ring-inner" cx="210" cy="210" r="92" />
        <!-- Subtle celestial crosshair ticks -->
        <line class="reticle-tick" x1="210" y1="6" x2="210" y2="20" />
        <line class="reticle-tick" x1="210" y1="400" x2="210" y2="414" />
        <line class="reticle-tick" x1="6" y1="210" x2="20" y2="210" />
        <line class="reticle-tick" x1="400" y1="210" x2="414" y2="210" />
      </svg>
      <span class="reticle-core-point" />
    </div>

    <div class="landing-card">
      <span class="landing-kicker">{{ questionBankV3.title }}</span>
      <h1 class="landing-title">PERSONAL GRAVITY</h1>

      <!-- Shared Link Status Banner (Loading / 410 Revoked / 404 Not Found) -->
      <div
        v-if="shareNotice"
        id="share-status-notice"
        class="share-notice"
        :class="shareNotice.kind"
        role="status"
      >
        {{ shareNotice.message }}
      </div>

      <p class="landing-sub">REAL LIFE. HIDDEN FORCES.</p>

      <p class="landing-copy">
        {{ questionBankV3.description }}
      </p>

      <p v-if="inviterNickname" id="invitation-intro" class="landing-copy">
        {{ inviterNickname }} 邀请你进行双人引力配对。完成同一套九题后，先查看个人画像，再由你决定是否配对。
        <span v-if="inviteClosed">这份邀请已停止接受新参与者，你仍可查看个人画像。</span>
      </p>

      <!-- M6-06: Saved Local Universe Recovery Card -->
      <div v-if="savedArchive && !inviterNickname" id="local-archive-card" class="archive-card">
        <div class="archive-meta">
          <span class="archive-kicker">SAVED ON THIS DEVICE</span>
          <span class="archive-id">{{ savedArchive.cosmicId }}</span>
        </div>
        <p class="archive-sig">
          {{ savedArchive.signatureName }} · {{ savedArchive.signatureSubtitle }}
        </p>
        <div class="archive-actions">
          <button
            id="btn-resume-archive"
            type="button"
            class="btn-begin"
            @click="emit('resume-archive')"
          >
            RESUME MY UNIVERSE · 恢复我的宇宙
          </button>
          <button
            id="btn-clear-archive"
            type="button"
            class="btn-link"
            @click="emit('clear-archive')"
          >
            CLEAR LOCAL RECORD
          </button>
        </div>
      </div>

      <div class="landing-actions">
        <button
          id="btn-begin-exploration"
          type="button"
          :class="savedArchive ? 'btn-secondary' : 'btn-begin'"
          :disabled="shareNotice?.kind === 'loading'"
          @click="handleStart"
        >
          {{ inviterNickname ? '开启个人探索' : savedArchive ? 'NEW EXPLORATION · 重新探索' : 'BEGIN EXPLORATION · 开启观测' }}
        </button>
        <button v-if="!inviterNickname" id="btn-cognitive-test" type="button" class="btn-secondary" @click="emit('start-cognitive')">认知测试模式</button>
        <button v-if="!inviterNickname" id="btn-enter-lab" type="button" class="btn-secondary" @click="emit('open-lab')">
          SIGNATURE PREVIEW LAB
        </button>
      </div>

      <p class="landing-disclaimer">
        候选自我探索问卷 · 尚未经过心理测量学验证
      </p>
    </div>
  </section>
</template>

<style scoped>
.landing-overlay {
  position: fixed;
  inset: 0;
  z-index: 35;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  overflow: hidden;
  pointer-events: auto;
}

.landing-vignette {
  position: absolute;
  inset: 0;
  background: radial-gradient(circle at 50% 48%, rgba(6, 7, 10, 0.34) 0%, rgba(4, 5, 8, 0.86) 76%);
  backdrop-filter: blur(2px);
  -webkit-backdrop-filter: blur(2px);
}

.intro-veil {
  position: absolute;
  inset: 0;
  z-index: 1;
  background: #040508;
  pointer-events: none;
  animation: introVeilLift 1100ms var(--ease-editorial) forwards;
}

.skip-intro-btn {
  position: fixed;
  top: 22px;
  right: 24px;
  z-index: 10;
  min-height: 36px;
  padding: 0 14px;
  background: rgba(8, 10, 14, 0.72);
  border: 1px solid var(--hairline);
  border-radius: var(--radius-pill);
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.14em;
  color: var(--ink-secondary);
  cursor: pointer;
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  transition: border-color 160ms var(--ease-instrument), color 160ms var(--ease-instrument);
}

.skip-intro-btn:hover {
  color: var(--ink-primary);
  border-color: var(--hairline-strong);
}

/* Central Observatory Orbital Reticle */
.observatory-reticle {
  position: absolute;
  top: 50%;
  left: 50%;
  width: min(520px, 92vw);
  height: min(520px, 92vw);
  transform: translate(-50%, -50%);
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
}

.reticle-svg {
  width: 100%;
  height: 100%;
  overflow: visible;
}

.reticle-ring {
  stroke: rgba(234, 231, 224, 0.12);
  stroke-width: 0.85;
  transform-origin: 210px 210px;
}

.ring-outer {
  stroke-dasharray: 1232;
  stroke-dashoffset: 0;
  opacity: 0.55;
}

.ring-mid {
  stroke: rgba(229, 185, 138, 0.18);
  stroke-dasharray: 905;
  stroke-dashoffset: 0;
}

.ring-inner {
  stroke-dasharray: 579;
  stroke-dashoffset: 0;
  opacity: 0.5;
}

.reticle-tick {
  stroke: rgba(229, 185, 138, 0.34);
  stroke-width: 0.9;
}

.reticle-core-point {
  position: absolute;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #f5e6cf;
  box-shadow:
    0 0 14px rgba(229, 185, 138, 0.65),
    0 0 34px rgba(229, 185, 138, 0.25);
  opacity: 0.28;
}

/* Intro Ceremony Choreography (3.4s calm cosmic emergence) */
.intro-active .reticle-core-point {
  opacity: 0;
  animation: introCoreAwaken 2200ms var(--ease-editorial) 350ms forwards;
}

.intro-active .ring-inner {
  stroke-dashoffset: 579;
  animation: introRingDraw 1150ms var(--ease-editorial) 720ms forwards;
}

.intro-active .ring-mid {
  stroke-dashoffset: 905;
  animation: introRingDraw 1350ms var(--ease-editorial) 920ms forwards;
}

.intro-active .ring-outer {
  stroke-dashoffset: 1232;
  animation: introRingDraw 1500ms var(--ease-editorial) 1100ms forwards;
}

.intro-active .reticle-tick {
  opacity: 0;
  animation: introFadeIn 600ms var(--ease-editorial) 1400ms forwards;
}

.intro-active .landing-card {
  animation: introCardFrame 900ms var(--ease-editorial) 1380ms both;
}

.intro-active .landing-kicker {
  animation: introTextRise 600ms var(--ease-editorial) 1520ms both;
}

.intro-active .landing-title {
  animation: introTextRise 720ms var(--ease-editorial) 1680ms both;
}

.intro-active .landing-sub {
  animation: introTextRise 640ms var(--ease-editorial) 1960ms both;
}

.intro-active .landing-copy {
  animation: introTextRise 640ms var(--ease-editorial) 2120ms both;
}

.intro-active .landing-actions {
  animation: introTextRise 680ms var(--ease-editorial) 2320ms both;
}

.intro-active .landing-disclaimer {
  animation: introFadeIn 600ms var(--ease-editorial) 2620ms both;
}

.landing-card {
  position: relative;
  z-index: 3;
  width: 100%;
  max-width: 536px;
  padding: 36px 34px 30px;
  text-align: center;
  background: rgba(8, 10, 15, 0.78);
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
  border: 1px solid var(--hairline);
  border-radius: var(--radius-md);
  box-shadow: 0 28px 80px rgba(0, 0, 0, 0.65);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}

.landing-kicker {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.22em;
  color: var(--ink-accent);
}

.landing-title {
  font-family: var(--font-display);
  font-size: 30px;
  font-weight: 500;
  letter-spacing: 0.26em;
  color: var(--ink-primary);
  line-height: 1.2;
  padding-left: 0.26em;
}

.share-notice {
  width: 100%;
  padding: 10px 14px;
  border-radius: var(--radius-sm);
  font-family: var(--font-body);
  font-size: 12px;
  line-height: 1.55;
}

.share-notice.loading {
  background: rgba(234, 231, 224, 0.05);
  border: 1px solid var(--hairline);
  color: var(--ink-secondary);
}

.share-notice.revoked,
.share-notice.not_found,
.share-notice.error {
  background: rgba(223, 138, 88, 0.12);
  border: 1px solid rgba(223, 138, 88, 0.42);
  color: #f4c6a8;
}

.landing-sub {
  font-family: var(--font-body);
  font-size: 14.5px;
  font-weight: 400;
  color: var(--ink-primary);
  letter-spacing: 0.04em;
}

.landing-copy {
  font-family: var(--font-body);
  font-size: 12.5px;
  line-height: 1.8;
  color: var(--ink-secondary);
  max-width: 416px;
}

.archive-card {
  width: 100%;
  max-width: 350px;
  margin-top: 6px;
  padding: 13px 14px;
  background: rgba(229, 185, 138, 0.07);
  border: 1px solid rgba(229, 185, 138, 0.34);
  border-radius: var(--radius-sm);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.archive-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-family: var(--font-mono);
  font-size: 8.5px;
  letter-spacing: 0.12em;
}

.archive-kicker {
  color: var(--ink-accent);
}

.archive-id {
  color: var(--ink-secondary);
}

.archive-sig {
  font-family: var(--font-display);
  font-size: 12px;
  letter-spacing: 0.08em;
  color: var(--ink-primary);
  text-align: left;
}

.archive-actions {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 4px;
}

.landing-actions {
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: 350px;
  gap: 9px;
  margin-top: 8px;
}

.btn-begin {
  min-height: 44px;
  padding: 0 20px;
  background: var(--ink-accent);
  border: 1px solid var(--ink-accent);
  border-radius: var(--radius-pill);
  font-family: var(--font-mono);
  font-size: 10.5px;
  font-weight: 500;
  letter-spacing: 0.13em;
  color: #06070a;
  cursor: pointer;
  transition: background-color 180ms var(--ease-instrument), border-color 180ms var(--ease-instrument), transform 180ms var(--ease-instrument);
}

.btn-begin:hover {
  background: #f0ca9e;
  border-color: #f0ca9e;
  transform: translateY(-1px);
}

.btn-secondary {
  min-height: 40px;
  padding: 0 18px;
  background: rgba(234, 231, 224, 0.03);
  border: 1px solid var(--hairline);
  border-radius: var(--radius-pill);
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.14em;
  color: var(--ink-secondary);
  cursor: pointer;
  transition: border-color 180ms var(--ease-instrument), color 180ms var(--ease-instrument), background-color 180ms var(--ease-instrument);
}

.btn-secondary:hover {
  color: var(--ink-primary);
  border-color: var(--hairline-strong);
  background: var(--surface-hover);
}

.btn-link {
  background: transparent;
  border: none;
  font-family: var(--font-mono);
  font-size: 8.5px;
  letter-spacing: 0.12em;
  color: var(--ink-muted);
  cursor: pointer;
  padding: 4px;
}

.btn-link:hover {
  color: var(--ink-secondary);
}

.landing-disclaimer {
  margin-top: 6px;
  font-family: var(--font-body);
  font-size: 10.5px;
  color: var(--ink-muted);
}

@keyframes introVeilLift {
  from {
    opacity: 0.96;
  }
  to {
    opacity: 0;
  }
}

@keyframes introCoreAwaken {
  0% {
    opacity: 0;
    transform: scale(0.5);
  }
  38% {
    opacity: 0.92;
    transform: scale(1.15);
  }
  100% {
    opacity: 0.28;
    transform: scale(1);
  }
}

@keyframes introRingDraw {
  to {
    stroke-dashoffset: 0;
  }
}

@keyframes introCardFrame {
  from {
    opacity: 0;
    border-color: rgba(234, 231, 224, 0.02);
  }
  to {
    opacity: 1;
    border-color: var(--hairline);
  }
}

@keyframes introTextRise {
  from {
    opacity: 0;
    transform: translateY(10px);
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

@media (prefers-reduced-motion: reduce) {
  .intro-veil,
  .intro-active .reticle-core-point,
  .intro-active .reticle-ring,
  .intro-active .reticle-tick,
  .intro-active .landing-card,
  .intro-active .landing-kicker,
  .intro-active .landing-title,
  .intro-active .landing-sub,
  .intro-active .landing-copy,
  .intro-active .landing-actions,
  .intro-active .landing-disclaimer {
    animation: none !important;
    stroke-dashoffset: 0 !important;
    opacity: 1 !important;
    transform: none !important;
  }
}

@media (max-width: 720px) {
  .landing-overlay {
    padding: max(14px, env(safe-area-inset-top)) 14px max(14px, env(safe-area-inset-bottom));
  }

  .landing-card {
    max-height: 100%;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 26px 18px 22px;
  }

  .landing-title {
    font-size: clamp(18px, 5.6vw, 22px);
    letter-spacing: 0.18em;
    padding-left: 0.18em;
  }

  .skip-intro-btn {
    top: max(14px, env(safe-area-inset-top));
    right: 14px;
  }
}
</style>
