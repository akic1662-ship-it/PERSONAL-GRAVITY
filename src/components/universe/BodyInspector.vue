<script setup lang="ts">
import { computed } from 'vue'
import { CELESTIAL_BODY_MAP } from '../../data/celestialBodies'
import { GRAVITY_DEFINITIONS } from '../../data/gravityDefinitions'
import { PULL_FOR_BODY } from '../../data/assetSlots'
import type { BodyTelemetryItem } from '../../types/universe'

const props = defineProps<{
  body: BodyTelemetryItem | null
  gravityScore?: number | null
  interpretation?: string
  modernGravity?: boolean
}>()

const emit = defineEmits<{
  (e: 'close'): void
}>()

const stateLabels: Record<BodyTelemetryItem['influenceState'], { en: string; zh: string }> = {
  ANCHOR: { en: 'PRIMARY ANCHOR', zh: '核心引力锚点' },
  COUPLED: { en: 'COUPLED RESONANCE', zh: '双体/多体耦合' },
  ORBITING: { en: 'BOUND ORBIT', zh: '稳定环绕态' },
  PERTURBED: { en: 'PERTURBED FIELD', zh: '强摄动交汇区' },
  DRIFTING: { en: 'OUTER DRIFT', zh: '外缘低引力漂移' },
}

const currentStateLabel = computed(() => {
  if (!props.body) return null
  return stateLabels[props.body.influenceState]
})

const dominantAttractorLabel = computed(() => {
  if (!props.body?.dominantAttractorId) return null
  const id = props.body.dominantAttractorId
  if (props.modernGravity) {
    const pull = PULL_FOR_BODY[id]
    return `${GRAVITY_DEFINITIONS[pull].nameZh} (${pull})`
  }
  const cfg = CELESTIAL_BODY_MAP[id]
  return `${cfg.nameZh} (${cfg.displayCode})`
})

const influencePercent = computed(() => {
  if (!props.body) return 0
  return Math.round(props.body.influence * 100)
})
</script>

<template>
  <Transition name="obs-fade">
    <aside
      v-if="body"
      id="body-inspector"
      class="inspector-card"
      aria-label="天体引力观测卡片"
    >
      <header class="inspector-head">
        <div class="identity">
          <span class="body-dot" :style="{ backgroundColor: body.color }" />
          <div class="titles">
            <div class="title-row">
              <h2 class="body-zh-primary">{{ body.nameZh }}</h2>
              <span class="body-code">{{ body.displayCode }}</span>
            </div>
            <p class="body-en-aux">{{ body.nameEn }}</p>
          </div>
        </div>
        <button
          id="btn-close-inspector"
          type="button"
          class="close-btn"
          title="关闭观测卡片 (Esc)"
          aria-label="关闭观测卡片"
          @click="emit('close')"
        >
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
            <path d="M2 2L10 10M10 2L2 10" stroke="currentColor" stroke-width="1.2" />
          </svg>
        </button>
      </header>

      <p v-if="gravityScore != null" class="metric-label">引力分数 · {{ gravityScore.toFixed(1) }}%</p>
      <p class="meaning-text">{{ body.meaning }}</p>
      <p v-if="interpretation && interpretation !== body.meaning" class="meaning-text">{{ interpretation }}</p>

      <div class="telemetry-grid">
        <div class="metric">
          <span class="metric-label">质量 · MASS</span>
          <span class="metric-value">{{ body.mass.toFixed(1) }}</span>
        </div>
        <div class="metric">
          <span class="metric-label">速度 · VEL</span>
          <span class="metric-value">{{ body.speed.toFixed(1) }}</span>
        </div>
        <div class="metric">
          <span class="metric-label">坐标 X</span>
          <span class="metric-value">{{ body.position.x.toFixed(0) }}</span>
        </div>
        <div class="metric">
          <span class="metric-label">坐标 Y</span>
          <span class="metric-value">{{ body.position.y.toFixed(0) }}</span>
        </div>
      </div>

      <div class="influence-block">
        <div class="influence-head">
          <span class="metric-label">引力影响 · INFLUENCE</span>
          <span class="influence-pct">{{ influencePercent }}%</span>
        </div>
        <div class="influence-bar">
          <div
            class="influence-fill"
            :style="{ width: `${influencePercent}%`, backgroundColor: body.color }"
          />
        </div>
        <div v-if="currentStateLabel" class="state-row">
          <span class="state-zh">{{ currentStateLabel.zh }}</span>
          <span class="state-en">{{ currentStateLabel.en }}</span>
        </div>
        <div v-if="dominantAttractorLabel" class="attractor-row">
          <span>主牵引源</span>
          <span class="mono-accent">
            {{ dominantAttractorLabel }} · |a| {{ body.netPull.toFixed(1) }}
          </span>
        </div>
      </div>
    </aside>
  </Transition>
</template>

<style scoped>
.inspector-card {
  position: fixed;
  top: calc(var(--nav-height) + 64px);
  left: var(--gutter-x);
  width: 292px;
  padding: 18px 18px 16px;
  background: rgba(13, 16, 23, 0.9);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  border: 1px solid var(--hairline);
  border-radius: var(--radius-xs);
  z-index: 22;
  pointer-events: auto;
}

.inspector-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  padding-bottom: 11px;
  border-bottom: 1px solid var(--hairline-subtle);
}

.identity {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.body-dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  margin-top: 6px;
  flex-shrink: 0;
  box-shadow: 0 0 10px rgba(234, 231, 224, 0.25);
}

.title-row {
  display: flex;
  align-items: baseline;
  gap: 8px;
}

.body-zh-primary {
  font-family: var(--font-body);
  font-size: 16px;
  font-weight: 500;
  letter-spacing: 0.06em;
  color: var(--ink-primary);
  line-height: 1.25;
}

.body-code {
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 500;
  letter-spacing: 0.12em;
  color: var(--ink-accent);
  opacity: 0.85;
}

.body-en-aux {
  margin-top: 2px;
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.12em;
  color: var(--ink-muted);
}

.body-zh {
  margin-top: 3px;
  font-family: var(--font-zh);
  font-size: 11.5px;
  font-weight: 400;
  color: var(--ink-secondary);
  letter-spacing: 0.04em;
}

.close-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  background: transparent;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  color: var(--ink-muted);
  cursor: pointer;
  transition: color 140ms var(--ease-instrument), border-color 140ms var(--ease-instrument);
}

.close-btn:hover {
  color: var(--ink-primary);
  border-color: var(--hairline);
}

.meaning-text {
  margin-top: 10px;
  font-family: var(--font-zh);
  font-size: 11.5px;
  line-height: 1.55;
  color: var(--ink-primary);
  opacity: 0.86;
}

.meaning-en {
  margin-top: 5px;
  font-family: var(--font-mono);
  font-size: 9.5px;
  line-height: 1.45;
  color: var(--ink-muted);
}

.telemetry-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px 14px;
  margin-top: 13px;
  padding-top: 11px;
  border-top: 1px solid var(--hairline-subtle);
}

.metric {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.metric-label {
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.14em;
  color: var(--ink-muted);
}

.metric-value {
  font-family: var(--font-mono);
  font-size: 13px;
  font-weight: 400;
  color: var(--ink-primary);
  font-variant-numeric: tabular-nums;
}

.influence-block {
  margin-top: 13px;
  padding-top: 11px;
  border-top: 1px solid var(--hairline-subtle);
}

.influence-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.influence-pct {
  font-family: var(--font-mono);
  font-size: 10px;
  color: var(--ink-secondary);
  font-variant-numeric: tabular-nums;
}

.influence-bar {
  margin-top: 6px;
  height: 2px;
  width: 100%;
  background: rgba(234, 231, 224, 0.1);
  overflow: hidden;
}

.influence-fill {
  height: 100%;
  transition: width 180ms linear;
}

.state-row {
  margin-top: 7px;
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.state-en {
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.08em;
  color: var(--ink-primary);
}

.state-zh {
  font-family: var(--font-zh);
  font-size: 10.5px;
  color: var(--ink-muted);
}

.attractor-row {
  margin-top: 5px;
  display: flex;
  justify-content: space-between;
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.08em;
  color: var(--ink-muted);
}

.mono-accent {
  color: var(--ink-secondary);
}

@media (max-width: 720px) {
  .inspector-card {
    top: auto;
    left: 12px;
    right: 12px;
    bottom: 72px;
    width: auto;
    max-height: 42dvh;
    overflow-y: auto;
    padding: 13px 14px 12px;
    background: var(--surface-glass-strong);
  }

  .meaning-text {
    margin-top: 7px;
  }

  .telemetry-grid {
    grid-template-columns: repeat(4, 1fr);
    gap: 8px;
    margin-top: 10px;
    padding-top: 9px;
  }
}
</style>
