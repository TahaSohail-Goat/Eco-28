// Bake the authored camera route once, so constrained devices never render its
// geometry at runtime. Requires the local Vite dev server, not production preview.
import { chromium } from "playwright";
import { mkdir, writeFile, stat } from "node:fs/promises";
import { resolve } from "node:path";

const origin = process.env.CAPTURE_ORIGIN || "http://127.0.0.1:5173";
const frames = 361;
const browser = await chromium.launch({ headless: true, channel: "chrome" });
try {
  for (const [name, width, height] of [["wide", 960, 540], ["portrait", 540, 960]]) {
    const directory = resolve("public/media/residence-tour", name);
    await mkdir(directory, { recursive: true });
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    page.on("pageerror", error => console.error(error));
    await page.goto(`${origin}/?capture-residence=1`);
    await page.locator('.hero-sequence[data-renderer="webgl"]').waitFor({ timeout: 90000 });
    // Keep document scrolling, resize refreshes and CSS entrances out of capture.
    await page.waitForTimeout(3500);
    let bytes = 0;
    for (let index = 0; index < frames; index++) {
      const file = resolve(directory, `${String(index).padStart(3, "0")}.webp`);
      // Interrupted captures can resume without re-encoding their completed frames.
      const existing = await stat(file).catch(() => null);
      if (existing?.size) { bytes += existing.size; continue; }
      const data = await page.evaluate(progress => new Promise((done, reject) => {
        const timeout = setTimeout(() => reject(Error("Capture frame timed out")), 15000);
        window.addEventListener("studio:residence-frame", event => {
          clearTimeout(timeout);
          done(event.detail.split(",")[1]);
        }, { once: true });
        window.dispatchEvent(new CustomEvent("studio:capture-residence", { detail: progress }));
      }), index / (frames - 1));
      const buffer = Buffer.from(data, "base64");
      await writeFile(file, buffer);
      bytes += buffer.length;
      if (index % 30 === 0) console.log(`${name}: ${index + 1}/${frames}`);
    }
    console.log(`${name}: ${(bytes / 1048576).toFixed(2)} MiB, ${frames} frames`);
    await context.close();
  }
} finally { await browser.close(); }
