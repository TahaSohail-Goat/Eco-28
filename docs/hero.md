# Residence hero

The opening is a reversible journey through one original four-storey concept residence. One Three.js world contains the exterior, furnished rooms, connected stairs, and terrace. It is labelled as a concept visualization.

## Source map

| File | Responsibility |
| --- | --- |
| `src/components/home/HeroScene.tsx` | Scroll pin, opening copy, loading/fallback, and editorial transition |
| `src/content/heroWalkthrough.ts` | Camera beats, labels, world anchors, and scroll budgets |
| `src/components/three/ResidenceModel.ts` | Architectural geometry and moving entrance |
| `src/components/three/ResidenceAssets.ts` | Licensed furniture and plant models |
| `src/components/three/ResidenceMaterials.ts` | Architectural surface palette |
| `src/components/three/ResidenceFinish.tsx` | Contact shading, tone mapping, and antialiasing |
| `src/components/three/HeroWalkthroughCanvas.tsx` | Camera interpolation, lighting, renderer lifecycle, and callout projection |

Floor surfaces are at 0, 3.5, 7, and 10.5 metres. Each ascent follows the same two-flight stair and intermediate landing. The house is approximately 14 × 11 metres, with eye height around 1.65 metres. Monotone cubic Hermite interpolation limits positional overshoot.

## Sequence

| Scene progress | View |
| --- | --- |
| 0–12% | Residence and landscaped approach |
| 12–22% | Entrance alignment and opening glass leaf |
| 22–36.2% | Ground-floor living, dining, and kitchen |
| 36.2–50% | First-floor lounge and guest suite |
| 50–64.1% | Second-floor master suite, dressing, and bathroom |
| 64.1–78.4% | Third-floor study and sky terrace |
| 78.4–100% | Pullback to the exterior |

The hero pin spans 7 extra desktop viewports or 6.5 mobile viewports. The residence occupies the first 82% of the full pin, followed by the ivory editorial reveal. The camera only advances with document scroll. Resize restoration preserves the current journey position; navigation takes precedence.

## Rendering and fallback

Local PBR maps, authored furniture, foliage, area fills, HDR lighting, and AgX output support the real-time scene. Static geometry is merged by material and floor. Native antialiasing keeps the scene sharp without a costly full-screen ambient-occlusion pass; mobile uses portrait framing.

The scene renders on demand. Canvas DPR is capped at 1.25; shadow maps are 1024px. Models and surface maps begin loading together. Materials compile asynchronously before the first reveal. Matching desktop/mobile posters cover loading.

Reduced motion, Save-Data, 2G connections, devices reporting at most 2 GB of memory, viewport height of 500px or less, initialization failure, and WebGL context loss show the same-house poster with ordinary content and navigation. The hero scene starts loading immediately on a normal opening, and waits until the hero is visited for deep links. No video or image-sequence fallback is shipped.

## Phones and tablets

Devices whose primary input is touch (`(hover: none) and (pointer: coarse)`, see `src/hooks/handheld.ts`) use `HandheldHero.tsx` instead of the pinned GSAP sequence. Laptops never take this path.

- CSS sticky positioning holds the stage; there is no ScrollTrigger pin, so address-bar resizes cannot stall the camera.
- The renderer's own demand loop eases the camera toward the scroll position (speed-limited). Nothing renders while idle or off screen.
- Geometry is merged across storeys, the canvas stays within about 1.6 million pixels, and it is not re-measured on scroll.
- Quality targets 60 fps (`src/components/three/framePacing.ts`): slow devices step down from 1.5x to 1x resolution, then move between fixed viewpoints. A frame-rate cap that resolution cannot beat restores the sharpest level.
- Physical materials are swapped for the standard shader, which looks the same with sheen and clearcoat off.
- Reduced motion, Save-Data, 2G, low memory, short landscape screens and WebGL failure show the poster plus still pictures from `public/media/residence-stills/`. Recapture them if the design changes.
- Other entrances run once in CSS (`src/hooks/enterOnScreen.ts`, `src/styles/handheld.css`). Keep new scroll effects off this path unless they run on the compositor.
- The portfolio gallery mounts only the cards near the selection.

Avoid per-frame DOM writes on this path: on this long page each one costs a phone a layer-sorting pass.

## Maintenance

Keep camera positions and callout anchors aligned with the actual openings and floor heights. Replace geometry and camera configuration together when adopting an approved client model. Keep metre-scale coordinates and optimize texture sizes, meshes, and lighting before delivery.

See [asset preparation and licensing](assets.md). Run the [residence and cinematic browser checks](testing.md) after changes, including reverse scrolling, intermediate resize, reduced motion, and forced graphics failure.

This is a real-time browser visualization with environment-reflected glass and simplified foliage. Offline path-traced fidelity and physical-device frame rates are separate production goals. See the [QA limitations](qa-report.md).
