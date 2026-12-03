<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { UniverseSimulation } from '../../engine/UniverseSimulation'
import type { SimulationParams, SimulationTelemetry, VisualLayersConfig } from '../../types/universe'

const props = defineProps<{
  initialParams?: Partial<SimulationParams>
  initialLayers?: Partial<VisualLayersConfig>
}>()

const emit = defineEmits<{
  (e: 'ready', sim: UniverseSimulation): void
  (e: 'telemetry', payload: SimulationTelemetry): void
}>()

const containerRef = ref<HTMLDivElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)
let simulation: UniverseSimulation | null = null

onMounted(() => {
  const canvas = canvasRef.value
  if (!canvas) return

  simulation = new UniverseSimulation(
    canvas,
    containerRef.value,
    props.initialParams,
    props.initialLayers,
  )
  simulation.setTelemetryListener((telemetry) => {
    emit('telemetry', telemetry)
  })
  emit('ready', simulation)
})

onBeforeUnmount(() => {
  if (simulation) {
    simulation.destroy()
    simulation = null
  }
})
</script>

<template>
  <div ref="containerRef" class="universe-stage">
    <canvas
      ref="canvasRef"
      id="universe-canvas"
      class="universe-canvas"
      aria-label="Personal Gravity autonomous gravitational simulation canvas"
    />
  </div>
</template>

<style scoped>
.universe-stage {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  background-color: var(--bg-void);
}

.universe-canvas {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
  touch-action: none;
  pointer-events: auto;
  z-index: 1;
  background-color: transparent;
}
</style>
