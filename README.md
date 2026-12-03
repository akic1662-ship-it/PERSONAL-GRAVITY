# PERSONAL GRAVITY · M1 Universe Playground

An experimental scientific digital art instrument combining 2D N-body gravitational simulation, GPU-accelerated PixiJS v8 WebGL particle layers, a custom WebGL2 GLSL Gravitational Lensing shader, and a restrained dark-observatory observation interface.

## Interaction Philosophy

The universe is deterministically generated and evolves autonomously. Users observe, explore, and inspect without manipulating physical body parameters:

- **PAN**: Drag empty space (or single-finger drag on mobile) to pan the camera
- **ZOOM**: Mouse wheel, trackpad pinch, or mobile two-finger pinch to zoom
- **INSPECT**: Click / tap any celestial body to view its personal gravity meaning and live telemetry
- **PLAY / PAUSE** (`Space`): Pause or resume autonomous orbital motion
- **DISPLAY TOGGLES**: `TRAILS` (`T`), `FIELD` (`F`), `LABELS` (`L`)
- **RESET VIEW** (`R` / `0`): Restore default observatory camera framing

## Six Cosmic Visual Systems

1. **DEEP SPACE PARTICLES** — 3-layer parallax starfield (`far / mid / near`) with Simplex-noise galactic clustering, independent drift, and gentle scintillation
2. **COSMIC DUST** — Mineral dust veils advected by 2D Simplex Curl-Noise and localized gravitational pull
3. **ORBITAL PARTICLES** — Mass-weighted planetary dust rings, Keplerian orbital micro-particles, and distance-emitted trajectory wakes
4. **STELLAR ENERGY** — Core photosphere pulsation, directional solar eruptions, corona embers, and restrained harmonic ripples per archetype
5. **GRAVITATIONAL LENSING** — Custom WebGL2 GLSL multi-well gravitational lensing shader warping background starlight & dust around dominant masses, paired with Marching-Squares equipotential contours and RK2 gravitational streamlines in `FIELD` mode
6. **GENERATIVE FLOW FIELD** — Multi-octave divergence-free Curl-Noise particle streams with velocity-aligned micro-filaments

## Architecture

```text
src/
├── types/universe.ts                                 # Core domain types + future 8 Cosmic Signature contracts
├── data/celestialBodies.ts                           # Config-driven catalog of 7 celestial bodies (AU..ME)
├── engine/
│   ├── UniverseSimulation.ts                         # Single shared rAF loop orchestrator + visibility/reduced-motion
│   ├── math/noise.ts                                 # Deterministic 2D Simplex, FBM & Curl Noise
│   ├── generator/{seedRandom,universeGenerator}.ts   # Reproducible FNV-1a/Mulberry32 generator + Signature registry
│   ├── physics/{gravity,integrator,collision}.ts     # Softened 2D N-body Velocity Verlet engine
│   ├── rendering/
│   │   ├── pixiCosmicLayer.ts                        # PixiJS v8 WebGL GPU ParticleContainer pools (autoStart: false)
│   │   ├── shaders/gravitationalLensingFilter.ts     # Custom WebGL2 GLSL multi-well gravitational lensing filter
│   │   ├── renderer.ts                               # Transparent observatory Canvas 2D overlay composer
│   │   ├── bodyRenderer.ts                           # Unified 7-archetype body renderer + collision-free labels
│   │   ├── trailRenderer.ts                          # C1-continuous hierarchical orbital splines
│   │   └── fieldRenderer.ts                          # Marching-Squares equipotentials + RK2 streamlines
│   └── interaction/{cameraController,pointerController}.ts
├── components/universe/{UniverseCanvas,BodyInspector,BottomToolbar}.vue
└── views/UniversePlayground.vue
```

## Development

```bash
npm install
npm run dev
npm run build
```
