<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref, watch } from 'vue'
import type { Connection, Invitation } from '../../engine/profile/pairing'
import { drawPairUniverse } from '../../engine/rendering/pairUniverse'

const props = defineProps<{
  invitation: Invitation
  connection: Connection
  preview?: boolean
  names?: readonly [string, string]
}>()

const canvas = ref<HTMLCanvasElement | null>(null)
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
    draw(performance.now())
  }
}

function draw(now = 0) {
  const el = canvas.value
  const ctx = el?.getContext('2d')
  if (el && ctx) {
    drawPairUniverse(ctx, el.width, el.height, props.invitation, props.connection, now / 1000, {
      preview: props.preview,
      names: props.names,
    })
  }
}

function animate(now: number) {
  draw(now)
  frame = requestAnimationFrame(animate)
}

onMounted(() => {
  fitStage()
  if (!props.preview && canvas.value?.parentElement) {
    resizeObserver = new ResizeObserver(fitStage)
    resizeObserver.observe(canvas.value.parentElement)
  }
  if (props.preview || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    draw(1400)
  } else {
    frame = requestAnimationFrame(animate)
  }
})

watch(
  () => [props.connection, props.names] as const,
  () => draw(1400),
)

onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  resizeObserver?.disconnect()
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
