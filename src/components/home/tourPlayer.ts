import { residenceTour, tourFrameUrl, type TourFormat } from "../../content/residenceTour";

type Decoded = { image: CanvasImageSource; dispose: () => void };

/** A demand-driven player. Encoded frames are cheap; only a small window is
 * decoded. No full-tour Image[] allocation or permanent animation loop. */
export function createTourPlayer(
  canvas: HTMLCanvasElement,
  format: TourFormat,
  onReady: () => void,
  onFailure: () => void,
) {
  const { width, height } = residenceTour[format];
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) { onFailure(); return { seek: () => {}, pause: () => {}, dispose: () => {} }; }
  const last = residenceTour.frames - 1;
  // At most 24 MiB of decoded RGBA pixels, regardless of screen DPR.
  const limit = Math.max(4, Math.floor(24 * 1024 * 1024 / (width * height * 4)));
  const blobs = new Map<number, Blob>();
  const images = new Map<number, Decoded>();
  const fetching = new Set<number>();
  const failed = new Set<number>();
  const abort = new AbortController();
  const state = { frame: -1, fps: 60 };
  // JS-only diagnostics avoid invalidating WebKit's page-wide style/layer tree.
  Object.assign(canvas, { tourState: state });
  let active = true, disposed = false, decoding = false, ready = false;
  let desired = 0, frame = 0, painted = -1, lastPaint = 0, fps = 60;
  let previous = 0;
  const intervals: number[] = [];
  let nextBackground = 0;

  const trim = () => {
    while (images.size > limit) {
      const farthest = [...images.keys()].sort((a, b) => Math.abs(b - desired) - Math.abs(a - desired))[0];
      images.get(farthest)!.dispose();
      images.delete(farthest);
    }
  };
  const schedule = () => {
    if (!disposed && active && !document.hidden && !frame) frame = requestAnimationFrame(paint);
  };
  const paint = (time: number) => {
    frame = 0;
    if (disposed || !active || document.hidden) return;
    if (time - lastPaint < 1000 / fps - 0.5) { schedule(); return; }
    if (previous && time - previous < 120) intervals.push(time - previous);
    else intervals.length = 0;
    previous = time;
    if (intervals.length === 24) {
      if (intervals.sort((a, b) => a - b)[12] > 25) fps = 30;
      intervals.length = 0;
    }
    const wanted = Math.round(desired);
    // Keep the last image until the requested frame is decoded. Repainting an
    // unchanged pose wastes bandwidth between CPU and GPU, especially in Safari.
    const image = images.get(wanted);
    if (!image || painted === wanted) return;
    context.globalAlpha = 1;
    context.drawImage(image.image, 0, 0, width, height);
    // Carry the remainder forward: a 60fps budget must also pace correctly on
    // 90/120/144Hz screens, rather than rounding every frame down to 48/36fps.
    lastPaint = time - ((time - lastPaint) % (1000 / fps));
    painted = wanted;
    state.frame = wanted;
    state.fps = fps;
    if (!ready) { ready = true; onReady(); }
  };
  const decode = async () => {
    if (decoding || disposed || !active || document.hidden) return;
    const target = Math.round(desired);
    const next = [...blobs.keys()]
      .filter(index => !images.has(index) && !failed.has(index) && Math.abs(index - target) < limit / 2)
      .sort((a, b) => Math.abs(a - desired) - Math.abs(b - desired))[0];
    if (next === undefined) return;
    decoding = true;
    try {
      let decoded: Decoded;
      if (typeof createImageBitmap === "function") {
        const bitmap = await createImageBitmap(blobs.get(next)!);
        decoded = { image: bitmap, dispose: () => bitmap.close() };
      } else {
        const image = new Image();
        const url = URL.createObjectURL(blobs.get(next)!);
        try { image.src = url; await image.decode(); }
        finally { URL.revokeObjectURL(url); }
        decoded = { image, dispose: () => { image.src = ""; } };
      }
      if (disposed || Math.abs(next - desired) >= limit / 2) decoded.dispose();
      else { images.set(next, decoded); trim(); schedule(); }
    } catch {
      failed.add(next);
      if (!ready && next === target) onFailure();
    } finally {
      decoding = false;
      // Yield to scrolling between decodes, even on browsers without workers.
      if (!disposed) void new Promise<void>(resolve => setTimeout(resolve, 0)).then(decode);
    }
  };
  const wantedFetch = () => {
    const target = Math.round(desired);
    const candidates = [target, Math.floor(desired), Math.min(last, Math.ceil(desired))];
    for (let gap = 1; gap <= 8; gap++) candidates.push(target + gap, target - gap);
    // Seed the entire journey before filling gaps. A fast seek can immediately
    // request its exact pose without waiting for a sequential download queue.
    for (let index = 0; index <= last; index += 12) candidates.push(index);
    while (nextBackground <= last && (blobs.has(nextBackground) || fetching.has(nextBackground) || failed.has(nextBackground))) nextBackground++;
    candidates.push(nextBackground);
    return candidates.find(index => index >= 0 && index <= last && !blobs.has(index) && !fetching.has(index) && !failed.has(index));
  };
  const pump = () => {
    if (disposed || !active || document.hidden) return;
    void decode();
    while (fetching.size < 3) {
      const index = wantedFetch();
      if (index === undefined) break;
      fetching.add(index);
      void fetch(tourFrameUrl(format, index), { signal: abort.signal, cache: "force-cache" })
        .then(response => { if (!response.ok) throw Error("Missing tour frame"); return response.blob(); })
        .then(blob => { if (!disposed) blobs.set(index, blob); })
        .catch(() => { if (!disposed) { failed.add(index); if (!ready && index === Math.round(desired)) onFailure(); } })
        .finally(() => { fetching.delete(index); pump(); });
    }
  };
  return {
    seek(progress: number) {
      desired = Math.max(0, Math.min(1, progress)) * last;
      active = true;
      trim(); pump(); schedule();
    },
    pause() { active = false; cancelAnimationFrame(frame); frame = 0; previous = 0; intervals.length = 0; },
    dispose() {
      disposed = true; abort.abort(); cancelAnimationFrame(frame);
      images.forEach(image => image.dispose()); images.clear(); blobs.clear();
    },
  };
}
