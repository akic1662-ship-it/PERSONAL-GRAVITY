<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref, watch } from 'vue'
import type { Connection, Invitation } from '../../engine/profile/pairing'
import { PAIR_REVEAL, pairRevealFrame } from '../../engine/motion/pairMotion'
import { drawPairUniverse } from '../../engine/rendering/pairUniverse'

const props = defineProps<{
  invitation: Invitation
  connection: Connection
  preview?: boolean
  names?: readonly [string, string]
}>()

const emit = defineEmits<{ (e: 'revealed'): void }>()
const canvas = ref<HTMLCanvasElement | null>(null)
let visualTime = 0
let lastFrame: number | undefined
let revealed = false
let inView = true
let visibilityObserver: IntersectionObserver | undefined
let motionPreference: MediaQueryList | undefined
let frame = 0
let resizeObserver: ResizeObserver | undefined

function fitStage() {
  const el = canvas.value
  const stage = el?.parentElement
  if (!el || !stage || props.preview) return
  const mobile = window.matchMedia('(max-width: 767px)').matches
  const bounds = el.getBoundingClientRect()
  const density = Math.min(window.devicePixelRatio || 1, 2)
  const width = mobile ? Math.max(1, Math.round(bounds.width * density)) : 1200
  const height = mobile ? Math.max(1, Math.round(bounds.height * density)) : 620
  if (el.width !== width || el.height !== height) {
    el.width = width
    el.height = height
    draw()
  }
}

function draw() {
  const el = canvas.value
  const ctx = el?.getContext('2d')
  if (!el || !ctx) return
  const immediate = props.preview || Boolean(motionPreference?.matches)
  const reveal = pairRevealFrame(visualTime, immediate)
  drawPairUniverse(ctx, el.width, el.height, props.invitation, props.connection,
    immediate ? 1.4 : visualTime, {
      preview: props.preview, names: props.names, reveal,
    })
  if (reveal.ready && !revealed) {
    revealed = true
    emit('revealed')
  }
}

function animate(now: number) {
  if (lastFrame !== undefined) visualTime += Math.min(0.05, Math.max(0, (now - lastFrame) / 1000))
  lastFrame = now
  draw()
  if (revealed && !inView) {
    lastFrame = undefined
    return
  }
  frame = requestAnimationFrame(animate)
}

function syncPlayback() {
  cancelAnimationFrame(frame)
  lastFrame = undefined
  if (props.preview || motionPreference?.matches) {
    visualTime = Math.max(visualTime, PAIR_REVEAL.completeAt + PAIR_REVEAL.holdSeconds)
    draw()
  } else if (!document.hidden && (inView || !revealed)) {
    frame = requestAnimationFrame(animate)
  }
}

onMounted(() => {
  motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)')
  fitStage()
  if (!props.preview && canvas.value?.parentElement) {
    resizeObserver = new ResizeObserver(fitStage)
    resizeObserver.observe(canvas.value.parentElement)
    visibilityObserver = new IntersectionObserver(([entry]) => {
      inView = Boolean(entry?.isIntersecting)
      syncPlayback()
    })
    visibilityObserver.observe(canvas.value)
    document.addEventListener('visibilitychange', syncPlayback)
    motionPreference.addEventListener('change', syncPlayback)
  }
  syncPlayback()
})

// Editing names redraws the current instant; it never jumps the orbit clock.
watch(() => [props.connection, props.names] as const, () => draw())

onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  resizeObserver?.disconnect()
  visibilityObserver?.disconnect()
  document.removeEventListener('visibilitychange', syncPlayback)
  motionPreference?.removeEventListener('change', syncPlayback)
})
</script>

<template>
  <canvas
    ref="canvas"
    :width="preview ? 480 : 1200"
    :height="preview ? 270 : 620"
    class="pair-universe"
    :class="{ 'is-preview': preview }"
    role="img"
    aria-label="双人引力宇宙，两组天体轨道与引力交会流场"
  />
</template>

<style scoped>
.pair-universe {
  display: block;
  width: 100%;
  height: auto;
  background: var(--bg-void);
}

.pair-universe.is-preview {
  aspect-ratio: 16 / 9;
  object-fit: cover;
}
</style>
