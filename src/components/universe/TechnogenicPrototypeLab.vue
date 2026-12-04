<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { Application } from 'pixi.js'
import { CELESTIAL_BODY_MAP } from '../../data/celestialBodies'
import {
  TECHNOGENIC_BODY_LIST,
  TECHNOGENIC_BODY_SPECS,
  type TechnogenicBodySpec,
} from '../../data/technogenicBodies'
import {
  DEFAULT_MOTION_CONFIG,
  createTechnogenicClocks,
  updateTechnogenicClocks,
} from '../../engine/motion/motionConfig'
import { TechnogenicGpuBodyRig } from '../../engine/rendering/shaders/technogenicBodyShader'
import { renderTechnogenicBodyOverlay } from '../../engine/rendering/technogenicOverlayRenderer'
import type { CelestialBodyId } from '../../types/universe'

const emit = defineEmits<{
  (e: 'close'): void
}>()

const webglHostRef = ref<HTMLDivElement | null>(null)
const overlayCanvasRef = ref<HTMLCanvasElement | null>(null)
const isRunning = ref(true)
const focusedId = ref<CelestialBodyId | null>(null)
const webglReady = ref(false)
const elapsedReadout = ref('00.0s')

let app: Application | null = null
let gpuRig: TechnogenicGpuBodyRig | null = null
let rafId: number | null = null
let resizeObserver: ResizeObserver | null = null
let destroyed = false
let visualTime = 0
let lastFrameMs = 0
let width = 1280
let height = 800
let dpr = 1
const clocks = createTechnogenicClocks()
const reducedMotion =
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

interface SpecimenLayout {
  spec: TechnogenicBodySpec
  x: number
  y: number
  radius: number
  phase: number
}

function computeLayouts(): SpecimenLayout[] {
  const solo = focusedId.value
  const padTop = 92
  const padBottom = 86
  const usableW = Math.max(320, width - 64)
  const usableH = Math.max(260, height - padTop - padBottom)

  if (solo) {
    const spec = TECHNOGENIC_BODY_SPECS[solo]
    const r = Math.max(54, Math.min(138, Math.min(usableW, usableH) * 0.24))
    return [
      {
        spec,
        x: width * 0.5,
        y: padTop + usableH * 0.48,
        radius: r,
        phase: spec.shaderIndex * 0.9,
      },
    ]
  }

  // 7-specimen gallery: 4 on top row (AU, CO, CR, AC), 3 centered on bottom row (SE, EX, ME)
  const isNarrow = width < 760
  const layouts: SpecimenLayout[] = []

  if (isNarrow) {
    const cols = 2
    const rows = 4
    const cellW = usableW / cols
    const cellH = usableH / rows
    const r = Math.max(24, Math.min(42, Math.min(cellW, cellH) * 0.23))
    TECHNOGENIC_BODY_LIST.forEach((spec, idx) => {
      const col = idx % cols
      const row = Math.floor(idx / cols)
      const rowCount = row === 3 ? 1 : cols
      const offsetX = rowCount === 1 ? width * 0.5 : 32 + cellW * (col + 0.5)
      layouts.push({
        spec,
        x: offsetX,
        y: padTop + cellH * (row + 0.44),
        radius: r,
        phase: idx * 0.85,
      })
    })
  } else {
    const topCols = 4
    const botCols = 3
    const rowH = usableH * 0.5
    const topCellW = usableW / topCols
    const botCellW = usableW / botCols
    const r = Math.max(38, Math.min(62, Math.min(topCellW * 0.21, rowH * 0.22)))

    TECHNOGENIC_BODY_LIST.forEach((spec, idx) => {
      if (idx < 4) {
        layouts.push({
          spec,
          x: 32 + topCellW * (idx + 0.5),
          y: padTop + rowH * 0.45,
          radius: r,
          phase: idx * 0.85,
        })
      } else {
        const bIdx = idx - 4
        const botSpan = botCellW * 0.86
        const startX = width * 0.5 - botSpan
        layouts.push({
          spec,
          x: startX + bIdx * botSpan,
          y: padTop + rowH + rowH * 0.44,
          radius: r,
          phase: idx * 0.85,
        })
      }
    })
  }

  return layouts
}

function syncCanvasSize(): void {
  const host = webglHostRef.value
  const canvas = overlayCanvasRef.value
  if (!host || !canvas) return
  const rect = host.getBoundingClientRect()
  width = Math.max(1, Math.floor(rect.width))
  height = Math.max(1, Math.floor(rect.height))
  dpr = Math.min(window.devicePixelRatio || 1, 2)

  canvas.width = Math.floor(width * dpr)
  canvas.height = Math.floor(height * dpr)
  canvas.style.width = `${width}px`
  canvas.style.height = `${height}px`

  if (app && webglReady.value) {
    app.renderer.resize(width, height)
  }
}

function drawOverlay(layouts: SpecimenLayout[]): void {
  const canvas = overlayCanvasRef.value
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  ctx.save()
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, width, height)

  // Subtle architectural laboratory grid background if WebGL isn't ready
  if (!webglReady.value) {
    ctx.fillStyle = '#06070a'
    ctx.fillRect(0, 0, width, height)
  }

  // Restrained observatory grid ticks in specimen bay
  ctx.strokeStyle = 'rgba(216, 224, 236, 0.045)'
  ctx.lineWidth = 1
  const gridStep = 64
  ctx.beginPath()
  for (let gx = gridStep; gx < width; gx += gridStep) {
    ctx.moveTo(gx, 72)
    ctx.lineTo(gx, height - 68)
  }
  for (let gy = 96; gy < height - 68; gy += gridStep) {
    ctx.moveTo(24, gy)
    ctx.lineTo(width - 24, gy)
  }
  ctx.stroke()

  for (let i = 0; i < layouts.length; i++) {
    const item = layouts[i]!
    const { spec, x, y, radius } = item
    const bodyMeta = CELESTIAL_BODY_MAP[spec.id]
    const isSolo = focusedId.value === spec.id

    // Specimen plate subtle registration corner ticks
    const bayR = radius * 2.58
    ctx.strokeStyle = 'rgba(220, 226, 234, 0.09)'
    ctx.lineWidth = 0.8
    const tick = 8
    for (const [sx, sy] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ] as const) {
      const cx = x + sx * bayR
      const cy = y + sy * bayR * 0.92
      ctx.beginPath()
      ctx.moveTo(cx, cy - sy * tick)
      ctx.lineTo(cx, cy)
      ctx.lineTo(cx - sx * tick, cy)
      ctx.stroke()
    }

    // Render Layers 4–6 (plus 2D sphere fallback if WebGL unavailable)
    renderTechnogenicBodyOverlay(
      ctx,
      {
        id: spec.id,
        x,
        y,
        radius,
        phase: item.phase,
        luminosity: 0.95,
        hierarchyRank: isSolo ? 0 : 1,
        selected: isSolo,
        hovered: false,
        velocityX: spec.id === 'EX' ? 28 : 0,
        velocityY: spec.id === 'EX' ? -14 : 0,
        alphaScale: 1,
        detailLevel: 1.0,
        renderSphereFallback2D: !webglReady.value,
      },
      clocks,
    )

    // Crisp museum-grade specimen caption beneath each bay (Chinese-first)
    const labelY = y + radius * (isSolo ? 2.5 : 2.64)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'top'

    ctx.font = '500 13px "Noto Sans SC", "PingFang SC", "Hiragino Sans GB", sans-serif'
    ctx.fillStyle = spec.coreHex
    ctx.fillText(bodyMeta.nameZh, x, labelY)

    ctx.font = '400 9.5px "IBM Plex Mono", monospace'
    ctx.fillStyle = 'rgba(208, 214, 224, 0.56)'
    ctx.fillText(`${bodyMeta.displayCode} · ${bodyMeta.nameEn}`, x, labelY + 18)

    if (isSolo) {
      ctx.font = '400 11.5px "Noto Sans SC", "PingFang SC", "Hiragino Sans GB", sans-serif'
      ctx.fillStyle = 'rgba(226, 230, 238, 0.78)'
      ctx.fillText(bodyMeta.meaning, x, labelY + 36)
      ctx.font = '400 9.5px "IBM Plex Mono", monospace'
      ctx.fillStyle = 'rgba(180, 188, 200, 0.48)'
      ctx.fillText(spec.specSummary, x, labelY + 56)
    }
  }

  ctx.restore()
}

function handleCanvasClick(e: MouseEvent): void {
  const canvas = overlayCanvasRef.value
  if (!canvas) return
  const rect = canvas.getBoundingClientRect()
  const mx = e.clientX - rect.left
  const my = e.clientY - rect.top

  if (focusedId.value) {
    focusedId.value = null
    return
  }

  const layouts = computeLayouts()
  for (const item of layouts) {
    if (Math.hypot(mx - item.x, my - item.y) <= item.radius * 2.5) {
      focusedId.value = item.spec.id
      return
    }
  }
}

async function initPixi(): Promise<void> {
  const host = webglHostRef.value
  if (!host || destroyed) return
  try {
    const nextApp = new Application()
    await nextApp.init({
      width,
      height,
      background: '#06070a',
      backgroundAlpha: 1,
      antialias: true,
      resolution: Math.min(window.devicePixelRatio || 1, 1.75),
      autoDensity: true,
      autoStart: false,
      preference: 'webgl',
      powerPreference: 'high-performance',
    })
    if (destroyed) {
      nextApp.destroy(true, { children: true })
      return
    }
    nextApp.canvas.style.position = 'absolute'
    nextApp.canvas.style.inset = '0'
    nextApp.canvas.style.width = '100%'
    nextApp.canvas.style.height = '100%'
    nextApp.canvas.style.display = 'block'
    host.appendChild(nextApp.canvas)

    const rig = new TechnogenicGpuBodyRig()
    nextApp.stage.addChild(rig.container)

    app = nextApp
    gpuRig = rig
    webglReady.value = true
  } catch (err) {
    console.warn('[TechnogenicPrototypeLab] WebGL unavailable, using 2D fallback:', err)
    webglReady.value = false
  }
}

function startLoop(): void {
  lastFrameMs = performance.now()
  let lastUiUpdate = 0

  const tick = (nowMs: number) => {
    if (destroyed) return
    rafId = requestAnimationFrame(tick)

    const rawDt = Math.max(0, (nowMs - lastFrameMs) / 1000)
    lastFrameMs = nowMs
    const dt = Math.min(rawDt, 0.05)

    if (isRunning.value) {
      visualTime += dt
    }

    updateTechnogenicClocks(visualTime, DEFAULT_MOTION_CONFIG, reducedMotion, clocks)
    const layouts = computeLayouts()

    if (webglReady.value && app && gpuRig) {
      gpuRig.updateSpecimens(
        layouts.map((item) => ({
          id: item.spec.id,
          x: item.x,
          y: item.y,
          radius: item.radius,
          phase: item.phase,
          activeBoost: focusedId.value === item.spec.id ? 0.85 : 0.2,
          alpha: 1,
        })),
        clocks,
        1.0,
      )
      app.render()
    }

    drawOverlay(layouts)

    if (nowMs - lastUiUpdate > 150) {
      lastUiUpdate = nowMs
      elapsedReadout.value = `${visualTime.toFixed(1).padStart(4, '0')}s`
    }
  }

  rafId = requestAnimationFrame(tick)
}

onMounted(() => {
  syncCanvasSize()
  if (webglHostRef.value) {
    resizeObserver = new ResizeObserver(() => syncCanvasSize())
    resizeObserver.observe(webglHostRef.value)
  }
  void initPixi()
  startLoop()
})

onBeforeUnmount(() => {
  destroyed = true
  if (rafId !== null) cancelAnimationFrame(rafId)
  resizeObserver?.disconnect()
  gpuRig?.destroy()
  gpuRig = null
  if (app) {
    app.canvas.remove()
    app.destroy(true, { children: true })
    app = null
  }
})
</script>

<template>
  <section id="technogenic-prototype-lab" class="proto-lab" aria-label="Technogenic Celestial Bodies V2 Material Prototypes">
    <div ref="webglHostRef" class="proto-webgl-host" />
    <canvas ref="overlayCanvasRef" class="proto-overlay-canvas" @click="handleCanvasClick" />

    <header class="proto-header">
      <div class="proto-title-group">
        <span class="proto-eyebrow">TECHNOGENIC CELESTIAL BODIES · V2 MATERIAL PROTOTYPES</span>
        <h1 class="proto-title">6-LAYER PROCEDURAL HOLOGRAPHIC SPECIMENS</h1>
      </div>

      <div class="proto-actions">
        <span class="proto-clock">T+{{ elapsedReadout }}</span>
        <button
          id="btn-proto-toggle-play"
          type="button"
          class="proto-btn"
          @click="isRunning = !isRunning"
        >
          {{ isRunning ? 'PAUSE' : 'PLAY' }}
        </button>
        <button
          v-if="focusedId"
          id="btn-proto-all"
          type="button"
          class="proto-btn accent"
          @click="focusedId = null"
        >
          ALL 7 SPECIMENS
        </button>
        <button
          id="btn-proto-close"
          type="button"
          class="proto-btn"
          @click="emit('close')"
        >
          RETURN TO UNIVERSE
        </button>
      </div>
    </header>

    <footer class="proto-footer">
      <div class="proto-selector-bar">
        <button
          type="button"
          class="spec-chip"
          :class="{ active: focusedId === null }"
          @click="focusedId = null"
        >
          ALL (7)
        </button>
        <button
          v-for="spec in TECHNOGENIC_BODY_LIST"
          :key="spec.id"
          :id="`btn-spec-${spec.id}`"
          type="button"
          class="spec-chip"
          :class="{ active: focusedId === spec.id }"
          @click="focusedId = focusedId === spec.id ? null : spec.id"
        >
          <span class="spec-dot" :style="{ background: spec.coreHex }" />
          <span>{{ CELESTIAL_BODY_MAP[spec.id].nameZh }}</span>
        </button>
      </div>
      <span class="proto-hint">
        CORE · DUAL-SHELL · DIGITAL GRID · MECHANICAL RINGS · SIGNAL · MICRO-SATELLITES
      </span>
    </footer>
  </section>
</template>

<style scoped>
.proto-lab {
  position: fixed;
  inset: 0;
  z-index: 40;
  background: #06070a;
  overflow: hidden;
  user-select: none;
}

.proto-webgl-host,
.proto-overlay-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
}

.proto-overlay-canvas {
  cursor: pointer;
}

.proto-header {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 42;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 18px 26px;
  pointer-events: none;
}

.proto-title-group {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.proto-eyebrow {
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.22em;
  color: rgba(212, 188, 150, 0.78);
}

.proto-title {
  margin: 0;
  font-family: var(--font-mono);
  font-size: 13px;
  font-weight: 500;
  letter-spacing: 0.16em;
  color: rgba(242, 244, 248, 0.92);
}

.proto-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  pointer-events: auto;
}

.proto-clock {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.12em;
  color: rgba(188, 196, 210, 0.65);
  margin-right: 6px;
}

.proto-btn {
  padding: 7px 13px;
  border-radius: 999px;
  border: 1px solid rgba(216, 224, 236, 0.18);
  background: rgba(10, 12, 18, 0.72);
  color: rgba(232, 236, 244, 0.88);
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.14em;
  cursor: pointer;
  backdrop-filter: blur(10px);
  transition: border-color 180ms ease, color 180ms ease;
}

.proto-btn:hover {
  border-color: rgba(236, 214, 180, 0.55);
  color: #fff;
}

.proto-btn.accent {
  border-color: rgba(226, 188, 138, 0.5);
  color: #f2d5ac;
}

.proto-footer {
  position: fixed;
  bottom: 16px;
  left: 24px;
  right: 24px;
  z-index: 42;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  pointer-events: none;
}

.proto-selector-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  pointer-events: auto;
}

.spec-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 11px;
  border-radius: 999px;
  border: 1px solid rgba(210, 218, 232, 0.16);
  background: rgba(10, 12, 18, 0.76);
  color: rgba(210, 218, 232, 0.78);
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.12em;
  cursor: pointer;
  transition: all 160ms ease;
}

.spec-chip.active,
.spec-chip:hover {
  border-color: rgba(232, 206, 168, 0.58);
  color: #ffffff;
  background: rgba(24, 28, 38, 0.88);
}

.spec-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
}

.proto-hint {
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.18em;
  color: rgba(182, 190, 204, 0.48);
}

@media (max-width: 820px) {
  .proto-hint,
  .proto-clock {
    display: none;
  }
  .proto-header {
    padding: 12px 14px;
  }
  .proto-title {
    font-size: 11px;
  }
}
</style>
