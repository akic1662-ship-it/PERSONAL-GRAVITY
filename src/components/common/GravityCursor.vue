<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import {
  cursorHoldProgress,
  cursorMassPoint,
  cursorMorphState,
  getCursorMorphOverride,
} from '../../engine/interaction/cursorState'
import { detectReducedMotion } from '../../engine/motion/motionConfig'

interface TouchRipple {
  id: number
  x: number
  y: number
}

const props = defineProps<{
  contemplationMode?: boolean
}>()

const enabledDesktop = ref(false)
const reducedMotion = ref(false)
const visible = ref(false)
const coreEl = ref<HTMLDivElement | null>(null)
const haloEl = ref<HTMLDivElement | null>(null)
const touchRipples = ref<TouchRipple[]>([])

let targetX = -200
let targetY = -200
let haloX = -200
let haloY = -200
let rafId: number | null = null
let idleTimer: number | null = null
let rippleSeq = 0

function isInteractiveTarget(el: EventTarget | null): boolean {
  if (!(el instanceof Element)) return false
  return Boolean(
    el.closest('a, button, [role="button"], .option-btn, .q-option, .clickable, summary'),
  )
}

function isTextInputTarget(el: EventTarget | null): boolean {
  if (!(el instanceof Element)) return false
  return Boolean(
    el.closest('input, textarea, select, [contenteditable="true"]'),
  )
}

function resetIdleTimer(): void {
  if (idleTimer !== null) {
    window.clearTimeout(idleTimer)
    idleTimer = null
  }
  if (cursorMorphState.value === 'idle' && !getCursorMorphOverride()) {
    cursorMorphState.value = 'default'
  }
  if (props.contemplationMode) {
    idleTimer = window.setTimeout(() => {
      if (!getCursorMorphOverride()) {
        cursorMorphState.value = 'idle'
      }
    }, 3000)
  }
}

function onPointerMove(e: PointerEvent): void {
  if (e.pointerType !== 'mouse') return
  targetX = e.clientX
  targetY = e.clientY
  cursorMassPoint.x = e.clientX
  cursorMassPoint.y = e.clientY
  cursorMassPoint.active = true
  if (!visible.value) {
    visible.value = true
    haloX = targetX
    haloY = targetY
  }

  if (coreEl.value) {
    coreEl.value.style.transform = `translate3d(${targetX}px, ${targetY}px, 0)`
  }

  if (!getCursorMorphOverride()) {
    if (isTextInputTarget(e.target)) {
      cursorMorphState.value = 'input'
    } else if (isInteractiveTarget(e.target)) {
      cursorMorphState.value = 'hover'
    } else {
      cursorMorphState.value = 'default'
    }
  }
  resetIdleTimer()
}

function onPointerDown(e: PointerEvent): void {
  if (e.pointerType === 'touch') {
    const id = ++rippleSeq
    touchRipples.value.push({ id, x: e.clientX, y: e.clientY })
    window.setTimeout(() => {
      touchRipples.value = touchRipples.value.filter((r) => r.id !== id)
    }, 850)
    return
  }
  if (e.pointerType === 'mouse') {
    cursorMassPoint.x = e.clientX
    cursorMassPoint.y = e.clientY
    cursorMassPoint.active = true
  }
}

function onPointerLeave(): void {
  visible.value = false
  cursorMassPoint.active = false
}

function tick(): void {
  if (enabledDesktop.value && visible.value && haloEl.value) {
    const lerp = reducedMotion.value ? 1.0 : 0.14
    haloX += (targetX - haloX) * lerp
    haloY += (targetY - haloY) * lerp
    const holdScale =
      cursorMorphState.value === 'hold' ? Math.max(0.32, 1 - cursorHoldProgress.value * 0.68) : 1
    haloEl.value.style.transform = `translate3d(${haloX}px, ${haloY}px, 0) scale(${holdScale.toFixed(3)})`
  }
  rafId = window.requestAnimationFrame(tick)
}

onMounted(() => {
  reducedMotion.value = detectReducedMotion()
  const finePointer =
    typeof window !== 'undefined' &&
    window.matchMedia('(hover: hover) and (pointer: fine)').matches
  enabledDesktop.value = finePointer && !reducedMotion.value

  if (enabledDesktop.value) {
    document.documentElement.classList.add('has-gravity-cursor')
  }

  window.addEventListener('pointermove', onPointerMove, { passive: true })
  window.addEventListener('pointerdown', onPointerDown, { passive: true })
  document.addEventListener('mouseleave', onPointerLeave)
  rafId = window.requestAnimationFrame(tick)
})

onBeforeUnmount(() => {
  document.documentElement.classList.remove('has-gravity-cursor')
  window.removeEventListener('pointermove', onPointerMove)
  window.removeEventListener('pointerdown', onPointerDown)
  document.removeEventListener('mouseleave', onPointerLeave)
  if (rafId !== null) window.cancelAnimationFrame(rafId)
  if (idleTimer !== null) window.clearTimeout(idleTimer)
})
</script>

<template>
  <!-- Desktop Dual-Layer Gravity Cursor -->
  <div
    v-if="enabledDesktop"
    class="gravity-cursor-root"
    :class="[`state-${cursorMorphState}`, { 'is-visible': visible }]"
    aria-hidden="true"
  >
    <div ref="haloEl" class="cursor-halo">
      <span class="halo-ring" />
    </div>
    <div ref="coreEl" class="cursor-core">
      <span v-if="cursorMorphState === 'hover'" class="core-star">✦</span>
      <span v-else class="core-dot" />
    </div>
  </div>

  <!-- Mobile / Touch Watercolor Stardust Ripples -->
  <div class="touch-ripple-layer" aria-hidden="true">
    <span
      v-for="r in touchRipples"
      :key="r.id"
      class="touch-ripple"
      :style="{ left: `${r.x}px`, top: `${r.y}px` }"
    />
  </div>
</template>

<style>
@media (hover: hover) and (pointer: fine) {
  html.has-gravity-cursor,
  html.has-gravity-cursor body,
  html.has-gravity-cursor a,
  html.has-gravity-cursor button,
  html.has-gravity-cursor [role='button'] {
    cursor: none !important;
  }
  html.has-gravity-cursor input,
  html.has-gravity-cursor textarea,
  html.has-gravity-cursor select {
    cursor: text !important;
  }
}
</style>

<style scoped>
.gravity-cursor-root {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 9999;
  opacity: 0;
  transition: opacity 0.35s ease;
}

.gravity-cursor-root.is-visible {
  opacity: 1;
}

.gravity-cursor-root.state-input,
.gravity-cursor-root.state-idle {
  opacity: 0;
}

.cursor-core,
.cursor-halo {
  position: fixed;
  top: 0;
  left: 0;
  pointer-events: none;
  will-change: transform;
}

.core-dot {
  display: block;
  width: 4.5px;
  height: 4.5px;
  margin-left: -2.25px;
  margin-top: -2.25px;
  border-radius: 50%;
  background: #f3ede2;
  box-shadow: 0 0 8px rgba(243, 237, 226, 0.75);
  transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1), background 0.2s ease;
}

.core-star {
  display: block;
  width: 12px;
  height: 12px;
  margin-left: -6px;
  margin-top: -7px;
  font-size: 11px;
  line-height: 12px;
  text-align: center;
  color: #dfc496;
  text-shadow: 0 0 10px rgba(223, 196, 150, 0.85);
}

.halo-ring {
  display: block;
  width: 28px;
  height: 28px;
  margin-left: -14px;
  margin-top: -14px;
  border-radius: 50%;
  border: 0.85px solid rgba(223, 196, 150, 0.36);
  transition:
    width 0.32s cubic-bezier(0.22, 1, 0.36, 1),
    height 0.32s cubic-bezier(0.22, 1, 0.36, 1),
    margin 0.32s cubic-bezier(0.22, 1, 0.36, 1),
    border-color 0.28s ease,
    transform 0.28s ease;
}

.state-hover .halo-ring {
  width: 42px;
  height: 42px;
  margin-left: -21px;
  margin-top: -21px;
  border-color: rgba(223, 196, 150, 0.56);
}

.state-hold .core-dot {
  transform: scale(1.45);
  background: #dfc496;
  box-shadow: 0 0 14px rgba(223, 196, 150, 0.95);
}

.state-orbit-drag .halo-ring {
  width: 36px;
  height: 30px;
  margin-left: -18px;
  margin-top: -15px;
  border-color: rgba(223, 196, 150, 0.65);
}

.touch-ripple-layer {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 9998;
}

.touch-ripple {
  position: fixed;
  width: 12px;
  height: 12px;
  margin-left: -6px;
  margin-top: -6px;
  border-radius: 50%;
  border: 1px solid rgba(223, 196, 150, 0.52);
  background: radial-gradient(circle, rgba(214, 170, 184, 0.28) 0%, rgba(223, 196, 150, 0) 70%);
  animation: touch-watercolor 0.82s cubic-bezier(0.22, 1, 0.36, 1) forwards;
}

@keyframes touch-watercolor {
  0% {
    transform: scale(0.4);
    opacity: 0.85;
  }
  100% {
    transform: scale(5.4);
    opacity: 0;
  }
}
</style>
