<script setup lang="ts">
import type { PortraitResultV4 } from '../../engine/profile/innerPortraitMatcher'
import { portraitCosmicIdV4 } from '../../engine/profile/universeBindingV4'

import { computed, ref, watch } from 'vue'
import { renderPersonalGravityPoster } from '../../engine/rendering/shareCardRenderer'
import type { PortraitResult } from '../../types/portraitV3'
import { portraitCosmicIdV3 } from '../../engine/profile/universeBindingV3'
import type { PersonalGravityResult } from '../../types/profile'
import type { PublicShareSnapshot } from '../../types/share'

const props = defineProps<{
  open: boolean
  result: PersonalGravityResult | null
  portraitV4?: PortraitResultV4 | null
  portraitV3?: PortraitResult | null
  sharedSnapshot?: PublicShareSnapshot | null
}>()

const emit = defineEmits<{
  (e: 'close'): void
}>()

const isRendering = ref(false)
const previewUrl = ref<string | null>(null)
const errorMsg = ref<string | null>(null)
const saveFeedback = ref<string | null>(null)
const canNativeFileShare = ref(false)

let renderedCanvas: HTMLCanvasElement | null = null
let renderedBlob: Blob | null = null

const ua = typeof navigator !== 'undefined' ? navigator.userAgent : ''
const isWeChat = /MicroMessenger/i.test(ua)
const isIOS = /iPhone|iPad|iPod/i.test(ua)
const isMobileDevice =
  isIOS || /Android|Mobile/i.test(ua) || (typeof window !== 'undefined' && window.innerWidth < 720)

const activeTitle = computed(() => {
  if (props.portraitV4) return `INNER PORTRAIT · ${portraitCosmicIdV4(props.portraitV4)}`
  if (props.portraitV3) return `INNER PORTRAIT · ${portraitCosmicIdV3(props.portraitV3)}`
  if (props.result) return `${props.result.signature.name} · ${props.result.share.cosmicId}`
  if (props.sharedSnapshot) {
    return `${props.sharedSnapshot.signature.name} · ${props.sharedSnapshot.cosmicId}`
  }
  return ''
})

const activeCosmicId = computed(
  () => props.portraitV4 ? portraitCosmicIdV4(props.portraitV4) : props.portraitV3 ? portraitCosmicIdV3(props.portraitV3) : props.result?.share.cosmicId ?? props.sharedSnapshot?.cosmicId ?? 'archive',
)

const activeKey = computed(() =>
  props.portraitV4 ? `v4:${activeCosmicId.value}:${props.portraitV4.selectedLyricId}` : props.portraitV3 ? `v3:${activeCosmicId.value}` : props.result ? `res:${props.result.share.cosmicId}` : props.sharedSnapshot ? `snap:${props.sharedSnapshot.cosmicId}` : '',
)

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
  if (!props.portraitV4 && !props.portraitV3 && !props.result && !props.sharedSnapshot) return

  isRendering.value = true
  errorMsg.value = null
  saveFeedback.value = null
  canNativeFileShare.value = false

  try {
    const canvas = await renderPersonalGravityPoster(props.portraitV4
      ? { kind: 'v4', result: props.portraitV4 }
      : props.portraitV3
      ? { kind: 'v3', result: props.portraitV3 }
      : props.result
        ? { kind: 'result', result: props.result }
        : { kind: 'snapshot', snapshot: props.sharedSnapshot! })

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
        title: `PERSONAL GRAVITY · ${activeCosmicId.value}`,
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
      v-if="open && (portraitV4 || portraitV3 || result || sharedSnapshot)"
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
            <span class="modal-kicker">HD POSTER · 1080 × 1920 PNG</span>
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
            <img
              id="poster-preview-img"
              :src="previewUrl"
              :alt="`Personal Gravity Poster ${activeCosmicId}`"
              class="poster-img"
            />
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
            {{ saveFeedback || '以原始测试结果确定性生成 · 不含页面控制栏' }}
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

.poster-img {
  max-height: 62dvh;
  max-width: 100%;
  width: auto;
  height: auto;
  display: block;
  border: 1px solid var(--hairline);
  box-shadow: 0 18px 48px rgba(0, 0, 0, 0.7);
  -webkit-touch-callout: default;
  user-select: auto;
  -webkit-user-select: auto;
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
