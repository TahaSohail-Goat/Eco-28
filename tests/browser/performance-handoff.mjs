import { chromium, webkit } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";

const origin = process.env.QA_ORIGIN || "http://127.0.0.1:4173";
const results = [];
const output = "output/playwright";
await mkdir(output, { recursive: true });
const check = (value, message) => { if (!value) throw Error(message); };

async function run(engine, launchOptions, scenarios) {
  const browser = await engine.launch({ headless: true, ...launchOptions });
  try {
    for (const scenario of scenarios) {
      const { name, viewport, touch = false, throttle = 1, memory = 4, dpr = touch ? 3 : 1 } = scenario;
      const context = await browser.newContext({ viewport, isMobile: touch, hasTouch: touch, deviceScaleFactor: dpr });
      await context.addInitScript(({ memory }) => {
        Object.defineProperty(navigator, "hardwareConcurrency", { get: () => 4 });
        Object.defineProperty(navigator, "deviceMemory", { get: () => memory });
      }, { memory });
      const page = await context.newPage();
      const errors = [], failed = [];
      page.on("pageerror", error => errors.push(error.message));
      page.on("response", response => { if (response.status() >= 400) failed.push(response.url()); });
      if (throttle > 1) {
        const cdp = await context.newCDPSession(page);
        await cdp.send("Emulation.setCPUThrottlingRate", { rate: throttle });
      }
      await page.goto(origin);
      await page.locator('.hero-sequence[data-renderer="sequence"]').waitFor({ timeout: 30000 });
      await page.waitForTimeout(4500);
      const seek = async p => {
        await page.evaluate(p => {
          const hero = document.querySelector(".hero-sequence"), spacer = hero.parentElement;
          window.dispatchEvent(new CustomEvent("studio:scroll-to", { detail: spacer.getBoundingClientRect().top + scrollY + (spacer.offsetHeight - hero.offsetHeight) * .82 * p }));
        }, p);
        await page.waitForFunction(p => Math.abs(document.querySelector(".residence-tour-canvas").tourState.frame - p * 360) < 2, p, { timeout: 15000 });
        await page.waitForTimeout(600);
        return await page.locator(".residence-tour-canvas").evaluate(canvas => canvas.tourState.frame);
      };
      const ground = await seek(.285);
      await seek(.735);
      const reverse = await seek(.285);
      check(Math.abs(ground - reverse) <= 1, `${name}: reversing did not restore the same camera pose`);
      await page.screenshot({ path: `${output}/${name}-ground.png` });
      // Measure a continuous scroll journey after nearby images have been cached.
      await seek(.15);
      const timing = await page.evaluate(async () => {
        const hero = document.querySelector(".hero-sequence"), spacer = hero.parentElement;
        const start = spacer.getBoundingClientRect().top + scrollY;
        const distance = (spacer.offsetHeight - hero.offsetHeight) * .82;
        const gaps = [];
        let first = 0, prior = 0;
        await new Promise(resolve => {
          const tick = time => {
            first ||= time;
            if (prior) gaps.push(time - prior);
            prior = time;
            const p = Math.min(1, (time - first) / 5000);
            window.scrollTo(0, start + distance * (.15 + p * .5));
            if (p < 1) requestAnimationFrame(tick); else resolve();
          };
          requestAnimationFrame(tick);
        });
        const sorted = [...gaps].sort((a, b) => a - b);
        return { frames: gaps.length, medianMs: sorted[Math.floor(sorted.length * .5)], p95Ms: sorted[Math.floor(sorted.length * .95)], stallsOver100ms: gaps.filter(gap => gap > 100).length };
      });
      const state = await page.evaluate(() => ({
        renderer: document.querySelector(".hero-sequence").dataset.renderer,
        fps: document.querySelector(".residence-tour-canvas").tourState.fps,
        pixels: document.querySelector(".residence-tour-canvas").width * document.querySelector(".residence-tour-canvas").height,
        overflow: document.documentElement.scrollWidth - innerWidth,
        dpr: devicePixelRatio,
        modelDownloads: performance.getEntriesByType("resource").filter(r => /model-experience|residence-realism/.test(r.name)).length,
      }));
      check(state.pixels <= 960 * 540, `${name}: canvas exceeded its fixed pixel budget`);
      check(state.modelDownloads === 0, `${name}: weak device downloaded the 3D engine or assets`);
      check(state.overflow <= 1, `${name}: horizontal page overflow`);
      check(timing.stallsOver100ms === 0, `${name}: sustained-scroll stall: ${JSON.stringify(timing)}`);
      console.log(JSON.stringify({ name, state, timing }));
      // Editorial transition and return, including native touch input on phones.
      await page.evaluate(() => {
        const hero = document.querySelector(".hero-sequence"), spacer = hero.parentElement;
        window.dispatchEvent(new CustomEvent("studio:scroll-to", { detail: spacer.getBoundingClientRect().top + scrollY + (spacer.offsetHeight - hero.offsetHeight) * .99 }));
      });
      await page.waitForFunction(() => !document.querySelector(".hero-editorial").inert);
      await page.waitForTimeout(700);
      await page.screenshot({ path: `${output}/${name}-editorial.png` });
      await seek(.3);
      if (touch && engine === chromium) {
        const cdp = await context.newCDPSession(page);
        const before = await page.evaluate(() => scrollY);
        await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 190, y: 700 }] });
        for (let index = 1; index <= 10; index++) {
          await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 190, y: 700 - index * 45 }] });
          await page.waitForTimeout(20);
        }
        await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        await page.waitForTimeout(800);
        const after = await page.evaluate(() => scrollY);
        check(after > before + 200, `${name}: native touch scrolling was trapped (${before} -> ${after})`);
      }
      // Test full-page navigation and keep the photo interactions available.
      await page.getByRole("button", { name: "Open navigation", exact: true }).count().then(async count => {
        if (!count || !await page.getByRole("button", { name: "Open navigation", exact: true }).isVisible()) return;
        await page.getByRole("button", { name: "Open navigation", exact: true }).click();
        await page.getByRole("dialog", { name: "Site navigation" }).waitFor();
        await page.keyboard.press("Escape");
      });
      await page.goto(`${origin}/#work`);
      await page.locator(".spatial-gallery").waitFor();
      await page.getByRole("button", { name: "View photograph", exact: true }).click();
      await page.locator("dialog.lightbox").waitFor();
      await page.keyboard.press("Escape");
      // A live reduced-motion change removes the hero pin and player.
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.waitForFunction(() => !document.querySelector(".residence-tour-canvas") && !document.querySelector(".hero-sequence").parentElement.classList.contains("pin-spacer"));
      check(errors.length === 0 && failed.length === 0, JSON.stringify({ name, errors, failed }));
      results.push({ name, ...state, timing, reverse: true, editorial: true, navigation: true, lightbox: true, reducedMotion: true });
      console.log(JSON.stringify(results.at(-1)));
      await context.close();
    }
  } finally { await browser.close(); }
}

async function edges() {
  const browser = await chromium.launch({ headless: true, channel: "chrome" });
  try {
    const page = await browser.newPage({ viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: true });
    await page.goto(`${origin}/#contact`);
    await page.waitForTimeout(800);
    check(await page.locator(".residence-tour-canvas").count() === 0, "Deep link loaded an off-screen tour");
    await page.evaluate(() => window.dispatchEvent(new CustomEvent("studio:scroll-to", { detail: 0 })));
    await page.locator('.hero-sequence[data-renderer="sequence"]').waitFor();
    await page.evaluate(() => {
      const hero = document.querySelector(".hero-sequence"), spacer = hero.parentElement;
      window.dispatchEvent(new CustomEvent("studio:scroll-to", { detail: (spacer.offsetHeight - hero.offsetHeight) * .82 * .59 }));
    });
    await page.waitForFunction(() => Math.abs(document.querySelector(".residence-tour-canvas").tourState.frame - 360 * .59) < 2);
    await page.waitForTimeout(800);
    await page.setViewportSize({ width: 1180, height: 820 });
    await page.waitForTimeout(1200);
    await page.waitForFunction(() => {
      const canvas = document.querySelector(".residence-tour-canvas");
      return canvas?.width === 960 && Math.abs(canvas.tourState.frame - 360 * .59) < 2;
    });
    // Repeated seek to the current frame must stay idle rather than render continuously.
    const mutations = await page.evaluate(async () => {
      let writes = 0;
      const observer = new MutationObserver(records => { writes += records.length; });
      observer.observe(document.querySelector(".residence-tour-canvas"), { attributes: true });
      await new Promise(resolve => setTimeout(resolve, 1000));
      observer.disconnect();
      return writes;
    });
    check(mutations === 0, `Idle player kept painting (${mutations} writes)`);
    const fallback = await browser.newPage();
    await fallback.route("**/residence-tour/**", route => route.abort());
    await fallback.goto(origin);
    await fallback.locator('.hero-sequence[data-renderer="static"]').waitFor();
    check(await fallback.locator(".residence-tour-canvas").count() === 0, "Image failure left a broken canvas");
    check(!await fallback.locator(".hero-editorial").evaluate(element => element.inert), "Image failure left editorial inert");
    await fallback.locator(".hero-opening").getByRole("link", { name: "Explore the work", exact: true }).click();
    await fallback.waitForURL("**/#work");
    results.push({ name: "edge-cases", deepLink: true, orientationRestoration: true, idle: true, imageFailure: true, fallbackNavigation: true });
    console.log(JSON.stringify(results.at(-1)));
    await page.close(); await fallback.close();
    const laptop = await browser.newPage({ viewport: { width: 1366, height: 768 } });
    await laptop.addInitScript(() => Object.defineProperty(navigator, "hardwareConcurrency", { get: () => 4 }));
    const cdp = await laptop.context().newCDPSession(laptop);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await laptop.goto(`${origin}/#interiors`);
    await laptop.waitForTimeout(1000);
    const sections = [];
    for (const id of ["interiors", "considered-detail", "model-studies"]) {
      const timing = await laptop.evaluate(async id => {
        const node = document.getElementById(id), spacer = node.parentElement;
        const pinned = spacer.classList.contains("pin-spacer");
        const start = (pinned ? spacer : node).getBoundingClientRect().top + scrollY;
        const distance = pinned ? spacer.offsetHeight - node.offsetHeight : node.offsetHeight;
        const gaps = []; let first = 0, prior = 0;
        await new Promise(done => {
          const tick = time => {
            first ||= time;
            if (prior) gaps.push(time - prior);
            prior = time;
            const p = Math.min(1, (time - first) / 2500);
            window.scrollTo(0, start + distance * p);
            if (p < 1) requestAnimationFrame(tick); else done();
          }; requestAnimationFrame(tick);
        });
        gaps.sort((a, b) => a - b);
        return { id, medianMs: gaps[Math.floor(gaps.length * .5)], p95Ms: gaps[Math.floor(gaps.length * .95)], stallsOver100ms: gaps.filter(gap => gap > 100).length };
      }, id);
      // These are cold section arrivals, unlike the warmed hero measurement.
      // Keep 95% of callbacks within the 30fps budget. Report cold raster/decode
      // spikes separately, rather than mislabelling this as a zero-stall claim.
      check(timing.p95Ms <= 33.4, `Secondary chapter exceeded its 30fps budget: ${JSON.stringify(timing)}`);
      sections.push(timing);
    }
    results.push({ name: "secondary-chapters", cpuThrottle: 4, sections });
    console.log(JSON.stringify(results.at(-1)));
  } finally { await browser.close(); }
}

if (process.env.QA_ONLY_WEBKIT !== "1" && process.env.QA_ONLY_EDGES !== "1") await run(chromium, { channel: "chrome" }, [
  { name: "phone", viewport: { width: 390, height: 844 }, touch: true, memory: 2 },
  { name: "tablet", viewport: { width: 820, height: 1180 }, touch: true },
  { name: "weak-laptop", viewport: { width: 1366, height: 768 }, throttle: 4 },
]);
// Windows WebKit uses software compositing; use 1x for its functional/pacing
// check. Chromium phone/tablet tests above still exercise real 3x backing DPR.
// This is not an iPhone GPU benchmark; check physical Safari before handover.
if (process.env.QA_WEBKIT === "1" || process.env.QA_ONLY_WEBKIT === "1") await run(webkit, {}, [{ name: "webkit-phone", viewport: { width: 390, height: 844 }, touch: true, dpr: 1 }]);
if (process.env.QA_ONLY_WEBKIT !== "1") await edges();
await writeFile(`${output}/performance-handoff${process.env.QA_ONLY_WEBKIT === "1" ? "-webkit" : process.env.QA_ONLY_EDGES === "1" ? "-edges" : ""}.json`, JSON.stringify(results, null, 2));
