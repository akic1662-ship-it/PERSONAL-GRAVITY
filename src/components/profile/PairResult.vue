<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import { RELATIONSHIP_METRIC_COPY_V4 } from '../../data/gravityRelationshipCopyV4'
import { matchRelationshipCopyV4 } from '../../engine/profile/gravityRelationshipMatcher'
import PairUniverse from './PairUniverse.vue'
import {
  PAIR_STYLES,
  pairPullName,
  type Connection,
  type Invitation,
  type PairStyle,
} from '../../engine/profile/pairing'
import { PAIR_METRICS, pairPoster } from '../../engine/rendering/pairUniverse'

const props = defineProps<{ invitation: Invitation; connection: Connection }>()

const nameA = ref(props.invitation.nickname)
const nameB = ref(props.connection.nickname)
const style = ref<PairStyle>('FRIENDSHIP')
const editingNames = ref(false)
const universeReady = ref(false)
const presentation = computed(() => matchRelationshipCopyV4(props.connection.relationship, style.value))

const names = computed(
  () =>
    [
      nameA.value.trim() || props.invitation.nickname,
      nameB.value.trim() || props.connection.nickname,
    ] as const,
)

const styleLabels: Record<PairStyle, string> = {
  ROMANTIC: 'ROMANTIC · 伴侣',
  FRIENDSHIP: 'FRIENDSHIP · 挚友',
  CREATIVE: 'CREATIVE · 共创',
}

const message = ref('')
const busy = ref(false)
const file = shallowRef<File | null>(null)
const supportsShare = computed(() =>
  Boolean(file.value && navigator.canShare?.({ files: [file.value] }) && navigator.share),
)

// Pre-encode 1080×1440 poster ahead of click so Web Share preserves transient user activation.
watch(
  [names, style, () => props.connection.relationshipId, () => props.connection.relationship.modelVersion],
  (_, __, onCleanup) => {
    file.value = null
    message.value = ''
    let stale = false
    const timer = window.setTimeout(async () => {
      try {
        const blob = await pairPoster(props.invitation, props.connection, names.value, style.value)
        if (!stale) {
          file.value = new File([blob], `${props.connection.relationshipId}.png`, { type: 'image/png' })
        }
      } catch {
        if (!stale) message.value = '无法生成双人 PNG。'
      }
    }, 150)
    onCleanup(() => {
      stale = true
      window.clearTimeout(timer)
    })
  },
  { immediate: true },
)

async function save(share: boolean) {
  const current = file.value
  if (busy.value || !current) return
  busy.value = true
  message.value = ''
  try {
    if (share && supportsShare.value) {
      await navigator.share({ files: [current], title: 'The Many Within · COSMIC SYNASTRY' })
    } else {
      const url = URL.createObjectURL(current)
      const link = document.createElement('a')
      link.href = url
      link.download = current.name
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    }
  } catch (error) {
    if (!(error instanceof DOMException && error.name === 'AbortError')) {
      message.value = '无法保存或分享这张卡。请尝试保存 PNG。'
    }
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <article id="cosmic-synastry-view" class="synastry-spread" :class="{ 'is-universe-ready': universeReady }">
    <div class="syn-first-screen">
      <!-- Top Editorial Header -->
      <header class="syn-header">
        <div class="syn-meta-row">
          <span class="syn-kicker">COSMIC SYNASTRY · 双人关系宇宙</span>
          <span class="syn-id">RELATIONSHIP ID · {{ connection.relationshipId }}</span>
        </div>

        <div class="syn-title-band">
          <div class="syn-names-block">
            <h2 class="syn-names">
              <span>{{ names[0] }}</span>
              <span class="syn-cross" aria-hidden="true">×</span>
              <span>{{ names[1] }}</span>
            </h2>
            <button
              type="button"
              class="ed-link-action edit-names-btn"
              @click="editingNames = !editingNames"
            >
              {{ editingNames ? 'DONE EDITING' : 'EDIT DISPLAY NAMES · 修改海报昵称' }}
            </button>
          </div>

          <div class="syn-index-cluster">
            <div class="syn-type-block">
              <span class="syn-type-kicker">RELATIONSHIP ARCHETYPE</span>
              <span class="syn-type-zh">{{ presentation.title }}</span>
            </div>
            <div class="syn-score-block">
              <span class="syn-score-num">{{ String(connection.relationship.index).padStart(2, '0') }}</span>
              <span class="syn-score-den">/ 100</span>
            </div>
          </div>
        </div>

        <!-- Inline Minimalist Name Editors -->
        <div v-if="editingNames" class="name-edit-bar">
          <label class="inline-field">
            <span>INVITER · 邀请者昵称</span>
            <input v-model="nameA" maxlength="24" placeholder="输入昵称" />
          </label>
          <label class="inline-field">
            <span>PARTICIPANT · 参与者昵称</span>
            <input v-model="nameB" maxlength="24" placeholder="输入昵称" />
          </label>
        </div>
        <p class="ins-copy syn-desktop-intro">{{ presentation.headline }} {{ presentation.description }}</p>
      </header>

      <!-- Desktop soundtrack order; mobile grid places it below the full star map. -->
      <section v-if="presentation.song" class="syn-soundtrack-strip" aria-label="Relationship Theme Soundtrack">
        <div class="syn-soundtrack-head">
          <span class="ins-kicker">THEME SOUNDTRACK · 关系主题曲</span>
          <span class="syn-soundtrack-credit">♪ 《{{ presentation.song.songTitle }}》 · {{ presentation.song.artist }}</span>
        </div>
        <p v-if="presentation.song.lyricExcerpt" class="syn-soundtrack-lyric">“{{ presentation.song.lyricExcerpt }}”</p>
        <p v-if="presentation.song.originalNote" class="syn-soundtrack-note">{{ presentation.song.originalNote }}</p>
      </section>

      <!-- Centerpiece Live Unified Dual-System Universe -->
      <section class="syn-canvas-stage" aria-label="Dual Cosmic Synastry Simulation">
        <PairUniverse :invitation="invitation" :connection="connection" :names="names" @revealed="universeReady = true" />
      </section>

    </div>

    <div v-if="$slots.navigation" class="syn-navigation"><slot name="navigation" /></div>

    <section class="syn-mobile-context">
      <span class="syn-id">RELATIONSHIP ID · {{ connection.relationshipId }}</span>
      <p class="ins-copy">{{ presentation.headline }} {{ presentation.description }}</p>
      <p v-if="presentation.song?.originalNote" class="syn-soundtrack-note">{{ presentation.song.originalNote }}</p>
    </section>

    <!-- 4 Editorial Relationship Metrics Separated by Vertical Hairlines -->
    <dl class="syn-metrics-grid">
      <div v-for="[key, label, zh] in PAIR_METRICS" :key="key" class="syn-metric-cell" :title="RELATIONSHIP_METRIC_COPY_V4[key]">
        <dt class="m-head">
          <span class="m-en">{{ label }}</span>
          <span class="m-zh">{{ zh }}</span>
        </dt>
        <dd class="m-val-row">
          <span class="m-num">{{ String(connection.relationship.metrics[key]).padStart(2, '0') }}</span>
          <div class="m-bar">
            <span
              class="m-bar-fill"
              :style="{ width: `${Math.min(100, connection.relationship.metrics[key])}%` }"
            />
          </div>
        </dd>
      </div>
    </dl>

    <!-- Editorial Insights Reading Spread -->
    <section class="syn-insights-grid">
      <div class="insight-item">
        <span class="ins-kicker">01 · RESONANCE · 引力共振</span>
        <p class="ins-copy">
          <template v-if="connection.relationship.metrics.resonance > 0">
            双方最明显的同频落点在<strong>「{{ pairPullName(connection.relationship.resonancePull) }}」</strong>。当两套引力场在此重叠，你们更容易在相似的价值直觉上达成默契。
          </template>
          <template v-else>
            当前七维分布重叠有限，你们带着截然不同的重心进入彼此视野。
          </template>
        </p>
      </div>

      <div class="insight-item">
        <span class="ins-kicker">02 · COMPLEMENT · 引力互补</span>
        <template v-if="connection.relationship.complements.some(Boolean)">
          <p v-for="(pull, from) in connection.relationship.complements" :key="from" class="ins-copy">
            <template v-if="pull">
              <strong>{{ names[from] }}</strong> 在「{{ pairPullName(pull) }}」上的投入或优先选择，恰好呼应 <strong>{{ names[1 - from] }}</strong> 正在靠近的方向。
            </template>
          </p>
        </template>
        <p v-else class="ins-copy">当前答题线索尚未显示出单向或双向的明确互补牵引。</p>
      </div>

      <div class="insight-item">
        <span class="ins-kicker">03 · SHARED ORBIT · 共同轨道</span>
        <p v-if="connection.relationship.sharedPull" class="ins-copy">
          双方在<strong>「{{ pairPullName(connection.relationship.sharedPull) }}」</strong>上形成了可并行的共同轨道，这是最容易携手展开行动的起点。
        </p>
        <p v-else class="ins-copy">当前回答没有重合的优先方向，更像两条各自独立、偶尔交会的航线。</p>
      </div>

      <div class="insight-item">
        <span class="ins-kicker">04 · GRAVITATIONAL TENSION · 引力张力</span>
        <ul v-if="connection.relationship.tensions.length" class="tension-list">
          <li v-for="item in connection.relationship.tensions" :key="item">{{ item }}</li>
        </ul>
        <p v-else class="ins-copy">当前回答未呈现出明显的结构性引力拉扯。</p>
      </div>
    </section>

    <!-- Context Quote Switcher & 1080×1440 Digital Art Poster Export -->
    <section class="syn-quote-section">
      <div class="style-tabs" role="tablist" aria-label="Relationship narrative tone">
        <button
          v-for="item in PAIR_STYLES"
          :key="item"
          type="button"
          role="tab"
          class="style-tab"
          :class="{ active: style === item }"
          :aria-selected="style === item"
          @click="style = item"
        >
          {{ styleLabels[item] }}
        </button>
      </div>

      <Transition name="track-swap" mode="out-in">
        <div :key="style" class="syn-quote-swap">
          <blockquote class="syn-quote">
            {{ presentation.quote }}
          </blockquote>
          <p class="ins-copy syn-song-line">{{ presentation.note }}</p>
        </div>
      </Transition>
      <div class="syn-footer-row">
        <p class="syn-disclaimer">
          综合指数与轨道形态反映本次答题中的引力线索，不代表现实关系成功概率。
        </p>
        <div class="syn-actions">
          <button
            id="btn-save-synastry-poster"
            type="button"
            class="ed-btn-primary"
            :disabled="busy || !file"
            @click="save(false)"
          >
            {{ file ? 'SAVE SYNASTRY POSTER (PNG)' : 'RENDERING POSTER…' }}
          </button>
          <button
            v-if="supportsShare"
            type="button"
            class="ed-btn-ghost"
            :disabled="busy || !file"
            @click="save(true)"
          >
            SHARE CARD
          </button>
        </div>
      </div>

      <p v-if="message" class="syn-error" role="alert">{{ message }}</p>
    </section>
  </article>
</template>

<style scoped>
.synastry-spread {
  display: flex;
  flex-direction: column;
  gap: 32px;
  min-width: 0;
}

.syn-soundtrack-strip, .syn-mobile-context, .syn-metrics-grid,
.syn-insights-grid, .syn-quote-section, .syn-desktop-intro {
  transition: opacity 1.2s ease, transform 1.2s ease, visibility 1.2s;
}
.synastry-spread:not(.is-universe-ready) :is(.syn-soundtrack-strip, .syn-mobile-context,
.syn-metrics-grid, .syn-insights-grid, .syn-quote-section, .syn-desktop-intro) {
  opacity: 0;
  visibility: hidden;
  transform: translateY(6px);
}

.syn-first-screen {
  display: contents;
}

.syn-mobile-context {
  display: none;
}

.syn-navigation { order: -1; margin-bottom: -8px; }

.syn-header {
  display: flex;
  flex-direction: column;
  gap: 14px;
  animation: pair-copy-reveal 1.2s ease both;
}

.syn-meta-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.syn-kicker {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.2em;
  color: var(--ink-accent);
}

.syn-id {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.14em;
  color: var(--ink-muted);
}

.syn-title-band {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 24px;
  flex-wrap: wrap;
  padding-bottom: 20px;
  border-bottom: 1px solid var(--hairline);
}

.syn-names-block {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
  min-width: 0;
}

.syn-names {
  font-family: var(--font-display);
  font-size: clamp(26px, 3.6vw, 44px);
  font-weight: 500;
  letter-spacing: 0.04em;
  color: var(--ink-primary);
  line-height: 1.15;
  overflow-wrap: anywhere;
}

.syn-cross {
  margin: 0 14px;
  font-weight: 300;
  color: var(--ink-accent);
}

.edit-names-btn {
  font-size: 9.5px;
  color: var(--ink-muted);
}

.syn-index-cluster {
  display: inline-flex;
  align-items: flex-end;
  gap: 24px;
}

.syn-type-block {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 3px;
}

.syn-type-kicker {
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.16em;
  color: var(--ink-muted);
}

.syn-type-zh {
  font-family: var(--font-body);
  font-size: 18px;
  font-weight: 500;
  color: var(--ink-primary);
}

.syn-score-block {
  display: inline-flex;
  align-items: baseline;
  gap: 4px;
  padding-left: 20px;
  border-left: 1px solid var(--hairline);
}

.syn-score-num {
  font-family: var(--font-display);
  font-size: clamp(32px, 3.2vw, 44px);
  font-weight: 500;
  line-height: 0.95;
  color: var(--ink-accent);
  font-variant-numeric: tabular-nums;
}

.syn-score-den {
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--ink-muted);
}

.name-edit-bar {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(220px, 100%), 1fr));
  gap: 18px;
  padding: 16px 0;
  border-bottom: 1px solid var(--hairline-subtle);
}

.inline-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.inline-field span {
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.15em;
  color: var(--ink-muted);
}

.inline-field input {
  min-height: 40px;
  padding: 6px 2px;
  background: transparent;
  border: none;
  border-bottom: 1px solid var(--hairline-strong);
  font-family: var(--font-body);
  font-size: 15px;
  color: var(--ink-primary);
}

.inline-field input:focus {
  outline: none;
  border-bottom-color: var(--ink-accent);
}

.syn-canvas-stage {
  border-top: 1px solid var(--hairline);
  border-bottom: 1px solid var(--hairline);
  background: var(--bg-void);
  overflow: hidden;
}

/* 4-Column Hairline Metrics Grid */
.syn-metrics-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  border-top: 1px solid var(--hairline);
  border-bottom: 1px solid var(--hairline);
}

.syn-metric-cell {
  padding: 20px 22px;
  border-right: 1px solid var(--hairline-subtle);
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.syn-metric-cell:last-child {
  border-right: none;
}

.m-head {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.m-en {
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.14em;
  color: var(--ink-muted);
}

.m-zh {
  font-family: var(--font-body);
  font-size: 13px;
  color: var(--ink-secondary);
}

.m-val-row {
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.m-num {
  font-family: var(--font-display);
  font-size: 32px;
  font-weight: 400;
  color: var(--ink-primary);
  line-height: 1;
  font-variant-numeric: tabular-nums;
}

.m-bar {
  width: 100%;
  height: 1.5px;
  background: rgba(217, 220, 226, 0.1);
}

.m-bar-fill {
  display: block;
  height: 100%;
  background: var(--ink-accent);
}

/* Editorial Insights Spread */
.syn-insights-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 28px 40px;
}

.insight-item {
  padding-top: 18px;
  border-top: 1px solid var(--hairline-subtle);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.ins-kicker {
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.16em;
  color: var(--ink-accent);
}

.ins-copy {
  font-family: var(--font-body);
  font-size: 14px;
  line-height: 1.78;
  color: var(--ink-secondary);
}

.ins-copy strong {
  font-weight: 500;
  color: var(--ink-primary);
}

.tension-list {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.tension-list li {
  padding-left: 14px;
  border-left: 1px solid var(--hairline-strong);
  font-family: var(--font-body);
  font-size: 14px;
  line-height: 1.7;
  color: var(--ink-secondary);
}

/* Context Quote Switcher & Poster Export */
.syn-quote-section {
  padding-top: 26px;
  border-top: 1px solid var(--hairline);
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.style-tabs {
  display: flex;
  align-items: center;
  gap: 24px;
  flex-wrap: wrap;
}

.style-tab {
  padding: 8px 0;
  background: transparent;
  border: none;
  border-bottom: 1.5px solid transparent;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.15em;
  color: var(--ink-muted);
  cursor: pointer;
  transition: color var(--dur-hover) var(--ease-editorial), border-color var(--dur-hover) var(--ease-editorial);
}

.style-tab:hover {
  color: var(--ink-primary);
}

.style-tab.active {
  color: var(--ink-primary);
  border-bottom-color: var(--ink-accent);
}

.syn-quote-swap {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.syn-soundtrack-strip {
  padding: 18px 20px;
  background: var(--bg-surface);
  border: 1px solid var(--hairline);
  border-left: 2px solid var(--ink-accent);
  border-radius: var(--radius-xs);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.syn-soundtrack-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px 16px;
}

.syn-soundtrack-credit {
  font-family: var(--font-display-zh, var(--font-body));
  font-size: 14px;
  font-weight: 500;
  color: var(--ink-accent);
}

.syn-soundtrack-lyric {
  margin: 0;
  font-family: var(--font-body);
  font-size: 15px;
  line-height: 1.65;
  color: var(--ink-primary);
}

.syn-soundtrack-note {
  margin: 0;
  font-family: var(--font-body);
  font-size: 13px;
  line-height: 1.6;
  color: var(--ink-secondary);
}

.syn-song-line {
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.08em;
  color: var(--ink-muted);
}

.syn-quote {
  margin: 0;
  padding-left: 18px;
  border-left: 2px solid var(--ink-accent);
  font-family: var(--font-body);
  font-size: clamp(17px, 2vw, 22px);
  line-height: 1.6;
  color: var(--ink-primary);
}

.syn-footer-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  flex-wrap: wrap;
  padding-top: 12px;
}

.syn-disclaimer {
  font-family: var(--font-body);
  font-size: 11.5px;
  color: var(--ink-muted);
}

.syn-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.syn-error {
  font-size: 12.5px;
  color: var(--gravity-re);
}

@media (max-width: 900px) {
  .syn-metrics-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .syn-metric-cell:nth-child(2n) {
    border-right: none;
  }

  .syn-metric-cell:nth-child(n + 3) {
    border-top: 1px solid var(--hairline-subtle);
  }

  .syn-insights-grid {
    grid-template-columns: 1fr;
    gap: 20px;
  }
}

@media (max-width: 767px) {
  .syn-first-screen {
    display: grid;
    grid-template-areas: "identity" "universe" "soundtrack";
    grid-template-rows: auto minmax(140px, 1fr) auto;
    gap: 12px;
    height: calc(100dvh - var(--nav-height) - env(safe-area-inset-top) - 24px - env(safe-area-inset-bottom));
    min-width: 0;
  }

  .syn-header { grid-area: identity; gap: 8px; }
  .syn-meta-row { justify-content: center; }
  .syn-kicker { font-size: 8px; letter-spacing: 0.14em; }
  .syn-meta-row .syn-id, .syn-desktop-intro { display: none; }
  .syn-title-band { gap: 8px; padding-bottom: 10px; }
  .syn-names-block { width: 100%; gap: 5px; }
  .syn-names {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    align-items: center;
    width: 100%;
    text-align: center;
    font-size: clamp(17px, 4.6vw, 24px);
    line-height: 1.2;
    letter-spacing: 0.02em;
  }
  .syn-cross { margin: 0 10px; }
  .edit-names-btn { align-self: center; font-size: 9px; }
  .syn-index-cluster { width: 100%; justify-content: space-between; align-items: center; }
  .syn-type-block { flex-direction: row; align-items: center; gap: 8px; }
  .syn-type-kicker { font-size: 7px; letter-spacing: 0.08em; }
  .syn-type-zh { font-size: 17px; white-space: nowrap; }
  .syn-score-num { font-size: 26px; }
  .syn-score-block { padding-left: 12px; }
  .syn-canvas-stage { grid-area: universe; min-height: 0; }
  .syn-canvas-stage :deep(.pair-universe) {
    width: 100%;
    height: 100%;
    object-fit: contain;
  }
  .syn-soundtrack-strip { grid-area: soundtrack; padding: 10px 12px; gap: 5px; }
  .syn-soundtrack-head { gap: 4px; }
  .syn-soundtrack-head .ins-kicker { font-size: 8px; }
  .syn-soundtrack-credit { font-size: 13px; overflow-wrap: anywhere; }
  .syn-soundtrack-lyric { font-size: 13px; line-height: 1.5; }
  .syn-soundtrack-strip .syn-soundtrack-note { display: none; }
  .syn-navigation { order: 0; margin-bottom: 0; }
  .syn-mobile-context { display: flex; flex-direction: column; gap: 12px; }
  .syn-mobile-context .syn-id { overflow-wrap: anywhere; }
}

@keyframes pair-copy-reveal {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: translateY(0); }
}

@media (prefers-reduced-motion: reduce) {
  .syn-header, .syn-soundtrack-strip { animation: none; }
  .synastry-spread :is(.syn-soundtrack-strip, .syn-mobile-context, .syn-metrics-grid, .syn-insights-grid, .syn-quote-section, .syn-desktop-intro) { transition: none; }
}

@media (max-width: 600px) {
  .synastry-spread {
    gap: 24px;
  }

  .syn-title-band {
    align-items: flex-start;
  }

  .syn-index-cluster {
    width: 100%;
    justify-content: space-between;
  }

  .syn-type-block {
    align-items: flex-start;
  }

  .syn-metric-cell {
    padding: 14px 12px;
  }

  .m-num {
    font-size: 26px;
  }

  .syn-actions,
  .syn-actions button {
    width: 100%;
  }
}
</style>
