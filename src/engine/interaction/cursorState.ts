import { ref } from 'vue'

export type CursorMorphState = 'default' | 'hover' | 'hold' | 'orbit-drag' | 'input' | 'idle'

export const cursorMorphState = ref<CursorMorphState>('default')
export const cursorHoldProgress = ref<number>(0)

export const cursorMassPoint = {
  x: -9999,
  y: -9999,
  active: false,
  isHolding: false,
}

let manualOverride: CursorMorphState | null = null

export function setCursorMorphOverride(state: CursorMorphState | null): void {
  manualOverride = state
  if (state) {
    cursorMorphState.value = state
  } else {
    cursorMorphState.value = 'default'
  }
}

export function getCursorMorphOverride(): CursorMorphState | null {
  return manualOverride
}

export function setCursorHoldProgress(progress: number): void {
  cursorHoldProgress.value = Math.max(0, Math.min(1, progress))
  cursorMassPoint.isHolding = progress > 0.01
}

export const tactileOrbitPull: {
  id: string | null
  isDragging: boolean
  offsetX: number
  offsetY: number
  velX: number
  velY: number
} = {
  id: null,
  isDragging: false,
  offsetX: 0,
  offsetY: 0,
  velX: 0,
  velY: 0,
}

