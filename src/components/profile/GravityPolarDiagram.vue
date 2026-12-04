<script setup lang="ts">
import { computed, ref } from 'vue'
import type { CelestialBodyId } from '../../types/universe'

export interface PolarGravityAxis {
  id: string
  bodyId: CelestialBodyId
  nameZh: string
  score: number
  color: string
  markers?: string[]
}

const props = defineProps<{
  axes: readonly PolarGravityAxis[]
  selectedBodyId: CelestialBodyId | null
}>()

const emit = defineEmits<{
  (e: 'select', bodyId: CelestialBodyId): void
}>()

const hoveredId = ref<CelestialBodyId | null>(null)

const CX = 150
const CY = 146
const MAX_R = 88
const RINGS = [0.33, 0.66, 1] as const

const maxScore = computed(() => {
  const peak = Math.max(...props.axes.map((a) => a.score), 30)
  return Math.max(35, Math.ceil(peak / 10) * 10)
})

const computedNodes = computed(() => {
  const count = props.axes.length || 7
  return props.axes.map((axis, index) => {
    const angle = (index / count) * Math.PI * 2 - Math.PI / 2
    const ratio = Math.max(0.12, Math.min(1, axis.score / maxScore.value))
    const r = ratio * MAX_R
    const labelR = MAX_R + 25
    const cos = Math.cos(angle)
    const sin = Math.sin(angle)
    return {
      ...axis,
      angle,
      x: CX + cos * r,
      y: CY + sin * r,
      axisX: CX + cos * MAX_R,
      axisY: CY + sin * MAX_R,
      labelX: CX + cos * labelR,
      labelY: CY + sin * labelR,
      textAnchor: Math.abs(cos) < 0.22 ? 'middle' : cos > 0 ? 'start' : 'end',
      isSelected: props.selectedBodyId === axis.bodyId,
      isHovered: hoveredId.value === axis.bodyId,
    }
  })
})

const polygonPoints = computed(() =>
  computedNodes.value.map((n) => `${n.x.toFixed(1)},${n.y.toFixed(1)}`).join(' '),
)

const activeReadout = computed(() => {
  const targetId = hoveredId.value ?? props.selectedBodyId
  if (!targetId) return null
  return computedNodes.value.find((n) => n.bodyId === targetId) ?? null
})

function onKeyActivate(e: KeyboardEvent, bodyId: CelestialBodyId): void {
  if (e.code === 'Enter' || e.code === 'Space') {
    e.preventDefault()
    emit('select', bodyId)
  }
}
</script>

<template>
  <figure class="polar-diagram" aria-label="七维引力星历极坐标图">
    <svg viewBox="0 0 300 294" class="polar-svg" role="group" aria-label="点击任意顶点在宇宙画布中定位该天体">
      <!-- Precision concentric reference rings (zero shadows, editorial hairlines) -->
      <circle
        v-for="ring in RINGS"
        :key="ring"
        :cx="CX"
        :cy="CY"
        :r="MAX_R * ring"
        class="ref-ring"
        :class="{ outer: ring === 1 }"
      />

      <!-- Radial astrometry axes -->
      <line
        v-for="node in computedNodes"
        :key="`spoke-${node.id}`"
        :x1="CX"
        :y1="CY"
        :x2="node.axisX"
        :y2="node.axisY"
        class="ref-spoke"
        :class="{ active: node.isSelected || node.isHovered }"
      />

      <!-- Gravity Distribution Envelope Polygon -->
      <polygon :points="polygonPoints" class="gravity-area" />
      <polygon :points="polygonPoints" class="gravity-stroke" />

      <!-- Center origin diamond -->
      <rect
        :x="CX - 2.5"
        :y="CY - 2.5"
        width="5"
        height="5"
        :transform="`rotate(45 ${CX} ${CY})`"
        class="origin-diamond"
      />

      <!-- Interactive 7-Gravity Vertices -->
      <g
        v-for="node in computedNodes"
        :key="node.id"
        class="polar-vertex"
        :class="{ selected: node.isSelected, hovered: node.isHovered }"
        role="button"
        tabindex="0"
        :aria-label="`${node.nameZh} (${node.id}) ${node.score.toFixed(1)}% · 点击定位天体`"
        :aria-pressed="node.isSelected"
        @click="emit('select', node.bodyId)"
        @keydown="onKeyActivate($event, node.bodyId)"
        @mouseenter="hoveredId = node.bodyId"
        @mouseleave="hoveredId = null"
      >
        <!-- Invisible generous 26px hit area for touch/pointer precision -->
        <circle :cx="node.x" :cy="node.y" r="14" class="vertex-hit" />

        <!-- Outer selection / hover halo -->
        <circle
          :cx="node.x"
          :cy="node.y"
          :r="node.isSelected ? 8.5 : node.isHovered ? 7 : 5"
          :stroke="node.color"
          class="vertex-halo"
        />

        <!-- Identity-colored core vertex -->
        <circle
          :cx="node.x"
          :cy="node.y"
          :r="node.isSelected ? 4 : 3.2"
          :fill="node.color"
          class="vertex-dot"
        />

        <!-- Crisp axis label -->
        <text
          :x="node.labelX"
          :y="node.labelY"
          :text-anchor="node.textAnchor"
          dominant-baseline="middle"
          class="vertex-label"
          :class="{ active: node.isSelected || node.isHovered }"
        >
          {{ node.nameZh }}
        </text>
        <text
          :x="node.labelX"
          :y="node.labelY + 12"
          :text-anchor="node.textAnchor"
          dominant-baseline="middle"
          class="vertex-sub"
          :fill="node.isSelected || node.isHovered ? node.color : undefined"
        >
          {{ node.score.toFixed(0) }}%{{ node.markers?.length ? ` ${node.markers.join('')}` : '' }}
        </text>
      </g>
    </svg>

    <!-- Quiet Live Interactive Readout Footer -->
    <figcaption class="polar-caption">
      <template v-if="activeReadout">
        <span class="cap-dot" :style="{ backgroundColor: activeReadout.color }" />
        <span class="cap-name">{{ activeReadout.nameZh }}</span>
        <span class="cap-mono">{{ activeReadout.id }} · {{ activeReadout.score.toFixed(1) }}%</span>
      </template>
      <template v-else>
        <span class="cap-hint">点击任意星标顶点，联动左侧宇宙焦点</span>
      </template>
    </figcaption>
  </figure>
</template>

<style scoped>
.polar-diagram {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 12px 6px 10px;
  border-top: 1px solid var(--hairline-subtle);
  border-bottom: 1px solid var(--hairline-subtle);
  background: rgba(8, 10, 15, 0.42);
}

.polar-svg {
  width: 100%;
  max-width: 300px;
  height: auto;
  overflow: visible;
}

.ref-ring,
.ref-spoke,
.gravity-area,
.gravity-stroke,
.origin-diamond {
  pointer-events: none;
}

.ref-ring {
  fill: none;
  stroke: rgba(217, 220, 226, 0.08);
  stroke-width: 0.75;
}

.ref-ring.outer {
  stroke: rgba(217, 220, 226, 0.14);
  stroke-dasharray: 2 5;
}

.ref-spoke {
  stroke: rgba(217, 220, 226, 0.08);
  stroke-width: 0.7;
  transition: stroke 180ms ease-out;
}

.ref-spoke.active {
  stroke: rgba(197, 169, 135, 0.42);
}

.gravity-area {
  fill: rgba(197, 169, 135, 0.09);
  transition: opacity 220ms ease-out;
}

.gravity-stroke {
  fill: none;
  stroke: rgba(197, 169, 135, 0.68);
  stroke-width: 1.1;
  stroke-linejoin: round;
}

.origin-diamond {
  fill: var(--bg-void);
  stroke: rgba(217, 220, 226, 0.35);
  stroke-width: 0.85;
}

.polar-vertex {
  cursor: pointer;
  outline: none;
}

.polar-vertex:focus-visible .vertex-halo {
  stroke-width: 1.8;
  opacity: 1;
}

.vertex-hit {
  fill: transparent;
}

.vertex-halo {
  fill: none;
  stroke-width: 0.9;
  opacity: 0.28;
  transition: opacity 180ms ease-out, stroke-width 180ms ease-out;
}

.polar-vertex.selected .vertex-halo,
.polar-vertex.hovered .vertex-halo {
  opacity: 0.92;
  stroke-width: 1.2;
}

.vertex-label {
  font-family: var(--font-body);
  font-size: 9.5px;
  fill: var(--ink-secondary);
  transition: fill 160ms ease-out;
}

.vertex-label.active {
  fill: var(--ink-primary);
  font-weight: 500;
}

.vertex-sub {
  font-family: var(--font-mono);
  font-size: 8px;
  fill: var(--ink-muted);
  font-variant-numeric: tabular-nums;
}

.polar-caption {
  min-height: 20px;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 11px;
  color: var(--ink-secondary);
}

.cap-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
}

.cap-name {
  font-family: var(--font-body);
  color: var(--ink-primary);
}

.cap-mono {
  font-family: var(--font-mono);
  font-size: 10px;
  color: var(--ink-accent);
  font-variant-numeric: tabular-nums;
}

.cap-hint {
  font-family: var(--font-body);
  font-size: 11px;
  color: var(--ink-muted);
}
</style>
