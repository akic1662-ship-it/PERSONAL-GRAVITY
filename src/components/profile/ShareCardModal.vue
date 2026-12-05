<script setup lang="ts">
import { computed, ref, watch, onBeforeUnmount, nextTick } from 'vue'
import type { V4PortraitResult } from '../../engines/atlas/portraitEngine'
import {
  renderPersonalGravityPoster,
  startAnimatedPosterPreview,
  type AnimatedPosterHandle,
} from '../../engine/rendering/shareCardRenderer'
const props = defineProps<{ open: boolean; report: V4PortraitResult | null }>()
const emit = defineEmits<{ (e: 'close'): void }>()
const isRendering = ref(false)
const previewUrl = ref<string | null>(null)
const errorMsg = ref<string | null>(null)
const saveFeedback = ref<string | null>(null)
const canNativeFileShare = ref(false)
const liveCanvasRef = ref<HTMLCanvasElement | null>(null)
const tiltStyle = ref<Record<string, string>>({})

let renderedCanvas: HTMLCanvasElement | null = null
let renderedBlob: Blob | null = null
let animatedHandle: AnimatedPosterHandle | null = null

const ua = typeof navigator !== 'undefined' ? navigator.userAgent : ''
const isWeChat = /MicroMessenger/i.test(ua)
const isIOS = /iPhone|iPad|iPod/i.test(ua)
const isMobileDevice =
  isIOS ||
  /Android|Mobile/i.test(ua) ||
  (typeof window !== 'undefined' && window.innerWidth < 720)

const activeTitle = computed(
  () => `INNER PORTRAIT · ${props.report?.cosmicId ?? ''}`,
)
const activeCosmicId = computed(() => props.report?.cosmicId ?? 'archive')
const activeKey = computed(
  () => `${activeCosmicId.value}:${props.report?.selectedLyricId}`,
)
let previewGeneration = 0

function stopAnimatedPreview(): void {
  if (animatedHandle) {
    animatedHandle.stop()
    animatedHandle = null
  }
}

function handlePosterPointerMove(e: PointerEvent): void {
  if (isMobileDevice || e.pointerType === 'touch') return
  const el = e.currentTarget as HTMLElement | null
  if (!el) return
  const rect = el.getBoundingClientRect()
  const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2
  const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2
  const rx = (-ny * 2.4).toFixed(2)
  const ry = (nx * 2.4).toFixed(2)
  tiltStyle.value = {
    transform: `perspective(1100px) rotateX(${rx}deg) rotateY(${ry}deg) scale3d(1.01, 1.01, 1)`,
    '--sheen-x': `${((nx + 1) * 50).toFixed(1)}%`,
    '--sheen-y': `${((ny + 1) * 50).toFixed(1)}%`,
  }
}

function handlePosterPointerLeave(): void {
  tiltStyle.value = {}
}

onBeforeUnmount(() => {
  previewGeneration++
  stopAnimatedPreview()
})
function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error('PNG encoding returned empty blob'))
    }, 'image/png')
  })
}

async function generatePreview(): Promise<void> {
  if (!props.open) return
  if (!props.report) return
  const generation = ++previewGeneration
  stopAnimatedPreview()

  isRendering.value = true
  errorMsg.value = null
  saveFeedback.value = null
  canNativeFileShare.value = false

  try {
    const canvas = await renderPersonalGravityPoster({
      kind: 'atlas',
      result: props.report,
    })
    if (generation !== previewGeneration || !props.open) return

    renderedCanvas = canvas
    previewUrl.value = canvas.toDataURL('image/png')
    renderedBlob = await canvasToPngBlob(canvas)

    // M6-07: Feature-detect Web Share API Level 2 file sharing safely (never assume support)
    if (
      isMobileDevice &&
      !isWeChat &&
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function' &&
      typeof File !== 'undefined'
    ) {
      const testFile = new File(
        [renderedBlob],
        `personal-gravity-${activeCosmicId.value.toLowerCase()}.png`,
        { type: 'image/png' },
      )
      try {
        canNativeFileShare.value = navigator.canShare({ files: [testFile] })
      } catch {
        canNativeFileShare.value = false
      }
    }

    isRendering.value = false
    await nextTick()
    if (generation === previewGeneration && props.open && liveCanvasRef.value && props.report) {
      animatedHandle = await startAnimatedPosterPreview(
        { kind: 'atlas', result: props.report },
        liveCanvasRef.value,
      )
    }
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : '海报渲染失败，请重试'
  } finally {
    isRendering.value = false
  }
}

watch(
  () => [props.open, activeKey.value] as const,
  ([isOpen]) => {
    if (isOpen) {
      void generatePreview()
    } else {
      stopAnimatedPreview()
      tiltStyle.value = {}
    }
  },
  { immediate: true },
)

async function shareOrSaveMobile(): Promise<void> {
  if (!renderedBlob) return
  saveFeedback.value = null
  const filename = `personal-gravity-${activeCosmicId.value.toLowerCase()}.png`

  if (canNativeFileShare.value && typeof navigator.share === 'function') {
    try {
      const file = new File([renderedBlob], filename, { type: 'image/png' })
      await navigator.share({
        files: [file],
        title: `The Many Within · ${activeCosmicId.value}`,
        text: '我的个人引力宇宙画像',
      })
      saveFeedback.value = '已调起系统分享菜单'
      return
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return
      }
      // Fall through cleanly to long-press instruction if share sheet rejected
      saveFeedback.value = '请长按上方海报图片，选择“存储到照片”'
      return
    }
  }

  saveFeedback.value = '请长按上方海报图片即可保存至手机相册'
}

function downloadPngDesktop(): void {
  if (!renderedCanvas && !renderedBlob) return
  const filename = `personal-gravity-${activeCosmicId.value.toLowerCase()}.png`

  const trigger = (blob: Blob) => {
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    saveFeedback.value = `已开始下载 ${filename}`
    window.setTimeout(() => URL.revokeObjectURL(url), 1800)
  }

  if (renderedBlob) {
    trigger(renderedBlob)
  } else if (renderedCanvas) {
    renderedCanvas.toBlob((blob) => {
      if (blob) trigger(blob)
    }, 'image/png')
  }
}

const showLongPressHint = computed(
  () => isWeChat || (isMobileDevice && !canNativeFileShare.value) || isIOS,
)
</script>

<template>
  <Transition name="modal-fade">
    <div
      v-if="open && report"
      id="share-card-modal"
      class="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Personal Gravity HD Share Poster"
      @click.self="emit('close')"
    >
      <div class="modal-shell">
        <header class="modal-head">
          <div class="modal-titles">
            <span class="modal-kicker">LIVE POSTER · 1200 × 1600 PNG</span>
            <h2 class="modal-title">{{ activeTitle }}</h2>
          </div>

          <button
            id="btn-close-poster"
            type="button"
            class="close-btn"
            aria-label="Close poster modal"
            @click="emit('close')"
          >
            <svg width="13" height="13" viewBox="0 0 12 12" fill="none">
              <path d="M2 2L10 10M10 2L2 10" stroke="currentColor" stroke-width="1.2" />
            </svg>
          </button>
        </header>

        <div class="preview-stage">
          <div v-if="isRendering" class="loading-state">RENDERING CANONICAL COSMIC POSTER…</div>
          <div v-else-if="errorMsg" class="error-state">{{ errorMsg }}</div>
          <template v-else-if="previewUrl">
            <div
              class="poster-live-frame"
              :style="tiltStyle"
              @pointermove="handlePosterPointerMove"
              @pointerleave="handlePosterPointerLeave"
            >
              <canvas
                id="poster-live-canvas"
                ref="liveCanvasRef"
                class="poster-live-canvas"
                aria-hidden="true"
              />
              <div class="poster-foil-sheen" aria-hidden="true" />
              <img
                id="poster-preview-img"
                :src="previewUrl"
                :alt="`Personal Gravity Poster ${activeCosmicId}`"
                :class="['poster-img', 'poster-img-overlay', { 'touch-capture': showLongPressHint }]"
              />
            </div>
            <p v-if="showLongPressHint" id="poster-longpress-hint" class="mobile-save-tip">
              {{
                isWeChat
                  ? '微信内请长按上方海报图片，选择“保存图片”至相册'
                  : '移动端支持长按上方海报直接保存，或点击下方按钮调用系统保存/分享'
              }}
            </p>
          </template>
        </div>

        <footer class="modal-footer">
          <span class="footer-hint">
            {{ saveFeedback || '' }}
          </span>
          <div class="footer-actions">
            <button type="button" class="btn-secondary" @click="emit('close')">CLOSE</button>
            <button
              v-if="canNativeFileShare"
              id="btn-native-share-png"
              type="button"
              class="btn-primary"
              :disabled="!previewUrl || isRendering"
              @click="shareOrSaveMobile"
            >
              SAVE / SHARE
            </button>
            <button
              v-else-if="isWeChat"
              id="btn-wechat-tip"
              type="button"
              class="btn-primary"
              :disabled="!previewUrl || isRendering"
              @click="shareOrSaveMobile"
            >
              长按图片保存
            </button>
            <button
              v-else
              id="btn-download-png"
              type="button"
              class="btn-primary"
              :disabled="!previewUrl || isRendering"
              @click="downloadPngDesktop"
            >
              DOWNLOAD PNG
            </button>
          </div>
        </footer>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 50;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: rgba(3, 4, 6, 0.84);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  pointer-events: auto;
}

.modal-shell {
  width: 100%;
  max-width: 500px;
  max-height: calc(100dvh - 32px);
  display: flex;
  flex-direction: column;
  background: rgba(11, 13, 18, 0.96);
  border: 1px solid var(--hairline);
  border-radius: var(--radius-md);
  box-shadow: 0 32px 96px rgba(0, 0, 0, 0.8);
  overflow: hidden;
}

.modal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 18px;
  border-bottom: 1px solid var(--hairline-subtle);
}

.modal-titles {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.modal-kicker {
  font-family: var(--font-mono);
  font-size: 8.5px;
  letter-spacing: 0.16em;
  color: var(--ink-accent);
}

.modal-title {
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.1em;
  color: var(--ink-primary);
}

.close-btn {
  width: 28px;
  height: 28px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: transparent;
  border: none;
  border-radius: var(--radius-sm);
  color: var(--ink-secondary);
  cursor: pointer;
}

.close-btn:hover {
  color: var(--ink-primary);
  background: var(--surface-hover);
}

.preview-stage {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 16px;
  overflow: auto;
  background: #040507;
}

.poster-live-frame {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  max-height: 62dvh;
  max-width: 100%;
  aspect-ratio: 3 / 4;
  border: 1px solid var(--hairline);
  box-shadow: 0 18px 48px rgba(0, 0, 0, 0.7);
  transition: transform 220ms cubic-bezier(0.22, 1, 0.36, 1);
  will-change: transform;
  overflow: hidden;
  animation: posterEntrance 520ms cubic-bezier(0.22, 1, 0.36, 1) both;
}

.poster-live-canvas {
  width: 100%;
  height: 100%;
  display: block;
}

.poster-foil-sheen {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: radial-gradient(
    circle at var(--sheen-x, 50%) var(--sheen-y, 35%),
    rgba(229, 206, 160, 0.11) 0%,
    rgba(226, 179, 188, 0.04) 28%,
    transparent 62%
  );
  mix-blend-mode: screen;
  transition: opacity 220ms ease-out;
}

.poster-img {
  display: block;
}

.poster-img-overlay {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
  opacity: 0;
  pointer-events: none;
}

.poster-img-overlay.touch-capture {
  opacity: 0.01;
  pointer-events: auto;
  -webkit-touch-callout: default;
  user-select: auto;
  -webkit-user-select: auto;
}

@keyframes posterEntrance {
  from {
    opacity: 0;
    transform: translateY(10px) scale(0.985);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

.mobile-save-tip {
  font-family: var(--font-zh);
  font-size: 11px;
  color: var(--ink-accent);
  text-align: center;
}

.loading-state,
.error-state {
  font-family: var(--font-mono);
  font-size: 10.5px;
  letter-spacing: 0.14em;
  color: var(--ink-secondary);
}

.error-state {
  color: #df8a58;
}

.modal-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 13px 18px;
  border-top: 1px solid var(--hairline-subtle);
}

.footer-hint {
  font-family: var(--font-zh);
  font-size: 10.5px;
  color: var(--ink-muted);
}

.footer-actions {
  display: inline-flex;
  gap: 8px;
  flex-shrink: 0;
}

.btn-secondary,
.btn-primary {
  height: 38px;
  padding: 0 18px;
  border-radius: var(--radius-xs);
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.14em;
  cursor: pointer;
  transition:
    background-color var(--dur-hover) ease-out,
    border-color var(--dur-hover) ease-out,
    color var(--dur-hover) ease-out,
    transform var(--dur-press) ease-out;
}

.btn-secondary:not(:disabled):active,
.btn-primary:not(:disabled):active {
  transform: scale(0.96);
}

.btn-secondary {
  background: transparent;
  border: 1px solid var(--hairline);
  color: var(--ink-secondary);
}

.btn-secondary:hover {
  color: var(--ink-primary);
  border-color: var(--hairline-strong);
}

.btn-primary {
  background: var(--ink-cold);
  border: 1px solid var(--ink-cold);
  color: var(--bg-void);
  font-weight: 500;
}

.btn-primary:hover:not(:disabled) {
  background: var(--ink-accent);
  border-color: var(--ink-accent);
}

.btn-primary:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.modal-fade-enter-active,
.modal-fade-leave-active {
  transition: opacity 180ms var(--ease-instrument);
}

.modal-fade-enter-from,
.modal-fade-leave-to {
  opacity: 0;
}

@media (max-width: 720px) {
  .modal-backdrop {
    padding: max(10px, env(safe-area-inset-top)) 10px max(10px, env(safe-area-inset-bottom));
  }

  .modal-shell {
    max-height: 100%;
  }

  .modal-footer {
    flex-direction: column;
    align-items: stretch;
  }

  .footer-actions {
    display: flex;
    flex-wrap: wrap;
  }

  .footer-actions button {
    flex: 1 1 auto;
    min-height: 44px;
  }

  .footer-hint {
    font-size: 10px;
  }
}
</style>
