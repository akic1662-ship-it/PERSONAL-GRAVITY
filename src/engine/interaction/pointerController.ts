import type { CelestialBody, CelestialBodyId, Vec2 } from '../../types/universe'
import type { CameraController } from './cameraController'
import { setCursorMorphOverride, tactileOrbitPull } from './cursorState'

export type PointerInteractionMode = 'idle' | 'pan' | 'inspect' | 'pinch'

export interface PointerControllerHost {
  getBodies(): CelestialBody[]
  selectBody(id: CelestialBodyId | null): void
  setHoveredBody(id: CelestialBodyId | null): void
  onCursorStyleChange(cursor: string): void
}

interface TrackedPointer {
  id: number
  x: number
  y: number
}

/**
 * Pure observation pointer controller for PERSONAL GRAVITY.
 * Strict interaction contract:
 *   - Clicking/pressing a celestial body selects it for inspection (never drags or alters physics).
 *   - Dragging empty background pans the camera view (single-finger pan on mobile).
 *   - Mouse wheel / trackpad / two-finger touch pinch zooms the camera view.
 */
export class PointerController {
  private canvas: HTMLCanvasElement
  private camera: CameraController
  private host: PointerControllerHost

  private activePointers = new Map<number, TrackedPointer>()
  private mode: PointerInteractionMode = 'idle'
  private primaryPointerId: number | null = null

  private downScreen: Vec2 = { x: 0, y: 0 }
  private lastScreen: Vec2 = { x: 0, y: 0 }
  private hasMovedBeyondClick = false

  private lastPinchDistance = 0
  private lastPinchMid: Vec2 = { x: 0, y: 0 }

  constructor(canvas: HTMLCanvasElement, camera: CameraController, host: PointerControllerHost) {
    this.canvas = canvas
    this.camera = camera
    this.host = host
    this.attach()
  }

  public getMode(): PointerInteractionMode {
    return this.mode
  }

  public attach(): void {
    this.canvas.addEventListener('pointerdown', this.handlePointerDown)
    window.addEventListener('pointermove', this.handlePointerMove)
    window.addEventListener('pointerup', this.handlePointerUp)
    window.addEventListener('pointercancel', this.handlePointerUp)
    this.canvas.addEventListener('wheel', this.handleWheel, { passive: false })
  }

  public destroy(): void {
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown)
    window.removeEventListener('pointermove', this.handlePointerMove)
    window.removeEventListener('pointerup', this.handlePointerUp)
    window.removeEventListener('pointercancel', this.handlePointerUp)
    this.canvas.removeEventListener('wheel', this.handleWheel)
    this.activePointers.clear()
  }

  private getLocalCoords(e: PointerEvent | WheelEvent): Vec2 {
    const rect = this.canvas.getBoundingClientRect()
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    }
  }

  private hitTestBody(screenPt: Vec2, isTouch: boolean): CelestialBody | null {
    const bodies = this.host.getBodies()
    const zoom = this.camera.state.zoom
    let closest: CelestialBody | null = null
    let closestScore = Infinity

    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i]!
      const pos = this.camera.worldToScreen(b.position.x, b.position.y)
      const dist = Math.hypot(screenPt.x - pos.x, screenPt.y - pos.y)
      const visualR = b.radius * zoom
      const minHit = isTouch ? 28 : 18
      const hitRadius = Math.max(minHit, visualR * 1.45)

      if (dist <= hitRadius && dist < closestScore) {
        closest = b
        closestScore = dist
      }
    }

    return closest
  }

  private handlePointerDown = (e: PointerEvent): void => {
    if (e.button !== 0 && e.pointerType === 'mouse') return

    const pt = this.getLocalCoords(e)
    this.activePointers.set(e.pointerId, { id: e.pointerId, x: pt.x, y: pt.y })

    try {
      this.canvas.setPointerCapture(e.pointerId)
    } catch {
      // Ignore synthetic events without capture support
    }

    // Two-finger pinch zoom & camera pan on touch devices
    if (this.activePointers.size === 2) {
      this.mode = 'pinch'
      const [p1, p2] = Array.from(this.activePointers.values())
      this.lastPinchDistance = Math.hypot(p2!.x - p1!.x, p2!.y - p1!.y)
      this.lastPinchMid = { x: (p1!.x + p2!.x) * 0.5, y: (p1!.y + p2!.y) * 0.5 }
      return
    }

    if (this.activePointers.size > 2) return

    const isTouch = e.pointerType === 'touch'
    this.primaryPointerId = e.pointerId
    this.downScreen = { ...pt }
    this.lastScreen = { ...pt }
    this.hasMovedBeyondClick = false

    // Pressing on a celestial body triggers inspection selection & allows gentle tactile nudging
    const hitBody = this.hitTestBody(pt, isTouch)
    if (hitBody) {
      this.mode = 'inspect'
      tactileOrbitPull.id = hitBody.id
      tactileOrbitPull.isDragging = false
      this.host.onCursorStyleChange('pointer')
      return
    }

    // Dragging empty background pans the observatory camera
    this.mode = 'pan'
    this.host.onCursorStyleChange('grabbing')
  }

  private handlePointerMove = (e: PointerEvent): void => {
    const pt = this.getLocalCoords(e)
    const tracked = this.activePointers.get(e.pointerId)
    if (tracked) {
      tracked.x = pt.x
      tracked.y = pt.y
    }

    // Multi-touch pinch zoom + pan
    if (this.mode === 'pinch' && this.activePointers.size >= 2) {
      const [p1, p2] = Array.from(this.activePointers.values())
      const dist = Math.hypot(p2!.x - p1!.x, p2!.y - p1!.y)
      const mid = { x: (p1!.x + p2!.x) * 0.5, y: (p1!.y + p2!.y) * 0.5 }

      if (this.lastPinchDistance > 8 && dist > 8) {
        const zoomFactor = dist / this.lastPinchDistance
        this.camera.zoomAtScreenPoint(zoomFactor, mid.x, mid.y, true)
      }

      const panDx = mid.x - this.lastPinchMid.x
      const panDy = mid.y - this.lastPinchMid.y
      this.camera.panByScreenDelta(panDx, panDy)

      this.lastPinchDistance = dist
      this.lastPinchMid = mid
      return
    }

    // Hover feedback when idle
    if (this.mode === 'idle') {
      if (e.pointerType !== 'touch') {
        const hovered = this.hitTestBody(pt, false)
        this.host.setHoveredBody(hovered ? hovered.id : null)
        this.host.onCursorStyleChange(hovered ? 'pointer' : 'grab')
      }
      return
    }

    if (e.pointerId !== this.primaryPointerId) return

    const totalMoved = Math.hypot(pt.x - this.downScreen.x, pt.y - this.downScreen.y)
    if (totalMoved > 5) {
      this.hasMovedBeyondClick = true
    }

    const dx = pt.x - this.lastScreen.x
    const dy = pt.y - this.lastScreen.y
    this.lastScreen = { ...pt }

    if (this.mode === 'inspect' && this.hasMovedBeyondClick && tactileOrbitPull.id) {
      tactileOrbitPull.isDragging = true
      setCursorMorphOverride('orbit-drag')
      const z = Math.max(0.25, this.camera.state.zoom)
      const nextX = tactileOrbitPull.offsetX + dx / z
      const nextY = tactileOrbitPull.offsetY + dy / z
      const mag = Math.hypot(nextX, nextY)
      const maxPull = 140
      if (mag > maxPull) {
        tactileOrbitPull.offsetX = (nextX / mag) * maxPull
        tactileOrbitPull.offsetY = (nextY / mag) * maxPull
      } else {
        tactileOrbitPull.offsetX = nextX
        tactileOrbitPull.offsetY = nextY
      }
      return
    }

    // Only empty-space drag pans the camera
    if (this.mode === 'pan') {
      this.camera.panByScreenDelta(dx, dy)
    }
  }

  private handlePointerUp = (e: PointerEvent): void => {
    this.activePointers.delete(e.pointerId)

    if (this.mode === 'pinch') {
      if (this.activePointers.size < 2) {
        this.mode = 'idle'
        this.primaryPointerId = null
      }
      return
    }

    if (e.pointerId !== this.primaryPointerId) return

    if (this.mode === 'inspect') {
      if (!this.hasMovedBeyondClick && tactileOrbitPull.id) {
        this.host.selectBody(tactileOrbitPull.id as CelestialBodyId)
      }
      tactileOrbitPull.isDragging = false
      setCursorMorphOverride(null)
    }

    // Clicking empty background without dragging dismisses the inspector
    if (this.mode === 'pan' && !this.hasMovedBeyondClick) {
      this.host.selectBody(null)
    }

    this.mode = 'idle'
    this.primaryPointerId = null

    if (e.pointerType !== 'touch') {
      const pt = this.getLocalCoords(e)
      const hovered = this.hitTestBody(pt, false)
      this.host.setHoveredBody(hovered ? hovered.id : null)
      this.host.onCursorStyleChange(hovered ? 'pointer' : 'grab')
    } else {
      this.host.onCursorStyleChange('default')
    }
  }

  private handleWheel = (e: WheelEvent): void => {
    e.preventDefault()
    const pt = this.getLocalCoords(e)
    const clampedDelta = Math.max(-120, Math.min(120, e.deltaY))
    const factor = Math.exp(-clampedDelta * 0.0018)
    this.camera.zoomAtScreenPoint(factor, pt.x, pt.y, false)
  }
}
