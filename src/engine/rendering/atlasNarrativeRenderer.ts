import type { CameraController } from "../interaction/cameraController";
import type { CelestialBody } from "../../types/universe";
export interface NarrativeFocus {
  concept: string;
  primaryId: string;
  secondaryId?: string;
  seed: number;
}
export function renderAtlasNarrative(
  ctx: CanvasRenderingContext2D,
  camera: CameraController,
  bodies: readonly CelestialBody[],
  focus: NarrativeFocus,
  time: number,
) {
  const body = bodies.find((b) => b.id === focus.primaryId);
  if (!body) return;
  const other = bodies.find((b) => b.id === focus.secondaryId);
  const origin = camera.worldToScreen(body.position.x, body.position.y);
  const end = other
    ? camera.worldToScreen(other.position.x, other.position.y)
    : origin;
  const radius = Math.max(35, body.radius * camera.state.zoom * 2.5);
  const t = time * 0.08;
  ctx.save();
  ctx.translate(origin.x, origin.y);
  ctx.strokeStyle = body.color;
  ctx.fillStyle = body.color;
  ctx.lineWidth = 0.6;
  const type = focus.concept;
  if (["eventHorizon", "gravitationalLensing", "darkMatter"].includes(type)) {
    ctx.globalAlpha = 0.2;
    for (let ring = 0; ring < 3; ring++) {
      const pulse = 1 + 0.025 * Math.sin(t + ring);
      ctx.beginPath();
      ctx.ellipse(
        0,
        0,
        radius * (1 + ring * 0.25) * pulse,
        radius * (0.72 + ring * 0.15),
        -0.3,
        0,
        Math.PI * 2,
      );
      ctx.stroke();
    }
  }
  for (let i = 0; i < 96; i++) {
    const phase = (i * 0.61803398875 + (focus.seed % 997) / 997) % 1;
    const angle = phase * Math.PI * 2 + t * (1 + (i % 3) * 0.12);
    const cycle = (phase + t * 0.07) % 1;
    let x = Math.cos(angle) * radius * (1 + phase * 3),
      y = Math.sin(angle) * radius * (0.55 + phase);
    if (type === "accretionDisk") {
      x = Math.cos(angle) * radius * (1 + phase * 2);
      y = Math.sin(angle) * radius * 0.45 * (1 + phase);
    }
    if (type === "gravitationalCollapse") {
      x *= 1 - cycle * 0.65;
      y *= 1 - cycle * 0.65;
    }
    if (["escapeVelocity", "nextTrajectory", "darkEnergy"].includes(type)) {
      x = radius + cycle * radius * 5;
      y = Math.sin(phase * 8) * radius * 0.4 - cycle * radius * 1.6;
    }
    if (type === "stellarNursery") {
      x = Math.cos(angle) * radius * phase;
      y = Math.sin(angle) * radius * phase;
    }
    if (["tidalTension", "gravityAssist"].includes(type)) {
      x = (end.x - origin.x) * phase;
      y =
        (end.y - origin.y) * phase +
        Math.sin(phase * Math.PI) * Math.sin(t + phase) * radius * 0.4;
    }
    ctx.globalAlpha = (0.08 + (i % 5) * 0.03) * (1 - cycle * 0.4);
    ctx.beginPath();
    ctx.arc(
      x,
      y,
      type === "stellarNursery" && i % 16 === 0 ? 1.8 : 0.65,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
  ctx.restore();
}
