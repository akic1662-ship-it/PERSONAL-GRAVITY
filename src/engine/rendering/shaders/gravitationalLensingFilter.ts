import { Filter, defaultFilterVert } from 'pixi.js'

/**
 * Custom PixiJS v8 WebGL2 GLSL Gravitational Lensing Filter.
 *
 * Follows PixiJS v8 filter specification (pixijs skill / references/filters.md)
 * and WebGL2 GLSL precision rules (shader-dev skill):
 *   - Declares uInputSize, uOutputFrame, uInputClamp as highp vec4 to match defaultFilterVert.
 *   - Converts vTextureCoord to 0..1 screen-normalized space via uInputSize.xy / uOutputFrame.zw.
 *   - Applies physically inspired inverse-radial Einstein deflection around up to 4 dominant
 *     gravitational wells, bending background starlight and cosmic dust smoothly.
 *   - Preserves premultiplied alpha output and clamps warped UV lookups to uInputClamp.
 */

const GRAVITATIONAL_LENSING_FRAGMENT = `
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform highp vec4 uInputSize;
uniform highp vec4 uOutputFrame;
uniform highp vec4 uInputClamp;

// Each well encodes: (normX, normY, deflectionStrength, einsteinRadius)
uniform vec4 uWell0;
uniform vec4 uWell1;
uniform vec4 uWell2;
uniform vec4 uWell3;
uniform float uAspect;
uniform float uFieldBoost;
uniform float uTime;

void accumulateWell(vec2 local, vec4 well, inout vec2 totalShift, inout float ringGlow) {
  if (well.z <= 0.0001 || well.w <= 0.0001) return;

  vec2 d = local - well.xy;
  vec2 dCorr = vec2(d.x * uAspect, d.y);
  float dist = length(dCorr);
  float rE = well.w;

  // Smooth spatial reach cutoff so far background stays undisturbed
  float outerReach = rE * (4.4 + uFieldBoost * 1.1);
  if (dist > outerReach) return;

  float env = smoothstep(outerReach, rE * 0.28, dist);
  // Softened inverse-distance gravitational light deflection
  float bend = (well.z * rE * rE) / (dist * dist + rE * rE * 0.42);
  vec2 dir = dCorr / max(dist, 0.0004);

  // Pull sample inward -> background starlight visibly stretches tangentially into lensing arcs
  vec2 shift = -dir * (bend * env);
  shift.x /= max(uAspect, 0.25);
  totalShift += shift;

  // Delicate Einstein-ring optical refraction sheen around r ≈ rE
  float ringBand = exp(-pow((dist - rE * 1.04) / max(rE * 0.19, 0.004), 2.0));
  float angularMod = 0.72 + 0.28 * sin(atan(dCorr.y, dCorr.x) * 2.0 - uTime * 0.18);
  ringGlow += ringBand * angularMod * well.z * (0.28 + uFieldBoost * 0.55);
}

void main() {
  vec2 frameToInput = uOutputFrame.zw / max(uInputSize.xy, vec2(1.0));
  vec2 local = vTextureCoord / max(frameToInput, vec2(1e-5));

  vec2 totalShift = vec2(0.0);
  float ringGlow = 0.0;

  accumulateWell(local, uWell0, totalShift, ringGlow);
  accumulateWell(local, uWell1, totalShift, ringGlow);
  accumulateWell(local, uWell2, totalShift, ringGlow);
  accumulateWell(local, uWell3, totalShift, ringGlow);

  // Clamp maximum UV warp so extreme close encounters never artifact
  float shiftLen = length(totalShift);
  if (shiftLen > 0.095) {
    totalShift = totalShift * (0.095 / shiftLen);
  }

  vec2 baseUV = vTextureCoord + totalShift * frameToInput;
  vec4 sampleCol = texture(uTexture, clamp(baseUV, uInputClamp.xy, uInputClamp.zw));

  // Whisper-subtle gravitational spectral dispersion along strong deflection edges
  if (shiftLen > 0.0035) {
    vec2 chromaOffset = totalShift * 0.09 * frameToInput;
    float rCh = texture(uTexture, clamp(baseUV + chromaOffset, uInputClamp.xy, uInputClamp.zw)).r;
    float bCh = texture(uTexture, clamp(baseUV - chromaOffset, uInputClamp.xy, uInputClamp.zw)).b;
    sampleCol.r = mix(sampleCol.r, rCh, 0.42);
    sampleCol.b = mix(sampleCol.b, bCh, 0.42);
  }

  // Restrained warm mineral Einstein-ring refraction highlight (premultiplied alpha safe)
  vec3 lensTint = vec3(0.92, 0.87, 0.79);
  float glow = min(0.18, ringGlow);
  vec3 finalRgb = sampleCol.rgb + lensTint * glow;
  float finalA = min(1.0, sampleCol.a + glow * 0.65);

  finalColor = vec4(finalRgb, finalA);
}
`

export interface LensingWellUniform {
  normX: number
  normY: number
  strength: number
  radius: number
}

export interface GravitationalLensingHandle {
  filter: Filter
  updateWells(wells: readonly LensingWellUniform[], aspect: number, fieldBoost: number, timeSec: number): void
}

export function createGravitationalLensingFilter(): GravitationalLensingHandle {
  const filter = Filter.from({
    gl: {
      vertex: defaultFilterVert,
      fragment: GRAVITATIONAL_LENSING_FRAGMENT,
    },
    resources: {
      lensUniforms: {
        uWell0: { value: new Float32Array([0.5, 0.5, 0, 0.06]), type: 'vec4<f32>' },
        uWell1: { value: new Float32Array([0.5, 0.5, 0, 0.06]), type: 'vec4<f32>' },
        uWell2: { value: new Float32Array([0.5, 0.5, 0, 0.06]), type: 'vec4<f32>' },
        uWell3: { value: new Float32Array([0.5, 0.5, 0, 0.06]), type: 'vec4<f32>' },
        uAspect: { value: 1.6, type: 'f32' },
        uFieldBoost: { value: 0.0, type: 'f32' },
        uTime: { value: 0.0, type: 'f32' },
      },
    },
    resolution: 1,
    antialias: 'off',
  })

  const uniforms = filter.resources.lensUniforms.uniforms as {
    uWell0: Float32Array
    uWell1: Float32Array
    uWell2: Float32Array
    uWell3: Float32Array
    uAspect: number
    uFieldBoost: number
    uTime: number
  }

  const slots = [uniforms.uWell0, uniforms.uWell1, uniforms.uWell2, uniforms.uWell3] as const

  const updateWells = (
    wells: readonly LensingWellUniform[],
    aspect: number,
    fieldBoost: number,
    timeSec: number,
  ): void => {
    for (let i = 0; i < 4; i++) {
      const slot = slots[i]!
      const w = wells[i]
      if (w) {
        slot[0] = w.normX
        slot[1] = w.normY
        slot[2] = w.strength
        slot[3] = w.radius
      } else {
        slot[0] = 0.5
        slot[1] = 0.5
        slot[2] = 0
        slot[3] = 0.01
      }
    }
    uniforms.uAspect = aspect
    uniforms.uFieldBoost = fieldBoost
    uniforms.uTime = timeSec
  }

  return { filter, updateWells }
}
