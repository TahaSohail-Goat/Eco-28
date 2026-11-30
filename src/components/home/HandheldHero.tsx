import { lazy, Suspense, useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { site } from "../../content/site";
import { chapterAt, heroWalkthrough, residenceChapters } from "../../content/heroWalkthrough";
import { Arrow } from "../Arrow";
import { EditorialHeading } from "../type/EditorialHeading";
import { CanvasBoundary } from "../three/CanvasBoundary";
import { FacadePanelReveal } from "./FacadePanelReveal";
import { ResidenceStills } from "./ResidenceStills";
import { WalkthroughLoader } from "./WalkthroughLoader";
import { canAnimate, opensOnHero } from "./heroSupport";

const HeroWalkthroughCanvas = lazy(() => import("../three/HeroWalkthroughCanvas"));

/** Screens of scrolling that carry the whole tour. */
const TOUR_SCREENS = 4;
/** The camera eases toward the finger and never exceeds this share of the tour per second. */
const FOLLOW_SECONDS = 0.14;
const MAX_SPEED = 0.7;
/** Viewpoints used by devices too slow to animate between them. */
const STOPS = [0, 0.19, 0.285, 0.478, 0.59, 0.735, 0.81, 1];

/** The residence tour for phones and tablets. The browser's own sticky
 * positioning holds the stage, and the only animation loop is the renderer's,
 * which runs while the camera is moving and is idle otherwise.
 */
export function HandheldHero() {
  const [supported] = useState(canAnimate);
  const [failed, setFailed] = useState(false);
  const live = supported && !failed;
  const [ready, setReady] = useState(false);
  const [loadScene, setLoadScene] = useState(opensOnHero);
  const [intro, setIntro] = useState<"running" | "done" | null>(() =>
    supported && opensOnHero() ? "running" : null,
  );
  const [loaderDone, setLoaderDone] = useState(false);
  const track = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLElement>(null);
  const media = useRef<HTMLDivElement>(null);
  const caption = useRef<HTMLDivElement>(null);
  const progress = useRef(0);
  const goal = useRef(0);
  const redraw = useRef<(() => void) | null>(null);
  const noOverlay = useRef<HTMLDivElement>(null);
  const assetProgress = useRef<number | null>(null);
  const still = useRef(0);
  const noRedraw = useRef<(() => void) | null>(null);
  const visible = useRef(true);
  const stepped = useRef(false);
  const chapterShown = useRef(0);

  const onReady = useCallback(() => setReady(true), []);
  const onFailure = useCallback(() => setFailed(true), []);
  const onAssetProgress = useCallback((fraction: number) => {
    assetProgress.current = fraction;
  }, []);
  const onIntroExit = useCallback(() => setIntro("done"), []);
  const onLoaderDone = useCallback(() => setLoaderDone(true), []);
  const onStruggle = useCallback(() => {
    stepped.current = true;
    stage.current?.setAttribute("data-quality", "stepped");
    redraw.current?.();
  }, []);

  // Writes only when something visibly changes: each DOM write costs a phone a frame.
  const describe = useCallback((p: number) => {
    const node = stage.current;
    if (!node) return;
    const touring = String(p > 0.035);
    if (node.dataset.touring !== touring) node.dataset.touring = touring;
    const chapter = chapterAt(p);
    const index = residenceChapters.indexOf(chapter);
    if (index === chapterShown.current) return;
    chapterShown.current = index;
    const box = caption.current!;
    box.querySelector("[data-tour-index]")!.textContent = `0${index + 1} — 0${residenceChapters.length}`;
    box.querySelector("[data-tour-title]")!.textContent = chapter.title;
    box.querySelector("[data-tour-subtitle]")!.textContent = chapter.subtitle;
    box.animate(
      [{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }],
      { duration: 360, easing: "cubic-bezier(.2,.65,.3,1)" },
    );
  }, []);

  /** Called by the renderer before each frame; true asks for another one. */
  const follow = useCallback((delta: number) => {
    // Off screen there is nothing to animate: jump ahead and let the loop stop.
    if (!visible.current) {
      progress.current = goal.current;
      return false;
    }
    let target = goal.current;
    if (stepped.current)
      target = STOPS.reduce((best, stop) => (Math.abs(stop - target) < Math.abs(best - target) ? stop : best));
    const gap = target - progress.current;
    let moving = false;
    if (stepped.current || Math.abs(gap) < 0.0006) {
      if (stepped.current && Math.abs(gap) > 0.001)
        media.current?.querySelector(".hero-walkthrough")?.animate(
          [{ opacity: 0.35 }, { opacity: 1 }],
          { duration: 450, easing: "ease-out" },
        );
      progress.current = target;
    } else {
      // The first frame after a pause reports the whole pause, so cap the step.
      const dt = Math.min(delta, 1 / 30);
      const eased = gap * (1 - Math.exp(-dt / FOLLOW_SECONDS));
      progress.current += Math.sign(eased) * Math.min(Math.abs(eased), MAX_SPEED * dt);
      moving = true;
    }
    describe(progress.current);
    // Record the camera position only once it comes to rest (read by browser checks).
    if (!moving) stage.current?.closest(".handheld-hero")?.setAttribute("data-progress", progress.current.toFixed(4));
    return moving;
  }, [describe]);

  useEffect(() => {
    if (!live || !loadScene || ready) return;
    const timer = window.setTimeout(onFailure, 40000);
    return () => clearTimeout(timer);
  }, [live, loadScene, ready, onFailure]);

  useEffect(() => {
    if (!live) return;
    const node = track.current!;
    const view = stage.current!;
    let start = 0;
    let distance = 1;
    const measure = () => {
      const held = parseFloat(getComputedStyle(view).top) || 0;
      start = node.getBoundingClientRect().top + window.scrollY - held;
      distance = Math.max(1, node.offsetHeight - view.offsetHeight);
    };
    const update = () => {
      const next = Math.max(0, Math.min(1, (window.scrollY - start) / distance));
      if (next === goal.current) return;
      goal.current = next;
      if (visible.current) redraw.current?.();
    };
    measure();
    update();
    const resize = new ResizeObserver(() => {
      measure();
      update();
    });
    resize.observe(node);
    // Off screen: stop asking for frames and drop the canvas from compositing.
    let deferred = !opensOnHero();
    const screen = new IntersectionObserver(([entry]) => {
      visible.current = entry.isIntersecting;
      media.current!.style.visibility = entry.isIntersecting ? "" : "hidden";
      if (!entry.isIntersecting) return;
      if (!deferred) setLoadScene(true);
      redraw.current?.();
    });
    screen.observe(node);
    // A link into the page must not load the tour until the visitor comes back to it.
    const navigated = () => {
      if (!deferred) return;
      deferred = false;
      if (visible.current) setLoadScene(true);
    };
    const wake = () => {
      if (!document.hidden && visible.current) redraw.current?.();
    };
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("touchstart", navigated, { passive: true });
    document.addEventListener("visibilitychange", wake);
    return () => {
      resize.disconnect();
      screen.disconnect();
      window.removeEventListener("scroll", update);
      window.removeEventListener("touchstart", navigated);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [live]);

  return (
    <div
      className="hero-sequence residence-sequence handheld-hero"
      data-static="true"
      data-live={live}
      data-scene="hero"
      data-renderer={live ? (ready ? "webgl" : "loading") : "static"}
    >
      <div ref={track} className="handheld-track" style={{ "--tour-screens": TOUR_SCREENS } as CSSProperties}>
        <section
          ref={stage}
          className="hero hero-stage"
          aria-labelledby="hero-title"
          data-static="true"
          data-scene-state={live && ready ? "ready" : "static"}
          data-intro={intro ?? undefined}
          data-touring="false"
        >
          <div ref={media} className="hero-media" aria-hidden="true">
            <picture>
              <source media="(max-width: 767px)" srcSet={heroWalkthrough.mobilePoster} />
              <img className="hero-poster" src={heroWalkthrough.poster} width="1920" height="1080" alt="" fetchPriority="high" />
            </picture>
            {live && loadScene && (
              <div className={`hero-walkthrough ${ready ? "is-ready" : ""}`}>
                <CanvasBoundary onFailure={onFailure}>
                  <Suspense fallback={null}>
                    <HeroWalkthroughCanvas progress={progress} redraw={redraw} overlay={noOverlay}
                      follow={follow} onStruggle={onStruggle}
                      onReady={onReady} onFailure={onFailure} onProgress={onAssetProgress} />
                  </Suspense>
                </CanvasBoundary>
              </div>
            )}
            <div className="hero-shade" />
          </div>
          {intro && !loaderDone && (
            <WalkthroughLoader assets={assetProgress} ready={ready || !live} onDone={onLoaderDone}
              onExit={onIntroExit} label="Welcome to eco28" light />
          )}
          <div className="hero-top">
            <span className="eyebrow">Architecture & Interior Design</span>
            <span className="eyebrow">One residence / Four levels</span>
          </div>
          <div className="hero-copy hero-opening">
            <p className="eyebrow">eco28 / Form & feeling</p>
            <EditorialHeading as="h1" id="hero-title" lead={site.hero[0]} emphasis={site.hero[1]} />
            <div className="hero-actions">
              <Link to="/#work" className="line-link">
                Explore the work <Arrow diagonal />
              </Link>
              <Link to="/#contact" className="quiet-link">
                Discuss a project
              </Link>
            </div>
          </div>
          <div ref={caption} className="handheld-caption" aria-hidden="true">
            <p className="residence-index">
              THE RESIDENCE / <span data-tour-index>01 — 0{residenceChapters.length}</span>
            </p>
            <h2 data-tour-title>{residenceChapters[0].title}</h2>
            <p data-tour-subtitle>{residenceChapters[0].subtitle}</p>
          </div>
          {live && (
            <p className="hero-scroll-cue">
              Scroll to step inside <span aria-hidden="true">&darr;</span>
            </p>
          )}
          <p className="sr-only">An original four-storey residence concept: scroll to tour the ground-floor living and dining spaces, the first-floor lounge, the second-floor suite, and the third-floor study and sky terrace.</p>
          <a className="hero-credit" href="/media/residence-realism/ATTRIBUTION.txt" target="_blank" rel="noopener noreferrer">
            Concept residence / Visual credits
          </a>
        </section>
      </div>
      {!live && <ResidenceStills />}
      <div className="hero-editorial">
        <FacadePanelReveal embedded threeDEnabled={false} progress={still} redraw={noRedraw} />
      </div>
    </div>
  );
}
