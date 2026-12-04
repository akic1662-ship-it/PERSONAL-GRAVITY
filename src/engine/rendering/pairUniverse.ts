import { CELESTIAL_BODY_MAP } from '../../data/celestialBodies'
import { GRAVITY_ORDER_V3 } from '../../data/gravityScoringMatrixV3'
import type { Connection, Invitation, PairStyle } from '../profile/pairing'
import { relationshipQuote } from '../profile/pairing'
import { V3_BODY_FOR_PULL } from '../profile/universeBindingV3'
import { createSeededRandom } from '../generator/seedRandom'

export const PAIR_METRICS = [
  ['resonance', 'GRAVITY RESONANCE', '引力共振'],
  ['complement', 'GRAVITY COMPLEMENT', '引力互补'],
  ['tension', 'GRAVITY TENSION', '引力张力'],
  ['sharedOrbit', 'SHARED ORBIT', '共同轨道'],
] as const

export function drawPairUniverse(ctx: CanvasRenderingContext2D, width: number, height: number,
  invitation: Invitation, connection: Connection, time = 0): void {
  const rng = createSeededRandom(connection.relationshipId)
  const s = Math.min(width, height) / 400
  ctx.fillStyle = '#080b11'
  ctx.fillRect(0, 0, width, height)
  for (let i = 0; i < 125; i++) {
    ctx.fillStyle = `rgba(213,224,238,${rng.range(0.06, 0.37)})`
    ctx.fillRect(rng.range(0, width), rng.range(0, height), Math.max(1, s), Math.max(1, s))
  }
  const cx = width / 2
  const cy = height / 2
  const resonance = connection.relationship.metrics.resonance
  const distance = width * (0.22 - resonance / 1700)
  const centers = [cx - distance, cx + distance]
  const colors = ['#e5b98a', '#a5c1d0']
  ctx.lineWidth = Math.max(0.6, s)
  ctx.strokeStyle = 'rgba(218,206,195,.22)'
  ctx.beginPath()
  ctx.moveTo(centers[0]!, cy)
  ctx.bezierCurveTo(cx, cy - height * .31, cx, cy + height * .31, centers[1]!, cy)
  ctx.stroke()
  for (const [side, snapshot] of [invitation.snapshot, connection.snapshot].entries()) {
    const x = centers[side]!
    for (const [i, pull] of GRAVITY_ORDER_V3.entries()) {
      const score = snapshot.distribution[pull]
      const rx = (30 + i * 11) * s
      const ry = rx * .55
      const phase = i * 2.4 + side * 1.9 + time * (side ? -1 : 1) / (6 + i)
      ctx.strokeStyle = side ? 'rgba(165,193,208,.20)' : 'rgba(229,185,138,.20)'
      ctx.beginPath()
      ctx.ellipse(x, cy, rx, ry, 0, 0, Math.PI * 2)
      ctx.stroke()
      ctx.beginPath()
      ctx.fillStyle = CELESTIAL_BODY_MAP[V3_BODY_FOR_PULL[pull]].color
      ctx.arc(x + Math.cos(phase) * rx, cy + Math.sin(phase) * ry, Math.max(1, (1.5 + score * .065) * s), 0, Math.PI * 2)
      ctx.fill()
    }
    const glow = ctx.createRadialGradient(x, cy, 0, x, cy, 30 * s)
    glow.addColorStop(0, colors[side]!)
    glow.addColorStop(.15, colors[side]!)
    glow.addColorStop(1, 'transparent')
    ctx.fillStyle = glow
    ctx.fillRect(x - 30 * s, cy - 30 * s, 60 * s, 60 * s)
  }
}

export async function pairPoster(invitation: Invitation, connection: Connection,
  names: readonly [string, string], style: PairStyle): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = 1080
  canvas.height = 1440
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('无法创建 PNG。')
  ctx.fillStyle = '#0b0e15'
  ctx.fillRect(0, 0, 1080, 1440)
  const font = '"Space Grotesk","Noto Sans SC",sans-serif'
  const line = (value: string, x: number, y: number, size: number, color: string, max = 930) => {
    ctx.font = `${size}px ${font}`
    ctx.fillStyle = color
    ctx.fillText(value, x, y, max)
  }
  line('PERSONAL GRAVITY', 72, 105, 28, '#e5b98a')
  line(`${names[0]} × ${names[1]}`, 72, 207, 62, '#f3efe8')
  line(`${connection.relationship.type}   /   ${connection.relationship.index} 综合关系指数`, 72, 279, 34, '#a5c1d0')
  ctx.save()
  ctx.translate(72, 334)
  drawPairUniverse(ctx, 936, 552, invitation, connection)
  ctx.restore()
  for (const [i, [key, label]] of PAIR_METRICS.entries()) {
    const x = 72 + (i % 2) * 478
    const y = 970 + Math.floor(i / 2) * 105
    line(label, x, y, 22, '#a5c1d0', 395)
    line(String(connection.relationship.metrics[key]), x, y + 42, 37, '#f3efe8')
  }
  line(relationshipQuote(connection.relationship, style), 72, 1255, 31, '#e5b98a')
  line(`RELATIONSHIP ID   ${connection.relationshipId}`, 72, 1340, 22, '#a5c1d0')
  line('关系指数来自答题线索，不代表现实关系成功概率', 72, 1380, 21, '#a5c1d0')
  return new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('无法导出 PNG。')), 'image/png'))
}
