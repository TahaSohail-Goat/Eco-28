import { residenceTour, type TourFormat } from "../../content/residenceTour";

const batchSize = 12;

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
  // Portrait playback is the expensive path on phones: a 540x960 frame is
  // decoded for every requested pose. Keeping every second source frame still
  // gives the scroll journey 180 distinct poses, while halving image fetches
  // and decode pressure during a fast swipe.
  const stride = 2;
  const last = Math.floor((residenceTour.frames - 1) / stride);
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
  let desired = 0, frame = 0, painted = -1, lastPaint = 0;
  let direction = 1;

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
    if (time - lastPaint < 1000 / 60 - 0.5) { schedule(); return; }
    const wanted = Math.round(desired);
    // Keep the last image until the requested frame is decoded. Repainting an
    // unchanged pose wastes bandwidth between CPU and GPU, especially in Safari.
    const closest = images.has(wanted) ? wanted : [...images.keys()].reduce<number | null>((best, index) =>
      best === null || Math.abs(index - wanted) < Math.abs(best - wanted) ? index : best, null);
    if (closest === null || Math.abs(closest - wanted) > 3 || painted === closest) return;
    const image = images.get(closest)!;
    context.globalAlpha = 1;
    context.drawImage(image.image, 0, 0, width, height);
    // Carry the remainder forward: a 60fps budget must also pace correctly on
    // 90/120/144Hz screens, rather than rounding every frame down to 48/36fps.
    lastPaint = time - ((time - lastPaint) % (1000 / 60));
    painted = closest;
    state.frame = closest;
    if (!ready) { ready = true; onReady(); }
  };
  const decode = async () => {
    if (decoding || disposed || !active || document.hidden) return;
    const target = Math.round(desired);
    let next: number | undefined;
    for (let gap = 0; gap < limit / 2 && next === undefined; gap++) {
      next = [target + gap * direction, target - gap * direction].find(index =>
        blobs.has(index) && !images.has(index) && !failed.has(index),
      );
    }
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
  const failedBatches = new Set<number>();
  const pump = () => {
    if (disposed || !active || document.hidden) return;
    void decode();
    const current = Math.floor(Math.round(desired) / batchSize);
    for (const batch of [current, current + direction, current - direction]) {
      if (fetching.size >= 2) break;
      const first = batch * batchSize;
      if (first < 0 || first > last || blobs.has(first) || fetching.has(batch) || failedBatches.has(batch)) continue;
      fetching.add(batch);
      void fetch(`/media/residence-tour/${format}/frames-v1-${batch}.bin`, { signal: abort.signal, cache: "force-cache" })
        .then(response => {
          if (!response.ok) throw Error("Missing tour batch");
          return response.arrayBuffer();
        })
        .then(buffer => {
          if (disposed) return;
          const count = Math.min(batchSize, last - first + 1);
          const lengths = new DataView(buffer);
          let offset = count * 4;
          const frames: Blob[] = [];
          for (let i = 0; i < count; i++) {
            const end = offset + lengths.getUint32(i * 4, true);
            if (end <= offset || end > buffer.byteLength) throw Error("Invalid tour batch");
            frames.push(new Blob([new Uint8Array(buffer, offset, end - offset)], { type: "image/webp" }));
            offset = end;
          }
          frames.forEach((image, i) => blobs.set(first + i, image));
        })
        .catch(() => {
          if (disposed) return;
          failedBatches.add(batch);
          if (!ready && batch === Math.floor(Math.round(desired) / batchSize)) onFailure();
        })
        .finally(() => { fetching.delete(batch); pump(); });
    }
  };
  return {
    seek(progress: number) {
      const next = Math.max(0, Math.min(1, progress)) * last;
      if (active && Math.round(next) === Math.round(desired) && (frame || ready)) return;
      if (Math.abs(next - desired) > 0.01) direction = next > desired ? 1 : -1;
      desired = next;
      active = true;
      pump(); schedule();
    },
    pause() { active = false; cancelAnimationFrame(frame); frame = 0; },
    dispose() {
      disposed = true; abort.abort(); cancelAnimationFrame(frame);
      images.forEach(image => image.dispose()); images.clear(); blobs.clear();
    },
  };
}
