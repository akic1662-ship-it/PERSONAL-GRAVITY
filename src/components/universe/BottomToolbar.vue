<script setup lang="ts">
import type { VisualLayersConfig } from '../../types/universe'

defineProps<{
  isRunning: boolean
  layers: VisualLayersConfig
}>()

const emit = defineEmits<{
  (e: 'toggle-play'): void
  (e: 'toggle-trails'): void
  (e: 'toggle-field'): void
  (e: 'toggle-labels'): void
  (e: 'reset-view'): void
}>()
</script>

<template>
  <nav id="bottom-toolbar" class="toolbar" aria-label="Universe observation controls">
    <div class="toolbar-group">
      <button
        id="btn-play-pause"
        type="button"
        class="tool-btn primary"
        :class="{ active: !isRunning }"
        title="Play / Pause autonomous motion (Space)"
        @click="emit('toggle-play')"
      >
        <svg v-if="isRunning" width="11" height="11" viewBox="0 0 12 12" fill="none">
          <rect x="2.2" y="1.8" width="2.5" height="8.4" fill="currentColor" />
          <rect x="7.3" y="1.8" width="2.5" height="8.4" fill="currentColor" />
        </svg>
        <svg v-else width="11" height="11" viewBox="0 0 12 12" fill="none">
          <path d="M3 1.8L10.2 6L3 10.2V1.8Z" fill="currentColor" />
        </svg>
        <span>{{ isRunning ? 'PAUSE' : 'PLAY' }}</span>
      </button>
    </div>

    <span class="divider" aria-hidden="true" />

    <div class="toolbar-group">
      <button
        id="btn-toggle-trails"
        type="button"
        class="tool-btn toggle"
        :class="{ active: layers.showTrails }"
        :aria-pressed="layers.showTrails"
        title="Toggle orbital trails (T)"
        @click="emit('toggle-trails')"
      >
        <span class="led" />
        <span>TRAILS</span>
      </button>

      <button
        id="btn-toggle-field"
        type="button"
        class="tool-btn toggle"
        :class="{ active: layers.showField }"
        :aria-pressed="layers.showField"
        title="Toggle gravitational field visualization (F)"
        @click="emit('toggle-field')"
      >
        <span class="led" />
        <span>FIELD</span>
      </button>

      <button
        id="btn-toggle-labels"
        type="button"
        class="tool-btn toggle"
        :class="{ active: layers.showLabels }"
        :aria-pressed="layers.showLabels"
        title="Toggle celestial body labels (L)"
        @click="emit('toggle-labels')"
      >
        <span class="led" />
        <span>LABELS</span>
      </button>
    </div>

    <span class="divider" aria-hidden="true" />

    <div class="toolbar-group">
      <button
        id="btn-reset-view"
        type="button"
        class="tool-btn accent"
        title="Restore default camera view (R)"
        @click="emit('reset-view')"
      >
        <span>RESET VIEW</span>
      </button>
    </div>
  </nav>
</template>

<style scoped>
.toolbar {
  position: fixed;
  left: 50%;
  bottom: 22px;
  transform: translateX(-50%);
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 5px 6px;
  background: var(--surface-glass);
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
  border: 1px solid var(--hairline);
  border-radius: var(--radius-pill);
  z-index: 30;
  pointer-events: auto;
  max-width: calc(100vw - 24px);
}

.toolbar-group {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}

.divider {
  width: 1px;
  height: 16px;
  margin: 0 4px;
  background: var(--hairline);
  flex-shrink: 0;
}

.tool-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 32px;
  padding: 0 12px;
  background: transparent;
  border: 1px solid transparent;
  border-radius: var(--radius-pill);
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 400;
  letter-spacing: 0.12em;
  color: var(--ink-secondary);
  white-space: nowrap;
  cursor: pointer;
  transition:
    background-color 160ms var(--ease-instrument),
    color 160ms var(--ease-instrument),
    border-color 160ms var(--ease-instrument);
}

.tool-btn:hover {
  background: var(--surface-hover);
  color: var(--ink-primary);
}

.tool-btn:active {
  transform: scale(0.98);
}

.tool-btn.primary {
  color: var(--ink-primary);
  min-width: 78px;
}

.tool-btn.toggle.active {
  background: var(--surface-active);
  color: var(--ink-primary);
  border-color: rgba(234, 231, 224, 0.14);
}

.tool-btn.accent {
  color: var(--ink-primary);
  background: rgba(234, 231, 224, 0.06);
  border-color: var(--hairline);
}

.tool-btn.accent:hover {
  background: rgba(234, 231, 224, 0.14);
  border-color: var(--hairline-strong);
}

.led {
  width: 4.5px;
  height: 4.5px;
  border-radius: 50%;
  background: var(--ink-muted);
  transition: background-color 180ms var(--ease-instrument), box-shadow 180ms var(--ease-instrument);
}

.tool-btn.toggle.active .led {
  background: var(--ink-primary);
  box-shadow: 0 0 6px rgba(234, 231, 224, 0.65);
}

@media (max-width: 720px) {
  .toolbar {
    bottom: calc(10px + env(safe-area-inset-bottom));
    width: max-content;
    flex-wrap: wrap;
    justify-content: center;
    padding: 4px 5px;
    gap: 2px;
    max-width: calc(100vw - 16px);
  }

  .divider {
    margin: 0 2px;
    height: 13px;
  }

  .tool-btn {
    height: 44px;
    padding-inline: clamp(4px, 1.5vw, 8px);
    font-size: 9px;
    letter-spacing: 0.06em;
    gap: 4px;
  }

  .tool-btn.primary {
    min-width: 48px;
  }

  .led {
    width: 3.5px;
    height: 3.5px;
  }
}
</style>
