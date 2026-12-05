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

  // --- Volumetric two-tier emotional core halo (inner corona + extended gravitational aura) ---
  float haloInner = exp(-max(0.0, r - 0.65) * 3.1) * (0.34 + 0.10 * pulseWave + activeBoost * 0.22);
  float haloOuter = exp(-max(0.0, r - 0.78) * 1.45) * (0.16 + 0.05 * pulseWave + activeBoost * 0.16);
  float outerHalo = haloInner + haloOuter;
  vec3 accumCol = mix(shellCol, coreCol, 0.55) * outerHalo;
  float accumAlpha = clamp(outerHalo * 0.85, 0.0, 0.92);

  // Localized directed plasma micro-jets for CREATION (bodyType == 2)
  if (abs(bodyType - 2.0) < 0.25 && r > 0.72 && r < 2.38) {
    vec2 pJet = rot2(p, -axialTilt);
    float jetAxis = abs(pJet.y);
    float jetSpread = 0.085 + max(0.0, abs(pJet.x) - 0.85) * 0.22;
    float jetBeam = exp(-pow(jetAxis / jetSpread, 2.0));
    float jetCore = exp(-pow(jetAxis / (jetSpread * 0.36), 2.0));
    float jetRadial = smoothstep(0.84, 1.04, abs(pJet.x)) * smoothstep(2.36, 1.15, abs(pJet.x));
    float jetNoise = 0.68 + 0.32 * sin(abs(pJet.x) * 11.0 - tFlow * 4.4 + phase);
    float jetVal = (jetBeam * 0.65 + jetCore * 0.62) * jetRadial * jetNoise * (0.48 + 0.18 * pulseWave) * (0.45 + 0.55 * detail);
    accumCol += mix(shellCol, accentCol, 0.58) * jetVal;
    accumAlpha = max(accumAlpha, clamp(jetVal * 0.90, 0.0, 0.92));
  }

  // --- Analytic 3D Sphere Interior (r <= 1.03 for crisp anti-aliased silhouette) ---
  float sphereMask = 1.0 - smoothstep(0.975, 1.018, r);
  if (sphereMask > 0.001) {
    float rClamped = min(r, 0.9995);
    float nz = sqrt(max(0.0, 1.0 - rClamped * rClamped));
    vec3 N = vec3(p * (rClamped / max(r, 1e-5)), nz);

    // 3D tilted + slowly rotating local sphere coordinates
    vec2 tiltedXY = rot2(N.xy, -axialTilt);
    vec3 pos3 = vec3(tiltedXY.x, tiltedXY.y, N.z);

    // Slight forward pitch (-20 deg) so polar aperture cap & latitude rings read in 3D like reference!
    float pitch = 0.36;
    float cp = cos(pitch);
    float sp = sin(pitch);
    vec3 pitched = vec3(pos3.x, pos3.y * cp - pos3.z * sp, pos3.y * sp + pos3.z * cp);

    // Rotate around tilted polar Y axis using independent Shell Rotation clock
    float spin = tShell * rotMul + phase * 0.6;
    vec2 xzRot = rot2(vec2(pitched.x, pitched.z), spin);
    vec3 sPos = vec3(xzRot.x, pitched.y, xzRot.y);

    float lat = asin(clamp(sPos.y, -1.0, 1.0)); // [-PI/2, PI/2]
    float lon = atan(sPos.z, sPos.x);           // [-PI, PI]

    // =========================================================================
    // LAYER 1 · INTERNAL LUMINOUS ENERGY CORE (visible through translucent shell)
    // =========================================================================
    vec3 innerCol = vec3(0.0);
    float innerOpacity = 0.0;

    // Subtle deep dark obsidian chamber behind translucent shell so holographic depth pops
    vec3 chamberDark = shellCol * 0.10 + vec3(0.015, 0.018, 0.024);

    // Core radial falloff + swirling internal energy flow
    vec3 flowCoord = sPos * 3.1 + vec3(tFlow * 0.45, -tFlow * 0.28, tFlow * 0.35);
    float flowField = fbm3D(flowCoord);
    float coreDist = r / max(coreR, 0.12);
    float coreNucleus = exp(-coreDist * coreDist * 1.95) * breathe;
    float coreCorona = exp(-coreDist * 1.45) * (0.48 + 0.35 * flowField) * breathe;

    innerCol = chamberDark * (0.64 + 0.25 * shellOpacity);
    innerCol += coreCol * (coreNucleus * coreInt * (1.36 + activeBoost * 0.26));
    innerCol += mix(shellCol, coreCol, 0.58) * (coreCorona * (0.86 + activeBoost * 0.18));

    // Species-specific internal core architecture:
    if (abs(bodyType - 1.0) < 0.25) {
      // CONNECTION: Dual interlocking harmonic energy lobes orbiting gently inside core
      vec2 lobeA = rot2(vec2(0.24, 0.0), tFlow * 0.75 + phase);
      vec2 lobeB = -lobeA;
      float dA = exp(-dot(p - lobeA, p - lobeA) * 18.0);
      float dB = exp(-dot(p - lobeB, p - lobeB) * 18.0);
      float bridge = exp(-pow(abs(rot2(p, -(tFlow * 0.75 + phase)).y) * 9.5, 2.0)) * smoothstep(0.32, 0.0, abs(r - 0.16));
      innerCol += accentCol * ((dA + dB) * 0.65 + bridge * 0.28) * breathe;
    } else if (abs(bodyType - 6.0) < 0.25) {
      // MEANING: Multi-layer nested concentric refractive chambers & precision internal iris
      float chamber1 = exp(-pow((r - 0.36) / 0.018, 2.0));
      float chamber2 = exp(-pow((r - 0.62) / 0.018, 2.0));
      float chamber3 = exp(-pow((r - 0.84) / 0.018, 2.0));
      float ang = atan(p.y, p.x);
      float irisSeg = 0.52 + 0.48 * cos(ang * 12.0 - tFlow * 0.85);
      float irisTicks = (1.0 - smoothstep(0.05, 0.14, abs(fract((ang / TAU + 0.5) * 24.0) - 0.5)))
        * exp(-pow((r - 0.62) / 0.045, 2.0));
      float nestedGlow = (chamber1 * 1.05 + chamber2 * 0.82 * irisSeg + chamber3 * 0.62 + irisTicks * 0.70) * breathe;
      innerCol += mix(coreCol, accentCol, 0.45) * nestedGlow;
    } else if (abs(bodyType - 4.0) < 0.25) {
      // SECURITY: Denser, thicker grounded core with steady structural ring seat (keeps grid legible)
      float solidSeat = smoothstep(0.66, 0.30, r) * 0.24;
      float innerRing = exp(-pow((r - 0.58) / 0.022, 2.0)) * 0.46;
      innerCol += mix(shellCol, coreCol, 0.32) * (solidSeat + innerRing);
    } else if (abs(bodyType - 3.0) < 0.25) {
      // ACHIEVEMENT: Intense disciplined core with concentric machined internal bezel
      float bezel = exp(-pow((r - 0.56) / 0.022, 2.0)) * 0.62;
      innerCol += accentCol * (coreNucleus * 0.38 + bezel);
    }

    // Inner glass refraction shell wall at r ≈ 0.86 (double-shell holographic depth)
    float innerShellRim = exp(-pow((r - 0.86) / 0.032, 2.0)) * (0.28 + 0.16 * detail);
    innerCol += shellCol * innerShellRim;

    // =========================================================================
    // LAYER 2 · HOLOGRAPHIC TRANSLUCENT OUTER SHELL & FRESNEL REFRACTION
    // =========================================================================
    float fresnel = pow(1.0 - nz, fresnelPow);
    // Subtle observatory directional key light (upper-left) + cool rim highlight
    vec3 lightDir = normalize(vec3(-0.48, -0.52, 0.70));
    float ndl = max(0.0, dot(N, lightDir));
    float spec = pow(max(0.0, dot(reflect(-lightDir, N), vec3(0.0, 0.0, 1.0))), 18.0);

    vec3 shellLight = shellCol * (0.14 + 0.34 * ndl) * shellOpacity;
    shellLight += mix(shellCol, accentCol, 0.55) * (fresnel * (0.78 + activeBoost * 0.28));
    shellLight += accentCol * (spec * 0.22 * shellOpacity);

    // Soft misted outer silhouette glow at r ≈ 0.985
    float rimLine = exp(-pow((r - 0.982) / 0.055, 2.0)) * 0.18;
    shellLight += mix(shellCol, accentCol, 0.55) * rimLine;

    // =========================================================================
    // LAYER 3 · DIGITAL SURFACE GRID, TOPOGRAPHY & SLOW SCAN WAVE
    // =========================================================================
    float gridVal = 0.0;
    float topoVal = 0.0;

    if (detail > 0.08) {
      // Anti-aliased 3D spherical latitude & longitude wireframe
      float latPhase = (lat / PI + 0.5) * latCount;
      float lonPhase = (lon / TAU + 0.5) * lonCount;
      float dLat = abs(fract(latPhase) - 0.5);
      float dLon = abs(fract(lonPhase) - 0.5);

      float lineThick = mix(0.055, 0.028, detail);
      float latLine = 1.0 - smoothstep(lineThick * 0.45, lineThick, dLat);
      float lonLine = (1.0 - smoothstep(lineThick * 0.45, lineThick, dLon)) * smoothstep(0.95, 0.76, abs(sPos.y));

      // Polar telemetry aperture cap (signature motif from scientific holographic globes)
      float polarCap = exp(-pow((abs(sPos.y) - 0.88) / 0.022, 2.0)) * 0.85;
      float equator = exp(-pow(abs(sPos.y) / 0.022, 2.0)) * 0.75;

      gridVal = max(max(latLine * 0.58, lonLine * 0.52), max(polarCap, equator * 0.65));

      // Species-specific Digital Topography & Surface Structure
      if (abs(bodyType - 0.0) < 0.25) {
        // AUTONOMY: Open meridian holographic cuts + subtle geodesic nodes
        float openBand = smoothstep(0.22, 0.55, abs(sin(lon * 2.0)));
        gridVal *= (0.42 + 0.58 * openBand);
        float nodeMask = latLine * lonLine * 1.4;
        topoVal = nodeMask * 0.65;
      } else if (abs(bodyType - 1.0) < 0.25) {
        // CONNECTION: Flowing harmonic resonance contour waves
        float wave = sin(lat * 8.0 + sin(lon * 3.0 + tFlow * 0.9) * 1.4 - tFlow * 0.6);
        float contour = exp(-pow(abs(wave) / 0.16, 2.0));
        topoVal = contour * 0.48;
      } else if (abs(bodyType - 2.0) < 0.25) {
        // CREATION: Irregular tectonic digital contours + glowing energy fissures
        float n1 = fbm3D(sPos * 3.6 + vec3(tFlow * 0.18, 0.0, -tFlow * 0.14));
        float n2 = fbm3D(sPos * 7.2 - vec3(0.0, tFlow * 0.22, tFlow * 0.16));
        float contour = exp(-pow(abs(fract(n1 * 5.0) - 0.5) / 0.08, 2.0));
        float fissure = smoothstep(0.60, 0.74, n1) * (0.55 + 0.45 * n2);
        topoVal = contour * 0.55 + fissure * 0.95;
        gridVal *= 0.62;
      } else if (abs(bodyType - 3.0) < 0.25) {
        // ACHIEVEMENT: Precision-machined azimuth graduation ticks & stepped concentric bands
        float fineTicks = (1.0 - smoothstep(0.04, 0.12, abs(fract((lon / TAU + 0.5) * 48.0) - 0.5)))
          * smoothstep(0.08, 0.02, abs(abs(sPos.y) - 0.36));
        float stepBands = exp(-pow(abs(fract(lat * 4.2) - 0.5) / 0.06, 2.0)) * 0.55;
        topoVal = fineTicks * 0.85 + stepBands * 0.55;
      } else if (abs(bodyType - 4.0) < 0.25) {
        // SECURITY: Armored dense structural tiling + reinforced equatorial shield band
        float tileU = abs(fract((lon / TAU + 0.5) * 16.0 + floor(latPhase) * 0.5) - 0.5);
        float tileV = abs(fract(latPhase * 1.5) - 0.5);
        float armorGrid = 1.0 - smoothstep(0.04, 0.09, min(tileU, tileV));
        float eqShield = smoothstep(0.24, 0.16, abs(sPos.y)) * 0.32;
        topoVal = armorGrid * 0.52 + eqShield;
      } else if (abs(bodyType - 5.0) < 0.25) {
        // EXPLORATION: Stippled holographic cartographic landmasses & elevation contours (Reference tribute!)
        float landField = fbm3D(sPos * 2.85 + vec3(1.4, -0.8, 2.1));
        float landMask = smoothstep(0.47, 0.56, landField);
        float coastLine = exp(-pow((landField - 0.51) / 0.028, 2.0));
        // Fine digital stipple dot matrix inside landmasses
        vec2 dotCell = fract(vec2(lon * 14.0, lat * 14.0));
        float stipple = (1.0 - smoothstep(0.18, 0.34, length(dotCell - 0.5))) * landMask;
        topoVal = coastLine * 0.92 + stipple * 0.65 + landMask * 0.16;
      } else {
        // MEANING: Delicate nested concentric radial-latitude harmonic filigree
        float harmonic = sin(lat * 10.0 - tFlow * 0.45) * cos(lon * 6.0 + tFlow * 0.3);
        float filigree = exp(-pow(abs(harmonic) / 0.14, 2.0));
        topoVal = filigree * 0.48;
      }

      // Fade grid gently at extreme grazing edge for optical cleanliness
      float frontFade = smoothstep(0.02, 0.32, nz);
      gridVal *= frontFade * detail;
      topoVal *= (0.35 + 0.65 * frontFade) * detail;
    }

    // Slow gentle luminance breath sweeping softly across latitude
    float scanPos = sin(tScan * 0.75 + phase) * 0.85;
    float scanBand = exp(-pow((sPos.y - scanPos) / max(scanWidth * 2.0, 0.10), 2.0));
    float scanHighlight = scanBand * (0.12 + 0.24 * max(gridVal, topoVal)) * (0.45 + 0.55 * detail);

    // Delicate pointillist sparkle highlights inside core & shell
    float sparkle = pow(max(0.0, fbm3D(sPos * 11.5 + vec3(tFlow * 0.16, -tFlow * 0.12, 0.0))), 3.4) * 0.42;

    vec3 surfaceDigital = gridCol * (gridVal * gridOpacity * 0.16 + topoVal * (0.14 + gridOpacity * 0.16));
    surfaceDigital += mix(gridCol, accentCol, 0.65) * (scanHighlight * 0.18);
    surfaceDigital += accentCol * sparkle * (0.45 + 0.55 * coreNucleus);

    // Combine translucent interior + Fresnel shell + digital grid
    vec3 sphereRgb = innerCol + shellLight + surfaceDigital;

    // Translucent alpha: higher on Fresnel rim, core, and active digital grid; semi-transparent mid-shell
    float sphereAlpha = clamp(
      shellOpacity * 0.68 +
      fresnel * 0.58 +
      coreNucleus * 0.52 +
      (gridVal + topoVal) * 0.32 +
      scanHighlight * 0.28 +
      rimLine * 0.40,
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
