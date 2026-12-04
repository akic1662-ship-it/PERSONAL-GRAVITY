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

onBeforeUnmount(() => cancelAnimationFrame(frame))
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
