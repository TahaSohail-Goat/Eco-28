# Residence hero

The opening is a reversible journey through one original four-storey concept residence. One Three.js world contains the exterior, furnished rooms, connected stairs, and terrace. It is labelled as a concept visualization.

## Source map

| File | Responsibility |
| --- | --- |
| `src/components/home/HeroScene.tsx` | Scroll pin, opening copy, loading/fallback, and editorial transition |
| `src/components/home/ResidenceTour.tsx` | Responsive tour player, captions, visibility lifecycle |
| `src/components/home/tourPlayer.ts` | Bounded decode cache, background fetch queue, frame pacing |
| `src/content/residenceTour.ts` | Frame count, image dimensions, frame URLs |
| `scripts/assets/capture-residence.mjs` | Reproducible capture of the original camera journey |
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

The production hero plays 361 WebP camera poses baked from the original Three.js residence. The camera route, moving entrance, room sequence, floor captions, reverse scrolling and final editorial reveal are retained. Live model rendering is a development-only authoring path, available at `/?capture-residence=1`. Visitors do not download the residence models, textures or its WebGL renderer.

The wide set is 960 x 540 (10.52 MiB encoded); the portrait set is 540 x 960 (8.64 MiB encoded). A visit fetches only the active orientation. Three fetches run concurrently, prioritizing the current pose and its neighbors. The decoded window is capped at 24 MiB of RGBA pixels; evicted ImageBitmaps are explicitly closed. Encoded frames remain available for reverse scrolling. Only requested changes paint: the canvas and fetch/decode queue pause when off screen or in a hidden tab. Portrait/landscape changes dispose the previous player and its cache.

The player targets at most 60 paints per second, and paints only when the camera frame changes. Sustained frame intervals above 25ms lower its paint budget to 30fps while document scrolling remains native. Frame pacing carries timing remainders forward for 90/120/144Hz displays. This limits work; it is not a hardware-independent frame-rate guarantee. Image delivery still depends on the visitor's connection; a pending frame retains the previous image rather than blanking the canvas.

Reduced motion, Save-Data, 2G, short landscape viewports, or image initialization failure restore the poster and ordinary content/navigation. Devices reporting 2 GB can now use the bounded image player. Deep links to lower sections defer loading the hero until it is visited.

## Phones and tablets

All devices use the same pinned GSAP residence-to-editorial timeline. Touch and weaker laptop GPUs use lighter supporting effects:

- The hero always draws 518,400 pixels, independent of device DPR, with no geometry, lights or shaders at runtime.
- Captions update only at chapter changes. Projected SVG callouts and the per-frame progress bar are omitted.
- The ivory reveal uses a composited transform. Interiors use an animated photo grid, materials use an animated normal-flow composition, and models use a native swipe ribbon on constrained devices, avoiding extra full-screen pins and overlapping photo layers.
- Extra photo WebGL is limited to known higher-end dedicated GPUs (`src/hooks/graphicsBudget.ts`). Unknown, integrated, entry-level and touch GPUs retain animated CSS photo compositions.
- Text and supporting images enter once through a shared IntersectionObserver and CSS transform/opacity transitions.
- Backdrop blur and layered photo shadows are disabled on constrained GPUs. The gallery mounts only nearby cards there.
- Native scrolling replaces the JavaScript wheel interceptor. Header navigation is sampled every 160ms. Mobile browser-bar height changes do not freeze camera updates or rebuild the pin.

Avoid per-frame DOM writes on this path: on this long page each one costs a phone a layer-sorting pass.

## Maintenance

After changing the camera, materials or residence geometry, regenerate both frame sets with the local dev server running:

```sh
npm run dev
node scripts/assets/capture-residence.mjs
```

The capture helper resumes completed files. For a new design, use a new versioned output folder and update `tourFrameUrl`; otherwise remove only the old generated frames before recapturing. The original posters should also match the opening pose.

See [asset preparation and licensing](assets.md). Build and run `npm run test:performance` against the production preview. The legacy live-WebGL residence test targets the previous renderer; it does not validate the production frame player. Test image failure, orientation changes, reverse scrolling, reduced motion and native touch input with the current performance suite.

This is an authored concept visualization with simplified foliage. Browser emulation and CPU throttling do not replace checking the client's physical laptop and phone. See the [QA limitations](qa-report.md).
