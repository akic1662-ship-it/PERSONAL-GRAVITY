import {
  Container,
  GlProgram,
  Mesh,
  MeshGeometry,
  Shader,
  UniformGroup,
} from 'pixi.js'
import { TECHNOGENIC_BODY_SPECS, type TechnogenicBodySpec } from '../../../data/technogenicBodies'
import type { CameraController } from '../../interaction/cameraController'
import type { RevealEnvelope, TechnogenicClocks } from '../../motion/motionConfig'
import type { CelestialBody, CelestialBodyId } from '../../../types/universe'

/**
 * PERSONAL GRAVITY · Technogenic Celestial Bodies V2 WebGL2 GLSL Shader Engine.
 *
 * Renders Layers 1–3 (CORE, HOLOGRAPHIC DUAL-SHELL, DIGITAL GRID & TOPOGRAPHY)
 * directly on the GPU via PixiJS v8 Mesh + GlProgram + per-body UniformGroup:
 *   - Analytic 3D sphere projection with axial tilt & slow Shell Rotation
 *   - Translucent double-layer holographic shell with true Fresnel refraction
 *   - Depth-visible glowing inner CORE with Core Pulse & internal Energy Flow
 *   - 3D latitude/longitude wireframe, polar aperture cap & slow Grid Scan wave
 *   - 7 species-specific procedural digital topographies (zero static images)
 *   - Zoom-aware uDetailLevel LOD & prefers-reduced-motion compliance
 *   - Premultiplied alpha compositing over the deep-space WebGL backdrop
 */

/** Quad half-extent in planet-radius units (gives ample room for soft aura & jets). */
export const TECHNOGENIC_QUAD_RADIUS_MUL = 2.45

const TECHNOGENIC_BODY_VERTEX = `#version 300 es
precision highp float;

in vec2 aPosition;
in vec2 aUV;

out vec2 vUV;

uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;

void main() {
  vUV = aUV;
  mat3 mvp = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix;
  gl_Position = vec4((mvp * vec3(aPosition, 1.0)).xy, 0.0, 1.0);
}
`

const TECHNOGENIC_BODY_FRAGMENT = `#version 300 es
precision highp float;

in vec2 vUV;
out vec4 finalColor;

uniform vec4 uClocksA;     // (corePulse, shellRot, gridScan, energyFlow)
uniform vec4 uMeta;        // (bodyType 0..6, alpha, detailLevel 0..1, activeBoost 0..1)
uniform vec4 uCoreColor;   // (r, g, b, coreRadius)
uniform vec4 uShellColor;  // (r, g, b, shellOpacity)
uniform vec4 uGridColor;   // (r, g, b, gridOpacity)
uniform vec4 uAccentColor; // (r, g, b, coreIntensity)
uniform vec4 uShellParams; // (fresnelPower, axialTilt, shellRotSpeed, scanWidth)
uniform vec4 uGridParams;  // (latCount, lonCount, phaseOffset, pulseFreq)

const float PI = 3.14159265359;
const float TAU = 6.28318530718;

// --- Compact deterministic 3D procedural hash & value noise (low ALU, mobile safe) ---
float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float noise3D(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);

  float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
  float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash31(i + vec3(1.0, 1.0, 1.0));

  float nx00 = mix(n000, n100, f.x);
  float nx10 = mix(n010, n110, f.x);
  float nx01 = mix(n001, n101, f.x);
  float nx11 = mix(n011, n111, f.x);
  float nxy0 = mix(nx00, nx10, f.y);
  float nxy1 = mix(nx01, nx11, f.y);
  return mix(nxy0, nxy1, f.z);
}

float fbm3D(vec3 p) {
  float sum = 0.0;
  float amp = 0.52;
  for (int i = 0; i < 3; i++) {
    sum += amp * noise3D(p);
    p = p * 2.07 + vec3(13.1, 7.7, 5.3);
    amp *= 0.5;
  }
  return sum;
}

// 2D rotation helper
vec2 rot2(vec2 v, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec2(v.x * c - v.y * s, v.x * s + v.y * c);
}

void main() {
  float masterAlpha = uMeta.y;
  if (masterAlpha <= 0.004) {
    finalColor = vec4(0.0);
    return;
  }

  // Normalized planet coordinates: r == 1.0 is the physical holographic outer shell
  vec2 p = vUV * 2.45;
  float r = length(p);
  if (r > 2.42) {
    finalColor = vec4(0.0);
    return;
  }

  float bodyType = uMeta.x;
  float detail = uMeta.z;       // 0..1 zoom & device LOD
  float activeBoost = uMeta.w;  // hover/selection subtle highlight

  float tPulse = uClocksA.x;
  float tShell = uClocksA.y;
  float tScan  = uClocksA.z;
  float tFlow  = uClocksA.w;

  vec3 coreCol   = uCoreColor.rgb;
  vec3 shellCol  = uShellColor.rgb;
  vec3 gridCol   = uGridColor.rgb;
  vec3 accentCol = uAccentColor.rgb;

  float coreR        = uCoreColor.a;
  float shellOpacity = uShellColor.a;
  float gridOpacity  = uGridColor.a;
  float coreInt      = uAccentColor.a;

  float fresnelPow = uShellParams.x;
  float axialTilt  = uShellParams.y;
  float rotMul     = uShellParams.z;
  float scanWidth  = uShellParams.w;

  float latCount  = uGridParams.x;
  float lonCount  = uGridParams.y;
  float phase     = uGridParams.z;
  float pulseFreq = uGridParams.w;

  // Smooth continuous Core Pulse (zero harsh flickering)
  float pulseWave = 0.5 + 0.5 * sin(tPulse * pulseFreq * 2.4 + phase);
  float breathe = 0.90 + 0.16 * pulseWave;

  // --- Richly saturated two-tier celestial bloom + silk corona ---
  float haloInner = exp(-max(0.0, r - 0.42) * 2.1) * (0.62 + 0.14 * pulseWave + activeBoost * 0.28);
  float haloOuter = exp(-max(0.0, r - 0.55) * 1.15) * (0.30 + 0.08 * pulseWave + activeBoost * 0.18);
  float outerHalo = haloInner + haloOuter;
  vec3 accumCol = mix(shellCol, coreCol, 0.34) * outerHalo;
  float accumAlpha = clamp(outerHalo * 0.94, 0.0, 0.95);

  // Species-specific luminous silk corona & fine-art celestial petals (r: 0.45 .. 2.15)
  float ang = atan(p.y, p.x);
  if (abs(bodyType - 0.0) < 0.25) {
    // AUTONOMY: 6-fold crystalline amethyst prism rays + delicate diamond glint
    float rays = pow(0.5 + 0.5 * cos(ang * 6.0 + tFlow * 0.18 + phase), 4.0);
    float rayEnv = exp(-max(0.0, r - 0.38) * 1.85) * smoothstep(0.18, 0.55, r);
    float crown = rays * rayEnv * (0.58 + 0.16 * pulseWave);
    accumCol += mix(coreCol, accentCol, 0.55) * crown;
    accumAlpha = max(accumAlpha, clamp(crown * 0.85, 0.0, 0.90));
  } else if (abs(bodyType - 1.0) < 0.25) {
    // CONNECTION: Twin-spiral rose-petal embrace
    float spiral = pow(0.5 + 0.5 * sin(ang * 2.0 - r * 3.4 + tFlow * 0.32 + phase), 3.0);
    float petalEnv = exp(-max(0.0, r - 0.45) * 1.65) * smoothstep(0.22, 0.62, r);
    float embrace = spiral * petalEnv * (0.56 + 0.18 * pulseWave);
    accumCol += mix(shellCol, accentCol, 0.5) * embrace;
    accumAlpha = max(accumAlpha, clamp(embrace * 0.86, 0.0, 0.92));
  } else if (abs(bodyType - 2.0) < 0.25 && r > 0.45 && r < 2.38) {
    // CREATION: Sweeping amber plasma wings + radiant corona
    vec2 pJet = rot2(p, -axialTilt);
    float jetAxis = abs(pJet.y);
    float jetSpread = 0.10 + max(0.0, abs(pJet.x) - 0.72) * 0.24;
    float jetBeam = exp(-pow(jetAxis / jetSpread, 2.0));
    float jetCore = exp(-pow(jetAxis / (jetSpread * 0.36), 2.0));
    float jetRadial = smoothstep(0.55, 0.95, abs(pJet.x)) * smoothstep(2.36, 1.05, abs(pJet.x));
    float jetNoise = 0.72 + 0.28 * sin(abs(pJet.x) * 9.0 - tFlow * 3.2 + phase);
    float jetVal = (jetBeam * 0.68 + jetCore * 0.65) * jetRadial * jetNoise * (0.55 + 0.20 * pulseWave) * (0.5 + 0.5 * detail);
    accumCol += mix(coreCol, accentCol, 0.48) * jetVal;
    accumAlpha = max(accumAlpha, clamp(jetVal * 0.92, 0.0, 0.94));
  } else if (abs(bodyType - 3.0) < 0.25) {
    // ACHIEVEMENT: 4-point champagne-gold celestial star flare
    float cross4 = pow(0.5 + 0.5 * cos((ang - axialTilt) * 4.0), 6.0);
    float flareEnv = exp(-max(0.0, r - 0.32) * 1.55) * smoothstep(0.14, 0.48, r);
    float flare = cross4 * flareEnv * (0.68 + 0.18 * pulseWave);
    accumCol += mix(coreCol, accentCol, 0.42) * flare;
    accumAlpha = max(accumAlpha, clamp(flare * 0.88, 0.0, 0.92));
  } else if (abs(bodyType - 4.0) < 0.25) {
    // SECURITY: Serene emerald-mint cradling aurora veil
    float veil = exp(-pow((r - 1.18) / 0.28, 2.0)) * (0.55 + 0.45 * sin(ang * 3.0 + tFlow * 0.22 + phase));
    accumCol += mix(shellCol, coreCol, 0.45) * veil * 0.52;
    accumAlpha = max(accumAlpha, clamp(veil * 0.46, 0.0, 0.85));
  } else if (abs(bodyType - 5.0) < 0.25) {
    // EXPLORATION: Asymmetric sapphire starburst rays
    float rays = pow(0.5 + 0.5 * cos(ang * 5.0 - tFlow * 0.25 + phase), 4.5);
    float rayEnv = exp(-max(0.0, r - 0.36) * 1.65) * smoothstep(0.16, 0.52, r);
    float burst = rays * rayEnv * (0.62 + 0.18 * pulseWave);
    accumCol += mix(coreCol, accentCol, 0.52) * burst;
    accumAlpha = max(accumAlpha, clamp(burst * 0.86, 0.0, 0.92));
  } else {
    // MEANING: Iridescent coral-pearl lotus halo
    float petals = pow(0.5 + 0.5 * cos(ang * 8.0 + tFlow * 0.20 + phase), 3.0);
    float pEnv = exp(-max(0.0, r - 0.42) * 1.75) * smoothstep(0.20, 0.55, r);
    float lotus = petals * pEnv * (0.54 + 0.16 * pulseWave);
    accumCol += mix(coreCol, accentCol, 0.48) * lotus;
    accumAlpha = max(accumAlpha, clamp(lotus * 0.86, 0.0, 0.92));
  }

  // --- Soft Organic Celestial Core Interior (melts smoothly into halo, no hard disc rim) ---
  float sphereMask = 1.0 - smoothstep(0.76, 1.08, r);
  if (sphereMask > 0.001) {
    float rClamped = min(r, 0.9995);
    float nz = sqrt(max(0.0, 1.0 - rClamped * rClamped));
    vec3 N = vec3(p * (rClamped / max(r, 1e-5)), nz);

    vec2 tiltedXY = rot2(N.xy, -axialTilt);
    vec3 pos3 = vec3(tiltedXY.x, tiltedXY.y, N.z);

    float pitch = 0.36;
    float cp = cos(pitch);
    float sp = sin(pitch);
    vec3 pitched = vec3(pos3.x, pos3.y * cp - pos3.z * sp, pos3.y * sp + pos3.z * cp);

    float spin = tShell * rotMul + phase * 0.6;
    vec2 xzRot = rot2(vec2(pitched.x, pitched.z), spin);
    vec3 sPos = vec3(xzRot.x, pitched.y, xzRot.y);

    // =========================================================================
    // LAYER 1 · LUMINOUS JEWEL HEART & SWIRLING INTERNAL NEBULA
    // =========================================================================
    vec3 innerCol = vec3(0.0);
    vec3 chamberDark = shellCol * 0.22 + vec3(0.02, 0.018, 0.035);

    vec3 flowCoord = sPos * 2.8 + vec3(tFlow * 0.38, -tFlow * 0.24, tFlow * 0.30);
    float flowField = fbm3D(flowCoord);
    float coreDist = r / max(coreR, 0.14);
    float coreNucleus = exp(-coreDist * coreDist * 2.4) * breathe;
    float jewelPinpoint = exp(-r * r * 34.0) * (1.1 + activeBoost * 0.3);
    float coreCorona = exp(-coreDist * 1.15) * (0.62 + 0.38 * flowField) * breathe;

    innerCol = chamberDark * (0.55 + 0.25 * shellOpacity);
    innerCol += mix(coreCol, vec3(1.0, 0.97, 0.94), 0.38) * jewelPinpoint;
    innerCol += mix(coreCol, shellCol, 0.22) * (coreNucleus * coreInt * (1.28 + activeBoost * 0.26));
    innerCol += mix(shellCol, accentCol, 0.28) * (coreCorona * (1.18 + activeBoost * 0.22));

    // Species-specific internal jewel architecture:
    if (abs(bodyType - 1.0) < 0.25) {
      vec2 lobeA = rot2(vec2(0.24, 0.0), tFlow * 0.65 + phase);
      vec2 lobeB = -lobeA;
      float dA = exp(-dot(p - lobeA, p - lobeA) * 18.0);
      float dB = exp(-dot(p - lobeB, p - lobeB) * 18.0);
      float bridge = exp(-pow(abs(rot2(p, -(tFlow * 0.65 + phase)).y) * 9.5, 2.0)) * smoothstep(0.32, 0.0, abs(r - 0.16));
      innerCol += accentCol * ((dA + dB) * 0.72 + bridge * 0.34) * breathe;
    } else if (abs(bodyType - 6.0) < 0.25) {
      float chamber1 = exp(-pow((r - 0.34) / 0.032, 2.0));
      float chamber2 = exp(-pow((r - 0.58) / 0.036, 2.0));
      float irisSeg = 0.55 + 0.45 * cos(ang * 10.0 - tFlow * 0.72);
      innerCol += mix(coreCol, accentCol, 0.45) * (chamber1 * 0.85 + chamber2 * 0.65 * irisSeg) * breathe;
    } else if (abs(bodyType - 4.0) < 0.25) {
      float innerRing = exp(-pow((r - 0.54) / 0.045, 2.0)) * 0.52;
      innerCol += mix(shellCol, coreCol, 0.35) * innerRing;
    } else if (abs(bodyType - 3.0) < 0.25) {
      float bezel = exp(-pow((r - 0.52) / 0.040, 2.0)) * 0.64;
      innerCol += accentCol * (coreNucleus * 0.42 + bezel);
    }

    // =========================================================================
    // LAYER 2 · VELVET ATMOSPHERIC SCATTERING (no hard outer ring!)
    // =========================================================================
    float fresnel = pow(1.0 - nz, fresnelPow);
    vec3 lightDir = normalize(vec3(-0.48, -0.52, 0.70));
    float ndl = max(0.0, dot(N, lightDir));

    vec3 shellLight = shellCol * (0.16 + 0.38 * ndl) * shellOpacity;
    shellLight += mix(shellCol, accentCol, 0.55) * (fresnel * (0.64 + activeBoost * 0.25));

    // =========================================================================
    // LAYER 3 · LUMINOUS STARDUST TEXTURE INSIDE CORE
    // =========================================================================
    float dab1 = pow(max(0.0, fbm3D(sPos * 9.5 + vec3(tFlow * 0.14, -tFlow * 0.10, 0.0))), 1.9);
    float dab2 = pow(max(0.0, fbm3D(sPos * 17.5 - vec3(tFlow * 0.08, tFlow * 0.12, 1.4))), 2.3);
    float stippleDabs = (dab1 * 0.68 + dab2 * 0.58) * smoothstep(0.0, 0.45, nz);

    vec3 surfaceDigital = mix(shellCol, accentCol, 0.52) * stippleDabs * (0.55 + 0.35 * coreNucleus);
    vec3 sphereRgb = innerCol + shellLight + surfaceDigital;

    float sphereAlpha = clamp(
      shellOpacity * 0.56 +
      fresnel * 0.38 +
      coreNucleus * 0.65 +
      jewelPinpoint * 0.45 +
      stippleDabs * 0.42,
      0.0,
      0.98
    );

    accumCol = mix(accumCol, sphereRgb, sphereMask);
    accumAlpha = mix(accumAlpha, max(accumAlpha, sphereAlpha), sphereMask);
  }

  // Final master alpha & premultiplied alpha output for PixiJS v8 WebGL2 compositing
  float outA = clamp(accumAlpha * masterAlpha, 0.0, 1.0);
  // Subtle filmic soft-shoulder prevents blown-out harsh neon clipping
  vec3 graded = accumCol / (vec3(1.0) + accumCol * 0.22);
  finalColor = vec4(graded * outA, outA);
}
`

interface GpuBodySlot {
  id: CelestialBodyId
  spec: TechnogenicBodySpec
  mesh: Mesh<MeshGeometry, Shader>
  uniforms: UniformGroup
}

/**
 * Reusable GPU Technogenic Body Rig mounted inside PixiCosmicLayer.
 * Owns 1 shared unit-quad MeshGeometry, 1 compiled WebGL2 GlProgram,
 * and 7 pooled Mesh nodes (zero per-frame object allocations).
 */
export class TechnogenicGpuBodyRig {
  public readonly container: Container
  private readonly geometry: MeshGeometry
  private readonly glProgram: GlProgram
  private readonly slots = new Map<CelestialBodyId, GpuBodySlot>()
  private destroyed = false

  constructor() {
    this.container = new Container()
    this.container.label = 'technogenic-bodies-gpu'
    this.container.sortableChildren = true

    // Single shared centered quad [-1, 1] x [-1, 1]
    this.geometry = new MeshGeometry({
      positions: new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]),
      uvs: new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]),
      indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
    })

    this.glProgram = GlProgram.from({
      vertex: TECHNOGENIC_BODY_VERTEX,
      fragment: TECHNOGENIC_BODY_FRAGMENT,
      name: 'technogenic-celestial-body-v2',
    })

    const ids: CelestialBodyId[] = ['AU', 'CO', 'CR', 'AC', 'SE', 'EX', 'ME']
    for (const id of ids) {
      const spec = TECHNOGENIC_BODY_SPECS[id]
      const uniforms = new UniformGroup({
        uClocksA: { value: new Float32Array([0, 0, 0, 0]), type: 'vec4<f32>' },
        uMeta: { value: new Float32Array([spec.shaderIndex, 1, 1, 0]), type: 'vec4<f32>' },
        uCoreColor: {
          value: new Float32Array([spec.coreRgb[0], spec.coreRgb[1], spec.coreRgb[2], spec.coreRadius]),
          type: 'vec4<f32>',
        },
        uShellColor: {
          value: new Float32Array([spec.shellRgb[0], spec.shellRgb[1], spec.shellRgb[2], spec.shellOpacity]),
          type: 'vec4<f32>',
        },
        uGridColor: {
          value: new Float32Array([spec.gridRgb[0], spec.gridRgb[1], spec.gridRgb[2], spec.gridOpacity]),
          type: 'vec4<f32>',
        },
        uAccentColor: {
          value: new Float32Array([spec.accentRgb[0], spec.accentRgb[1], spec.accentRgb[2], spec.coreIntensity]),
          type: 'vec4<f32>',
        },
        uShellParams: {
          value: new Float32Array([spec.fresnelPower, spec.axialTiltRad, spec.shellRotSpeed, spec.scanWidth]),
          type: 'vec4<f32>',
        },
        uGridParams: {
          value: new Float32Array([spec.latCount, spec.lonCount, 0, spec.corePulseFreq]),
          type: 'vec4<f32>',
        },
      })

      const shader = new Shader({
        glProgram: this.glProgram,
        resources: {
          bodyUniforms: uniforms,
        },
      })

      const mesh = new Mesh<MeshGeometry, Shader>({
        geometry: this.geometry,
        shader,
      })
      mesh.visible = false
      this.container.addChild(mesh)
      this.slots.set(id, { id, spec, mesh, uniforms })
    }
  }

  /**
   * Update all 7 GPU holographic body meshes in-place (zero allocations).
   */
  public updateBodies(
    camera: CameraController,
    bodies: readonly CelestialBody[],
    clocks: TechnogenicClocks,
    reveal: RevealEnvelope,
    tierDetailScale: number,
  ): void {
    if (this.destroyed) return

    const { width, height } = camera.getViewport()
    const zoom = camera.state.zoom

    // Hide all slots first, then activate visible bodies
    for (const slot of this.slots.values()) {
      slot.mesh.visible = false
    }

    for (let i = 0; i < bodies.length; i++) {
      const body = bodies[i]!
      const slot = this.slots.get(body.id)
      if (!slot) continue

      const alphaScale = body.hierarchyRank <= 1 ? reveal.primaryBodyAlpha : reveal.secondaryBodyAlpha
      if (alphaScale <= 0.005) continue

      const screen = camera.worldToScreen(body.position.x, body.position.y)
      const screenR = Math.max(5.2, body.radius * zoom)
      const quadHalf = screenR * TECHNOGENIC_QUAD_RADIUS_MUL

      // Frustum cull off-screen quads
      if (
        screen.x + quadHalf < -20 ||
        screen.x - quadHalf > width + 20 ||
        screen.y + quadHalf < -20 ||
        screen.y - quadHalf > height + 20
      ) {
        continue
      }

      const mesh = slot.mesh
      mesh.visible = true
      mesh.position.set(screen.x, screen.y)
      mesh.scale.set(quadHalf, quadHalf)
      mesh.zIndex = (body.selected ? 2000 : body.hovered ? 1000 : 0) + body.mass

      // Automatic zoom & device-tier LOD: keeps zoomed-out planets crisp and mobile fast
      const zoomLod = Math.max(0, Math.min(1, (screenR - 6.5) / 20))
      const detailLevel = Math.max(0.12, Math.min(1, zoomLod * tierDetailScale))
      const baseBoost = body.selected ? 1.0 : body.hovered ? 0.55 : 0.0
      const activeBoost = Math.max(baseBoost, body.hierarchyRank === 0 ? 0.52 : 0.0)

      const u = slot.uniforms.uniforms
      const clocksArr = u.uClocksA as Float32Array
      clocksArr[0] = clocks.corePulse
      clocksArr[1] = clocks.shellRotation
      clocksArr[2] = clocks.gridScan * slot.spec.scanSpeed
      clocksArr[3] = clocks.energyFlow

      const metaArr = u.uMeta as Float32Array
      metaArr[0] = slot.spec.shaderIndex
      metaArr[1] = alphaScale * (0.86 + 0.14 * body.luminosity)
      metaArr[2] = detailLevel
      metaArr[3] = activeBoost

      const gridArr = u.uGridParams as Float32Array
      gridArr[2] = body.phase

      slot.uniforms.update()
    }
  }

  /**
   * Direct screen-space positioning helper used by the Technogenic Prototype Showcase Lab
   * to render large close-up material specimens with the exact same GPU shader.
   */
  public updateSpecimens(
    specimens: readonly {
      id: CelestialBodyId
      x: number
      y: number
      radius: number
      phase: number
      activeBoost: number
      alpha: number
    }[],
    clocks: TechnogenicClocks,
    detailScale = 1.0,
  ): void {
    if (this.destroyed) return

    for (const slot of this.slots.values()) {
      slot.mesh.visible = false
    }

    for (let i = 0; i < specimens.length; i++) {
      const sp = specimens[i]!
      const slot = this.slots.get(sp.id)
      if (!slot || sp.alpha <= 0.005) continue

      const quadHalf = sp.radius * TECHNOGENIC_QUAD_RADIUS_MUL
      slot.mesh.visible = true
      slot.mesh.position.set(sp.x, sp.y)
      slot.mesh.scale.set(quadHalf, quadHalf)
      slot.mesh.zIndex = i + (sp.activeBoost > 0.5 ? 100 : 0)

      const u = slot.uniforms.uniforms
      const clocksArr = u.uClocksA as Float32Array
      clocksArr[0] = clocks.corePulse
      clocksArr[1] = clocks.shellRotation
      clocksArr[2] = clocks.gridScan * slot.spec.scanSpeed
      clocksArr[3] = clocks.energyFlow

      const metaArr = u.uMeta as Float32Array
      metaArr[0] = slot.spec.shaderIndex
      metaArr[1] = sp.alpha
      metaArr[2] = Math.max(0.2, Math.min(1, detailScale))
      metaArr[3] = sp.activeBoost

      const gridArr = u.uGridParams as Float32Array
      gridArr[2] = sp.phase

      slot.uniforms.update()
    }
  }

  public destroy(): void {
    if (this.destroyed) return
    this.destroyed = true
    for (const slot of this.slots.values()) {
      slot.mesh.destroy({ children: false })
    }
    this.slots.clear()
    this.geometry.destroy()
    this.container.destroy({ children: false })
  }
}
