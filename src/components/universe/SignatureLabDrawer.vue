<script setup lang="ts">
import { GRAVITY_DEFINITIONS } from '../../data/gravityDefinitions'
import { ref, watch } from 'vue'
import { CELESTIAL_BODY_CONFIGS } from '../../data/celestialBodies'
import { COSMIC_SIGNATURES, DEFAULT_DIMENSION_SCORES } from '../../data/cosmicSignatures'
import type {
  CelestialBodyId,
  CosmicSignatureId,
  DimensionScores,
  SignatureConfig,
} from '../../types/universe'

const props = defineProps<{
  open: boolean
  activeSignature: CosmicSignatureId
  signatureConfig: SignatureConfig
  dimensionScores: DimensionScores
  seed: string
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'select-signature', id: CosmicSignatureId): void
  (e: 'update-scores', scores: DimensionScores): void
  (e: 'apply-seed', seed: string): void
  (e: 'random-seed'): void
  (e: 'regenerate'): void
}>()

const seedDraft = ref(props.seed)

watch(
  () => props.seed,
  (next) => {
    seedDraft.value = next
  },
)

interface ScorePreset {
  id: string
  label: string
  scores: DimensionScores
}

const SCORE_PRESETS: readonly ScorePreset[] = [
  {
    id: 'default',
    label: '默认分布',
    scores: { ...DEFAULT_DIMENSION_SCORES },
  },
  {
    id: 'meaning-peak',
    label: `${GRAVITY_DEFINITIONS.CT.nameZh}主峰`,
    scores: { AU: 52, CO: 60, CR: 55, AC: 48, SE: 64, EX: 58, ME: 98 },
  },
  {
    id: 'creation-peak',
    label: `${GRAVITY_DEFINITIONS.MA.nameZh}主峰`,
    scores: { AU: 68, CO: 54, CR: 99, AC: 62, SE: 44, EX: 86, ME: 58 },
  },
  {
    id: 'binary-twin',
    label: `${GRAVITY_DEFINITIONS.CO.nameZh} × ${GRAVITY_DEFINITIONS.EX.nameZh}双核`,
    scores: { AU: 56, CO: 94, CR: 52, AC: 49, SE: 54, EX: 91, ME: 60 },
  },
]

function onScoreInput(id: CelestialBodyId, event: Event): void {
  const input = event.target as HTMLInputElement
  const numeric = Math.max(0, Math.min(100, Math.round(Number(input.value))))
  emit('update-scores', {
    ...props.dimensionScores,
    [id]: numeric,
  })
}

function applyPreset(preset: ScorePreset): void {
  emit('update-scores', { ...preset.scores })
}

function submitSeed(): void {
  const cleaned = seedDraft.value.trim()
  if (!cleaned) {
    seedDraft.value = props.seed
    return
  }
  emit('apply-seed', cleaned)
}
</script>

<template>
  <Transition name="lab-slide">
    <aside
      v-if="open"
      id="signature-lab-drawer"
      class="lab-drawer"
      aria-label="Cosmic Signature Preview Lab"
    >
      <header class="lab-header">
        <div class="lab-title-group">
          <span class="lab-kicker">M2 · DEVELOPER PREVIEW</span>
          <h2 class="lab-title">SIGNATURE LAB</h2>
        </div>
        <button
          id="btn-close-lab"
          type="button"
          class="lab-close-btn"
          title="Close Signature Lab"
          aria-label="Close Signature Lab"
          @click="emit('close')"
        >
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
            <path d="M2 2L10 10M10 2L2 10" stroke="currentColor" stroke-width="1.2" />
          </svg>
        </button>
      </header>

      <div class="lab-scroll">
        <!-- Section 1: 8 Cosmic Signatures -->
        <section class="lab-section">
          <div class="section-head">
            <span class="section-label">01 · COSMIC SIGNATURES</span>
            <span class="section-meta">8 TOPOLOGIES</span>
          </div>
          <div class="signature-grid">
            <button
              v-for="sig in COSMIC_SIGNATURES"
              :key="sig.id"
              :id="`sig-btn-${sig.id}`"
              type="button"
              class="signature-card"
              :class="{ active: sig.id === activeSignature }"
              :aria-pressed="sig.id === activeSignature"
              @click="emit('select-signature', sig.id)"
            >
              <div class="sig-card-top">
                <span class="sig-index">{{ sig.index }}</span>
                <span class="sig-bodies">{{ sig.bodyCount }}B</span>
              </div>
              <span class="sig-name-en">{{ sig.nameEn }}</span>
              <span class="sig-name-zh">{{ sig.nameZh }}</span>
            </button>
          </div>
          <p class="sig-summary">{{ signatureConfig.summary }}</p>
        </section>

        <!-- Section 2: Seed & Deterministic Reproducibility -->
        <section class="lab-section">
          <div class="section-head">
            <span class="section-label">02 · SEED & REPRODUCIBILITY</span>
          </div>
          <form class="seed-row" @submit.prevent="submitSeed">
            <input
              id="lab-seed-input"
              v-model="seedDraft"
              type="text"
              class="seed-input"
              maxlength="24"
              spellcheck="false"
              autocomplete="off"
              aria-label="Universe generation seed"
            />
            <button id="lab-seed-apply" type="submit" class="lab-btn">APPLY</button>
            <button
              id="lab-seed-random"
              type="button"
              class="lab-btn"
              title="Generate random catalog seed"
              @click="emit('random-seed')"
            >
              RAND
            </button>
            <button
              id="lab-seed-rerun"
              type="button"
              class="lab-btn accent"
              title="Deterministically rebuild current universe from T+0"
              @click="emit('regenerate')"
            >
              RE-RUN
            </button>
          </form>
        </section>

        <!-- Section 3: 7D Gravity Dimension Scores -->
        <section class="lab-section">
          <div class="section-head">
            <span class="section-label">03 · 7D GRAVITY SCORES</span>
            <span class="section-meta">0 – 100</span>
          </div>

          <div class="preset-row">
            <button
              v-for="preset in SCORE_PRESETS"
              :key="preset.id"
              :id="`score-preset-${preset.id}`"
              type="button"
              class="preset-chip"
              @click="applyPreset(preset)"
            >
              {{ preset.label }}
            </button>
          </div>

          <div class="scores-list">
            <div v-for="cfg in CELESTIAL_BODY_CONFIGS" :key="cfg.id" class="score-item" :title="cfg.meaning">
              <div class="score-label-row">
                <span class="score-id-group">
                  <span class="score-dot" :style="{ backgroundColor: cfg.color }" />
                  <span class="score-zh">{{ cfg.nameZh }}</span>
                  <span class="score-code">{{ cfg.displayCode }}</span>
                </span>
                <span class="score-num">{{ dimensionScores[cfg.id] }}</span>
              </div>
              <input
                :id="`score-slider-${cfg.id}`"
                type="range"
                class="obs-slider"
                min="0"
                max="100"
                step="1"
                :value="dimensionScores[cfg.id]"
                :aria-label="`${cfg.nameZh} (${cfg.displayCode}) 权重`"
                @input="onScoreInput(cfg.id, $event)"
              />
            </div>
          </div>
        </section>

        <!-- Section 4: Active Signature Preset Spec (Read-Only) -->
        <section class="lab-section">
          <div class="section-head">
            <span class="section-label">04 · ACTIVE PRESET SPEC</span>
            <span class="section-meta">READ-ONLY</span>
          </div>

          <dl class="spec-grid">
            <div class="spec-row">
              <dt>TOPOLOGY</dt>
              <dd>{{ signatureConfig.topology }}</dd>
            </div>
            <div class="spec-row">
              <dt>PRIMARIES / TOTAL</dt>
              <dd>{{ signatureConfig.primaryBodyCount }} / {{ signatureConfig.bodyCount }}</dd>
            </div>
            <div class="spec-row">
              <dt>MASS DISTRIBUTION</dt>
              <dd>
                {{ signatureConfig.massDistribution.label }} ({{ signatureConfig.massDistribution.minMass }}–{{ signatureConfig.massDistribution.maxMass }})
              </dd>
            </div>
            <div class="spec-row">
              <dt>ORBITAL STRUCTURE</dt>
              <dd>
                {{ signatureConfig.orbitalParameters.label }} · R {{ signatureConfig.orbitalParameters.minRadius }}–{{ signatureConfig.orbitalParameters.maxRadius }} · e {{ signatureConfig.orbitalParameters.eccentricityRange[0].toFixed(2) }}–{{ signatureConfig.orbitalParameters.eccentricityRange[1].toFixed(2) }}
              </dd>
            </div>
            <div class="spec-row">
              <dt>PARTICLE FIELD</dt>
              <dd>
                {{ signatureConfig.particleDistribution }} · dust ×{{ signatureConfig.dustDensity.toFixed(2) }}
              </dd>
            </div>
            <div class="spec-row">
              <dt>LENSING & FIELD</dt>
              <dd>
                lens ×{{ signatureConfig.lensingStrength.toFixed(2) }} · contour ×{{ signatureConfig.fieldParameters.contourEmphasis.toFixed(2) }} · stream ×{{ signatureConfig.fieldParameters.streamlineGain.toFixed(2) }}
              </dd>
            </div>
            <div class="spec-row">
              <dt>CAMERA FRAMING</dt>
              <dd>
                offset ({{ signatureConfig.cameraComposition.offsetX }}, {{ signatureConfig.cameraComposition.offsetY }}) · zoom ×{{ signatureConfig.cameraComposition.zoomMultiplier.toFixed(2) }}
              </dd>
            </div>
            <div class="spec-row">
              <dt>MOTION PROFILE</dt>
              <dd>
                G={{ signatureConfig.motionProfile.gravity }} · ε={{ signatureConfig.motionProfile.softening }} · speed ×{{ signatureConfig.motionProfile.simulationSpeed.toFixed(2) }} · trail {{ signatureConfig.motionProfile.trailLength }}
              </dd>
            </div>
            <div class="spec-row full">
              <dt>INITIAL POSITIONS</dt>
              <dd>{{ signatureConfig.initialPositions }}</dd>
            </div>
            <div class="spec-row full">
              <dt>INITIAL VELOCITIES</dt>
              <dd>{{ signatureConfig.initialVelocities }}</dd>
            </div>
          </dl>
        </section>
      </div>
    </aside>
  </Transition>
</template>

<style scoped>
.lab-drawer {
  position: fixed;
  top: 64px;
  right: 20px;
  bottom: 84px;
  width: 332px;
  max-width: calc(100vw - 28px);
  display: flex;
  flex-direction: column;
  background: var(--surface-glass-strong);
  backdrop-filter: blur(22px);
  -webkit-backdrop-filter: blur(22px);
  border: 1px solid var(--hairline);
  border-radius: var(--radius-md);
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.58);
  z-index: 30;
  pointer-events: auto;
  overflow: hidden;
}

.lab-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 13px 14px 11px;
  border-bottom: 1px solid var(--hairline-subtle);
  flex-shrink: 0;
}

.lab-title-group {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.lab-kicker {
  font-family: var(--font-mono);
  font-size: 8.5px;
  letter-spacing: 0.16em;
  color: var(--ink-accent);
}

.lab-title {
  font-size: 12px;
  font-weight: 500;
  letter-spacing: 0.18em;
  color: var(--ink-primary);
}

.lab-close-btn {
  width: 26px;
  height: 26px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: transparent;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  color: var(--ink-secondary);
  cursor: pointer;
  transition: color 140ms var(--ease-instrument), background-color 140ms var(--ease-instrument);
}

.lab-close-btn:hover {
  color: var(--ink-primary);
  background: var(--surface-hover);
}

.lab-scroll {
  flex: 1;
  overflow-y: auto;
  overscroll-behavior: contain;
  touch-action: pan-y;
  padding: 12px 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.lab-scroll::-webkit-scrollbar {
  width: 4px;
}

.lab-scroll::-webkit-scrollbar-thumb {
  background: rgba(234, 231, 224, 0.16);
  border-radius: 2px;
}

.lab-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.section-label {
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.14em;
  color: var(--ink-secondary);
}

.section-meta {
  font-family: var(--font-mono);
  font-size: 8.5px;
  letter-spacing: 0.1em;
  color: var(--ink-muted);
}

.signature-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}

.signature-card {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  padding: 8px 9px;
  text-align: left;
  background: rgba(234, 231, 224, 0.025);
  border: 1px solid var(--hairline-subtle);
  border-radius: var(--radius-sm);
  cursor: pointer;
  transition:
    border-color 150ms var(--ease-instrument),
    background-color 150ms var(--ease-instrument);
}

.signature-card:hover {
  background: var(--surface-hover);
  border-color: var(--hairline);
}

.signature-card.active {
  background: rgba(229, 185, 138, 0.1);
  border-color: rgba(229, 185, 138, 0.48);
}

.sig-card-top {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-family: var(--font-mono);
  font-size: 8.5px;
  color: var(--ink-muted);
}

.signature-card.active .sig-index {
  color: var(--ink-accent);
}

.sig-bodies {
  font-size: 8px;
  opacity: 0.72;
}

.sig-name-en {
  font-family: var(--font-mono);
  font-size: 9px;
  font-weight: 500;
  letter-spacing: 0.06em;
  color: var(--ink-primary);
  line-height: 1.25;
}

.sig-name-zh {
  font-family: var(--font-zh);
  font-size: 10px;
  color: var(--ink-secondary);
}

.sig-summary {
  font-family: var(--font-zh);
  font-size: 11px;
  line-height: 1.5;
  color: var(--ink-secondary);
  padding: 6px 8px;
  background: rgba(234, 231, 224, 0.025);
  border-left: 1.5px solid rgba(229, 185, 138, 0.45);
}

.seed-row {
  display: flex;
  align-items: center;
  gap: 5px;
}

.seed-input {
  flex: 1;
  min-width: 0;
  height: 28px;
  padding: 0 8px;
  background: rgba(6, 7, 10, 0.68);
  border: 1px solid var(--hairline);
  border-radius: var(--radius-sm);
  font-family: var(--font-mono);
  font-size: 10.5px;
  letter-spacing: 0.08em;
  color: var(--ink-primary);
  user-select: text;
  -webkit-user-select: text;
}

.seed-input:focus {
  outline: none;
  border-color: var(--ink-accent);
}

.lab-btn {
  height: 28px;
  padding: 0 8px;
  background: rgba(234, 231, 224, 0.04);
  border: 1px solid var(--hairline);
  border-radius: var(--radius-sm);
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.1em;
  color: var(--ink-secondary);
  cursor: pointer;
  white-space: nowrap;
  transition:
    color 140ms var(--ease-instrument),
    background-color 140ms var(--ease-instrument),
    border-color 140ms var(--ease-instrument);
}

.lab-btn:hover {
  color: var(--ink-primary);
  background: var(--surface-hover);
  border-color: var(--hairline-strong);
}

.lab-btn.accent {
  color: var(--ink-accent);
  border-color: rgba(229, 185, 138, 0.35);
}

.lab-btn.accent:hover {
  background: rgba(229, 185, 138, 0.12);
}

.preset-row {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.preset-chip {
  height: 22px;
  padding: 0 7px;
  background: rgba(234, 231, 224, 0.03);
  border: 1px solid var(--hairline-subtle);
  border-radius: var(--radius-pill);
  font-family: var(--font-mono);
  font-size: 8.5px;
  letter-spacing: 0.08em;
  color: var(--ink-secondary);
  cursor: pointer;
  transition: all 140ms var(--ease-instrument);
}

.preset-chip:hover {
  color: var(--ink-primary);
  border-color: var(--hairline-strong);
  background: var(--surface-hover);
}

.scores-list {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.score-item {
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.score-label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 10px;
}

.score-id-group {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.score-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
}

.score-code {
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.1em;
  color: var(--ink-primary);
}

.score-zh {
  font-family: var(--font-zh);
  font-size: 10px;
  color: var(--ink-muted);
}

.score-num {
  font-family: var(--font-mono);
  font-size: 9.5px;
  font-variant-numeric: tabular-nums;
  color: var(--ink-secondary);
}

.spec-grid {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 9px 10px;
  background: rgba(6, 7, 10, 0.56);
  border: 1px solid var(--hairline-subtle);
  border-radius: var(--radius-sm);
}

.spec-row {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.spec-row dt {
  font-family: var(--font-mono);
  font-size: 8px;
  letter-spacing: 0.12em;
  color: var(--ink-muted);
}

.spec-row dd {
  font-family: var(--font-mono);
  font-size: 9.5px;
  line-height: 1.4;
  color: var(--ink-secondary);
  word-break: break-word;
}

.lab-slide-enter-active,
.lab-slide-leave-active {
  transition:
    opacity 180ms var(--ease-instrument),
    transform 220ms var(--ease-instrument);
}

.lab-slide-enter-from,
.lab-slide-leave-to {
  opacity: 0;
  transform: translateX(14px);
}

@media (max-width: 720px) {
  .lab-drawer {
    top: auto;
    right: 10px;
    left: 10px;
    bottom: 72px;
    width: auto;
    max-width: none;
    max-height: 54dvh;
  }

  .lab-slide-enter-from,
  .lab-slide-leave-to {
    transform: translateY(14px);
  }
}
</style>
