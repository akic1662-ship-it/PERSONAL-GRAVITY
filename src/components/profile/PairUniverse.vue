<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref, watch } from 'vue'
import type { Connection, Invitation } from '../../engine/profile/pairing'
import { drawPairUniverse } from '../../engine/rendering/pairUniverse'
const props = defineProps<{ invitation: Invitation; connection: Connection; preview?: boolean }>()
const canvas = ref<HTMLCanvasElement | null>(null)
let frame = 0

function draw(now = 0) {
  const el = canvas.value
  const ctx = el?.getContext('2d')
  if (el && ctx) drawPairUniverse(ctx, el.width, el.height, props.invitation, props.connection, now / 1000)
}
function animate(now: number) {
  draw(now)
  frame = requestAnimationFrame(animate)
}
onMounted(() => {
  if (props.preview || matchMedia('(prefers-reduced-motion: reduce)').matches) draw()
  else frame = requestAnimationFrame(animate)
})
watch(() => props.connection, () => draw())
onBeforeUnmount(() => cancelAnimationFrame(frame))
</script>

<template>
  <canvas ref="canvas" :width="preview ? 320 : 900" :height="preview ? 145 : 500"
    class="pair-universe" role="img" aria-label="双人宇宙，两组天体轨道与交会线" />
</template>

<style scoped>
.pair-universe { display: block; width: 100%; height: auto; border: 1px solid var(--hairline); border-radius: var(--radius-sm); }
</style>
