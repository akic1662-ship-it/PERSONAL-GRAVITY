import type { CameraState, CelestialBody, Vec2 } from '../../types/universe'

export const CAMERA_LIMITS = {
  MIN_ZOOM: 0.28,
  MAX_ZOOM: 3.2,
  SMOOTHING: 0.16,
} as const

export class CameraController {
  public state: CameraState
  private compactOverview = false
  public setCompactOverview(enabled: boolean): void { this.compactOverview = enabled }
  private clampZoom(z: number): number {
    return clampZoom(z, this.compactOverview ? 0.08 : CAMERA_LIMITS.MIN_ZOOM)
  }
  private viewportWidth = 1280
  private viewportHeight = 800

  constructor() {
    this.state = {
      x: 0,
      y: 0,
      zoom: 0.92,
      targetX: 0,
      targetY: 0,
      targetZoom: 0.92,
    }
  }

  public setViewport(width: number, height: number): void {
    this.viewportWidth = Math.max(1, width)
    this.viewportHeight = Math.max(1, height)
  }

  public getViewport(): { width: number; height: number } {
    return { width: this.viewportWidth, height: this.viewportHeight }
  }

  /**
   * Smoothly interpolate current camera toward target state each frame.
   */
  public update(dt: number): void {
    const factor = 1 - Math.pow(1 - CAMERA_LIMITS.SMOOTHING, Math.min(dt * 60, 4))
    this.state.x += (this.state.targetX - this.state.x) * factor
    this.state.y += (this.state.targetY - this.state.y) * factor
    this.state.zoom += (this.state.targetZoom - this.state.zoom) * factor
  }

  public screenToWorld(screenX: number, screenY: number): Vec2 {
    const cx = this.viewportWidth * 0.5
    const cy = this.viewportHeight * 0.5
    return {
      x: (screenX - cx) / this.state.zoom + this.state.x,
      y: (screenY - cy) / this.state.zoom + this.state.y,
    }
  }

  public worldToScreen(worldX: number, worldY: number): Vec2 {
    const cx = this.viewportWidth * 0.5
    const cy = this.viewportHeight * 0.5
    return {
      x: (worldX - this.state.x) * this.state.zoom + cx,
      y: (worldY - this.state.y) * this.state.zoom + cy,
    }
  }

  public panByScreenDelta(dx: number, dy: number): void {
    this.state.targetX -= dx / this.state.zoom
    this.state.targetY -= dy / this.state.zoom
    this.state.x -= dx / this.state.zoom
    this.state.y -= dy / this.state.zoom
  }

  /**
   * Zoom multiplicatively while keeping the world point under (screenX, screenY)
   * anchored visually on screen.
   */
  public zoomAtScreenPoint(factor: number, screenX: number, screenY: number, immediate = false): void {
    const prevTargetZoom = this.state.targetZoom
    const nextZoom = this.clampZoom(prevTargetZoom * factor)
    if (Math.abs(nextZoom - prevTargetZoom) < 1e-5) return

    const cx = this.viewportWidth * 0.5
    const cy = this.viewportHeight * 0.5
    const worldX = (screenX - cx) / prevTargetZoom + this.state.targetX
    const worldY = (screenY - cy) / prevTargetZoom + this.state.targetY

    this.state.targetZoom = nextZoom
    this.state.targetX = worldX - (screenX - cx) / nextZoom
    this.state.targetY = worldY - (screenY - cy) / nextZoom

    if (immediate) {
      this.state.zoom = this.state.targetZoom
      this.state.x = this.state.targetX
      this.state.y = this.state.targetY
    }
  }

  public zoomByStep(direction: 1 | -1): void {
    const factor = direction > 0 ? 1.22 : 1 / 1.22
    this.zoomAtScreenPoint(factor, this.viewportWidth * 0.5, this.viewportHeight * 0.5, false)
  }

  public setZoom(zoom: number): void {
    this.state.targetZoom = this.clampZoom(zoom)
  }

  /**
   * Frame all current celestial bodies comfortably inside the viewport with generous
   * breathing room and optional signature camera composition offset/zoom bias.
   */
  public fitToBodies(
    bodies: readonly CelestialBody[],
    immediate = false,
    composition?: { offsetX: number; offsetY: number; zoomMultiplier: number },
  ): void {
    if (bodies.length === 0) {
      this.resetView(immediate)
      return
    }

    let minX = Infinity
    let maxX = -Infinity
    let minY = Infinity
    let maxY = -Infinity

    for (const b of bodies) {
      const pad = b.radius * 2.2 + 34
      if (b.position.x - pad < minX) minX = b.position.x - pad
      if (b.position.x + pad > maxX) maxX = b.position.x + pad
      if (b.position.y - pad < minY) minY = b.position.y - pad
      if (b.position.y + pad > maxY) maxY = b.position.y + pad
    }

    const spanX = Math.max(340, maxX - minX)
    const spanY = Math.max(340, maxY - minY)
    const isMobile = this.viewportWidth < 720
    const isFullscreenMobile = isMobile && this.viewportHeight >= 600
    const usableW = this.viewportWidth * (isMobile ? 0.86 : 0.78)
    const usableH = this.compactOverview ? Math.max(1, this.viewportHeight - 48) * 0.86 : this.viewportHeight * (isMobile ? (isFullscreenMobile ? 0.64 : 0.74) : 0.78)

    const zoomMul = this.compactOverview ? Math.min(1, composition?.zoomMultiplier ?? 1) : composition?.zoomMultiplier ?? 1.0
    const rawFit = Math.min(usableW / spanX, usableH / spanY, 1.24) * zoomMul
    const fitZoom = this.clampZoom(rawFit)

    const offX = (composition?.offsetX ?? 0) * (isMobile ? 0.35 : 1.0)
    const offY = (composition?.offsetY ?? 0) * (isMobile ? 0.35 : 1.0)
    const centerX = (minX + maxX) * 0.5 + offX
    const centerY = (minY + maxY) * 0.5 + offY + (this.compactOverview ? 24 / fitZoom : isFullscreenMobile ? 55 : isMobile ? 28 : 0)

    this.state.targetX = centerX
    this.state.targetY = centerY
    this.state.targetZoom = this.compactOverview ? fitZoom : isMobile ? Math.max(0.26, fitZoom) : Math.max(0.56, fitZoom)

    if (immediate) {
      this.state.x = this.state.targetX
      this.state.y = this.state.targetY
      this.state.zoom = this.state.targetZoom
    }
  }

  public resetView(immediate = false): void {
    const minDim = Math.min(this.viewportWidth, this.viewportHeight)
    const defaultZoom = this.clampZoom(Math.min(1.0, minDim / 960))
    this.state.targetX = 0
    this.state.targetY = 0
    this.state.targetZoom = defaultZoom
    if (immediate) {
      this.state.x = 0
      this.state.y = 0
      this.state.zoom = defaultZoom
    }
  }
}

function clampZoom(z: number, minimum: number = CAMERA_LIMITS.MIN_ZOOM): number {
  return Math.max(minimum, Math.min(CAMERA_LIMITS.MAX_ZOOM, z))
}
