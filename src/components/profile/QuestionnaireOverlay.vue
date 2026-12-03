<script setup lang="ts">
import { computed, onBeforeUnmount, reactive } from 'vue'
import { QUESTION_BANK, QUESTION_MAP, QUESTION_ORDER } from '../../data/questionBank'
import {
  commitScheduledAdvance,
  createQuestionnaireState,
  getQuestionIndex,
  selectOptionInState,
  stepNextQuestion,
  stepPreviousQuestion,
  submitQuestionnaireState,
} from '../../engine/profile/questionnaireState'
import type { AnswerMap, OptionId, QuestionId } from '../../types/profile'

const emit = defineEmits<{
  (e: 'complete', answers: AnswerMap): void
  (e: 'cancel'): void
}>()

const state = reactive(createQuestionnaireState())
let advanceTimer: number | null = null

const currentIdx = computed(() => getQuestionIndex(state.currentQuestionId))
const currentQuestion = computed(() => QUESTION_MAP[state.currentQuestionId])
const totalQuestions = QUESTION_BANK.length
const progressPercent = computed(() => ((currentIdx.value + 1) / totalQuestions) * 100)
const selectedOptionId = computed(() => state.answersById[state.currentQuestionId] ?? null)
const isLastQuestion = computed(() => currentIdx.value === totalQuestions - 1)
const answeredCount = computed(
  () => QUESTION_ORDER.filter((qid) => Boolean(state.answersById[qid])).length,
)

function clearAdvanceTimer(): void {
  if (advanceTimer !== null) {
    window.clearTimeout(advanceTimer)
    advanceTimer = null
  }
}

function chooseOption(optionId: OptionId): void {
  const qid: QuestionId = state.currentQuestionId
  const outcome = selectOptionInState(state, qid, optionId)
  if (!outcome.accepted) return

  if (outcome.shouldScheduleAdvance) {
    clearAdvanceTimer()
    advanceTimer = window.setTimeout(() => {
      advanceTimer = null
      commitScheduledAdvance(state, qid)
    }, 150)
  }
}

function goPrev(): void {
  clearAdvanceTimer()
  stepPreviousQuestion(state)
}

function goNext(): void {
  clearAdvanceTimer()
  stepNextQuestion(state)
}

function submitExploration(): void {
  clearAdvanceTimer()
  const outcome = submitQuestionnaireState(state)
  if (outcome.ok && outcome.answers) {
    emit('complete', outcome.answers)
  }
}

onBeforeUnmount(() => {
  clearAdvanceTimer()
})
</script>

<template>
  <section
    id="questionnaire-overlay"
    class="quest-overlay"
    aria-label="Personal Gravity self-exploration questionnaire"
  >
    <div class="quest-backdrop" />

    <div class="quest-shell">
      <header class="quest-top">
        <div class="quest-brand">
          <span class="quest-wordmark">PERSONAL GRAVITY</span>
          <span class="quest-step">
            {{ String(currentIdx + 1).padStart(2, '0') }} / {{ String(totalQuestions).padStart(2, '0') }}
          </span>
        </div>

        <button
          id="btn-exit-questionnaire"
          type="button"
          class="quest-exit-btn"
          @click="emit('cancel')"
        >
          ESC · EXIT
        </button>
      </header>

      <!-- Minimal Progress Hairline -->
      <div
        class="progress-track"
        role="progressbar"
        :aria-valuenow="currentIdx + 1"
        :aria-valuemax="totalQuestions"
      >
        <div class="progress-fill" :style="{ width: `${progressPercent}%` }" />
      </div>

      <!-- Explicit Missing-Answer Validation Banner -->
      <div v-if="state.validationError" id="quest-validation-error" class="validation-banner" role="alert">
        {{ state.validationError }}
      </div>

      <!-- Single Question Stage (non-blocking enter animation prevents out-in DOM stalls) -->
      <div :key="currentQuestion.id" class="quest-body quest-body-enter">
        <div class="q-meta">
          <span class="q-code">{{ currentQuestion.id }}</span>
          <span class="q-sep">·</span>
          <span class="q-title-en">{{ currentQuestion.titleEn }}</span>
        </div>

        <h2 class="q-title-zh">{{ currentQuestion.titleZh }}</h2>
        <p class="q-prompt">{{ currentQuestion.prompt }}</p>

        <div
          class="options-list"
          :class="{ compact: currentQuestion.options.length > 5 }"
          role="radiogroup"
          :aria-label="currentQuestion.titleZh"
        >
          <button
            v-for="opt in currentQuestion.options"
            :key="opt.id"
            :id="`opt-${opt.id}`"
            type="button"
            role="radio"
            class="option-card"
            :class="{ selected: selectedOptionId === opt.id }"
            :aria-checked="selectedOptionId === opt.id"
            :disabled="state.isLocked || state.submitted"
            @click="chooseOption(opt.id)"
          >
            <span class="opt-letter">{{ opt.letter }}</span>
            <span class="opt-text">{{ opt.text }}</span>
          </button>
        </div>
      </div>

      <footer class="quest-footer">
        <button
          id="btn-q-prev"
          type="button"
          class="nav-btn"
          :disabled="currentIdx === 0 || state.submitted"
          @click="goPrev"
        >
          ← PREVIOUS
        </button>

        <span class="quest-note">
          已完成 {{ answeredCount }} / {{ totalQuestions }} · 原创自我探索艺术画像
        </span>

        <button
          v-if="!isLastQuestion"
          id="btn-q-next"
          type="button"
          class="nav-btn primary"
          :disabled="!selectedOptionId || state.isLocked"
          @click="goNext"
        >
          NEXT →
        </button>
        <button
          v-else
          id="btn-q-submit"
          type="button"
          class="nav-btn submit"
          :disabled="state.isLocked || state.submitted"
          @click="submitExploration"
        >
          GENERATE UNIVERSE →
        </button>
      </footer>
    </div>
  </section>
</template>

<style scoped>
.quest-overlay {
  position: fixed;
  inset: 0;
  z-index: 40;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  pointer-events: auto;
}

.quest-backdrop {
  position: absolute;
  inset: 0;
  background: radial-gradient(circle at 50% 42%, rgba(6, 7, 10, 0.72), rgba(4, 5, 8, 0.92));
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
}

.quest-shell {
  position: relative;
  z-index: 2;
  width: 100%;
  max-width: 680px;
  max-height: calc(100dvh - 32px);
  display: flex;
  flex-direction: column;
  background: rgba(10, 12, 17, 0.88);
  border: 1px solid var(--hairline);
  border-radius: var(--radius-md);
  box-shadow: 0 32px 84px rgba(0, 0, 0, 0.72);
  overflow: hidden;
}

.quest-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 18px 24px 14px;
}

.quest-brand {
  display: inline-flex;
  align-items: center;
  gap: 14px;
}

.quest-wordmark {
  font-size: 12px;
  font-weight: 500;
  letter-spacing: 0.22em;
  color: var(--ink-primary);
}

.quest-step {
  font-family: var(--font-mono);
  font-size: 10.5px;
  letter-spacing: 0.14em;
  color: var(--ink-accent);
  font-variant-numeric: tabular-nums;
}

.quest-exit-btn {
  background: transparent;
  border: 1px solid var(--hairline-subtle);
  border-radius: var(--radius-pill);
  padding: 5px 11px;
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.12em;
  color: var(--ink-secondary);
  cursor: pointer;
  transition: all 140ms var(--ease-instrument);
}

.quest-exit-btn:hover {
  color: var(--ink-primary);
  border-color: var(--hairline-strong);
}

.progress-track {
  width: 100%;
  height: 1px;
  background: var(--hairline-subtle);
}

.progress-fill {
  height: 100%;
  background: linear-gradient(90deg, rgba(229, 185, 138, 0.5), #e5b98a);
  transition: width 260ms var(--ease-instrument);
}

.validation-banner {
  padding: 10px 24px;
  background: rgba(223, 138, 88, 0.14);
  border-bottom: 1px solid rgba(223, 138, 88, 0.36);
  font-family: var(--font-zh);
  font-size: 12px;
  color: #f4c6a8;
}

.quest-body {
  flex: 1;
  overflow-y: auto;
  touch-action: pan-y;
  padding: 26px 28px 22px;
  display: flex;
  flex-direction: column;
}

.q-meta {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.16em;
  color: var(--ink-accent);
  margin-bottom: 8px;
}

.q-sep {
  color: var(--ink-muted);
}

.q-title-en {
  color: var(--ink-secondary);
}

.q-title-zh {
  font-family: var(--font-zh);
  font-size: 21px;
  font-weight: 400;
  letter-spacing: 0.04em;
  color: var(--ink-primary);
  margin-bottom: 10px;
}

.q-prompt {
  white-space: pre-line;
  font-family: var(--font-zh);
  font-size: 14px;
  line-height: 1.75;
  color: var(--ink-secondary);
  margin-bottom: 22px;
}

.options-list {
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.options-list.compact {
  gap: 7px;
}

.option-card {
  width: 100%;
  display: flex;
  align-items: flex-start;
  gap: 14px;
  padding: 13px 15px;
  text-align: left;
  background: rgba(234, 231, 224, 0.024);
  border: 1px solid var(--hairline-subtle);
  border-radius: var(--radius-sm);
  cursor: pointer;
  transition:
    background-color 150ms var(--ease-instrument),
    border-color 150ms var(--ease-instrument),
    opacity 140ms var(--ease-instrument);
}

.options-list.compact .option-card {
  padding: 10px 14px;
}

.option-card:hover:not(:disabled) {
  background: rgba(234, 231, 224, 0.06);
  border-color: var(--hairline-strong);
}

.option-card:disabled {
  cursor: default;
}

.option-card:disabled:not(.selected) {
  opacity: 0.55;
}

.option-card.selected {
  background: rgba(229, 185, 138, 0.11);
  border-color: rgba(229, 185, 138, 0.56);
}

.opt-letter {
  width: 22px;
  height: 22px;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--hairline);
  border-radius: 50%;
  font-family: var(--font-mono);
  font-size: 10px;
  color: var(--ink-secondary);
  margin-top: 1px;
  transition: all 140ms var(--ease-instrument);
}

.option-card.selected .opt-letter {
  background: var(--ink-accent);
  border-color: var(--ink-accent);
  color: #06070a;
  font-weight: 500;
}

.opt-text {
  font-family: var(--font-zh);
  font-size: 13.5px;
  line-height: 1.58;
  color: var(--ink-primary);
}

.quest-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 24px;
  border-top: 1px solid var(--hairline-subtle);
  background: rgba(6, 7, 10, 0.48);
}

.quest-note {
  font-family: var(--font-zh);
  font-size: 10.5px;
  color: var(--ink-muted);
  text-align: center;
}

.nav-btn {
  height: 32px;
  padding: 0 14px;
  background: transparent;
  border: 1px solid var(--hairline);
  border-radius: var(--radius-pill);
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.12em;
  color: var(--ink-secondary);
  cursor: pointer;
  white-space: nowrap;
  transition: all 140ms var(--ease-instrument);
}

.nav-btn:hover:not(:disabled) {
  color: var(--ink-primary);
  border-color: var(--hairline-strong);
  background: var(--surface-hover);
}

.nav-btn:disabled {
  opacity: 0.32;
  cursor: not-allowed;
}

.nav-btn.primary {
  color: var(--ink-primary);
  border-color: var(--hairline-strong);
}

.nav-btn.submit {
  color: #06070a;
  background: var(--ink-accent);
  border-color: var(--ink-accent);
  font-weight: 500;
}

.nav-btn.submit:hover:not(:disabled) {
  background: #f0ca9e;
  border-color: #f0ca9e;
  color: #06070a;
}

.quest-body-enter {
  animation: questBodyEnter 180ms var(--ease-instrument) both;
}

@keyframes questBodyEnter {
  from {
    opacity: 0;
    transform: translateY(5px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@media (max-width: 720px) {
  .quest-overlay {
    padding: 10px;
  }

  .quest-top {
    padding: 14px 16px 12px;
  }

  .quest-body {
    padding: 18px 16px 16px;
  }

  .q-title-zh {
    font-size: 18px;
  }

  .q-prompt {
    font-size: 13px;
    margin-bottom: 16px;
  }

  .opt-text {
    font-size: 12.5px;
  }

  .quest-footer {
    padding: 12px 14px;
  }

  .quest-note {
    display: none;
  }
}
</style>
