<script setup lang="ts">
import type { LocalPersonalArchive } from '../../types/share'

defineProps<{
  savedArchive: LocalPersonalArchive | null
  shareNotice: { kind: 'loading' | 'revoked' | 'not_found' | 'error'; message: string } | null
}>()

const emit = defineEmits<{
  (e: 'start'): void
  (e: 'resume-archive'): void
  (e: 'clear-archive'): void
  (e: 'open-lab'): void
}>()
</script>

<template>
  <section id="landing-overlay" class="landing-overlay" aria-label="Personal Gravity welcome">
    <div class="landing-vignette" />

    <div class="landing-card">
      <span class="landing-kicker">GENERATIVE CELESTIAL PORTRAIT · V1.0</span>
      <h1 class="landing-title">PERSONAL GRAVITY</h1>

      <!-- Shared Link Status Banner (Loading / 410 Revoked / 404 Not Found) -->
      <div
        v-if="shareNotice"
        id="share-status-notice"
        class="share-notice"
        :class="shareNotice.kind"
        role="status"
      >
        {{ shareNotice.message }}
      </div>

      <p class="landing-sub">探索你的内在引力结构，生成独一无二的动态个人宇宙</p>

      <p class="landing-copy">
        通过 9 道情境选择题，以确定性引力规则映射你的七维内在驱动力、八种宇宙拓扑结构与专属个人画像。
      </p>

      <!-- M6-06: Saved Local Universe Recovery Card -->
      <div v-if="savedArchive" id="local-archive-card" class="archive-card">
        <div class="archive-meta">
          <span class="archive-kicker">SAVED ON THIS DEVICE</span>
          <span class="archive-id">{{ savedArchive.cosmicId }}</span>
        </div>
        <p class="archive-sig">
          {{ savedArchive.signatureName }} · {{ savedArchive.signatureSubtitle }}
        </p>
        <div class="archive-actions">
          <button
            id="btn-resume-archive"
            type="button"
            class="btn-begin"
            @click="emit('resume-archive')"
          >
            RESUME MY UNIVERSE · 恢复我的宇宙
          </button>
          <button
            id="btn-clear-archive"
            type="button"
            class="btn-link"
            @click="emit('clear-archive')"
          >
            CLEAR LOCAL RECORD
          </button>
        </div>
      </div>

      <div class="landing-actions">
        <button
          id="btn-begin-exploration"
          type="button"
          :class="savedArchive ? 'btn-secondary' : 'btn-begin'"
          @click="emit('start')"
        >
          {{ savedArchive ? 'NEW EXPLORATION · 重新探索' : 'BEGIN EXPLORATION · 开启探索' }}
        </button>
        <button id="btn-enter-lab" type="button" class="btn-secondary" @click="emit('open-lab')">
          SIGNATURE PREVIEW LAB
        </button>
      </div>

      <p class="landing-disclaimer">
        纯确定性规则与生成式艺术系统 · 无 AI 心理分析 · 非临床人格诊断量表
      </p>
    </div>
  </section>
</template>

<style scoped>
.landing-overlay {
  position: fixed;
  inset: 0;
  z-index: 35;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  pointer-events: auto;
}

.landing-vignette {
  position: absolute;
  inset: 0;
  background: radial-gradient(circle at 50% 48%, rgba(6, 7, 10, 0.42) 0%, rgba(4, 5, 8, 0.82) 72%);
  backdrop-filter: blur(3px);
  -webkit-backdrop-filter: blur(3px);
}

.landing-card {
  position: relative;
  z-index: 2;
  width: 100%;
  max-width: 520px;
  padding: 34px 32px 28px;
  text-align: center;
  background: rgba(10, 12, 16, 0.82);
  backdrop-filter: blur(22px);
  -webkit-backdrop-filter: blur(22px);
  border: 1px solid var(--hairline);
  border-radius: var(--radius-md);
  box-shadow: 0 28px 80px rgba(0, 0, 0, 0.65);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 11px;
}

.landing-kicker {
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.2em;
  color: var(--ink-accent);
}

.landing-title {
  font-size: 28px;
  font-weight: 500;
  letter-spacing: 0.26em;
  color: var(--ink-primary);
  line-height: 1.2;
  padding-left: 0.26em;
}

.share-notice {
  width: 100%;
  padding: 10px 14px;
  border-radius: var(--radius-sm);
  font-family: var(--font-zh);
  font-size: 12px;
  line-height: 1.5;
}

.share-notice.loading {
  background: rgba(234, 231, 224, 0.05);
  border: 1px solid var(--hairline);
  color: var(--ink-secondary);
}

.share-notice.revoked,
.share-notice.not_found,
.share-notice.error {
  background: rgba(223, 138, 88, 0.12);
  border: 1px solid rgba(223, 138, 88, 0.42);
  color: #f4c6a8;
}

.landing-sub {
  font-family: var(--font-zh);
  font-size: 14px;
  color: var(--ink-primary);
  letter-spacing: 0.04em;
}

.landing-copy {
  font-family: var(--font-zh);
  font-size: 12.5px;
  line-height: 1.75;
  color: var(--ink-secondary);
  max-width: 400px;
}

.archive-card {
  width: 100%;
  max-width: 340px;
  margin-top: 6px;
  padding: 13px 14px;
  background: rgba(229, 185, 138, 0.07);
  border: 1px solid rgba(229, 185, 138, 0.34);
  border-radius: var(--radius-sm);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.archive-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-family: var(--font-mono);
  font-size: 8.5px;
  letter-spacing: 0.12em;
}

.archive-kicker {
  color: var(--ink-accent);
}

.archive-id {
  color: var(--ink-secondary);
}

.archive-sig {
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.08em;
  color: var(--ink-primary);
  text-align: left;
}

.archive-actions {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 4px;
}

.landing-actions {
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: 340px;
  gap: 8px;
  margin-top: 6px;
}

.btn-begin {
  height: 40px;
  padding: 0 18px;
  background: var(--ink-accent);
  border: 1px solid var(--ink-accent);
  border-radius: var(--radius-pill);
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 500;
  letter-spacing: 0.12em;
  color: #06070a;
  cursor: pointer;
  transition: all 150ms var(--ease-instrument);
}

.btn-begin:hover {
  background: #f0ca9e;
  border-color: #f0ca9e;
  transform: translateY(-1px);
}

.btn-secondary {
  height: 34px;
  padding: 0 16px;
  background: rgba(234, 231, 224, 0.03);
  border: 1px solid var(--hairline);
  border-radius: var(--radius-pill);
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.13em;
  color: var(--ink-secondary);
  cursor: pointer;
  transition: all 150ms var(--ease-instrument);
}

.btn-secondary:hover {
  color: var(--ink-primary);
  border-color: var(--hairline-strong);
  background: var(--surface-hover);
}

.btn-link {
  background: transparent;
  border: none;
  font-family: var(--font-mono);
  font-size: 8.5px;
  letter-spacing: 0.12em;
  color: var(--ink-muted);
  cursor: pointer;
  padding: 2px;
}

.btn-link:hover {
  color: var(--ink-secondary);
}

.landing-disclaimer {
  margin-top: 6px;
  font-family: var(--font-zh);
  font-size: 10px;
  color: var(--ink-muted);
}

@media (max-width: 720px) {
  .landing-card {
    padding: 26px 18px 22px;
  }

  .landing-title {
    font-size: 21px;
    letter-spacing: 0.18em;
    padding-left: 0.18em;
  }
}
</style>
