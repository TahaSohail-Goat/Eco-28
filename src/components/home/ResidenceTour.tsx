import { useEffect, useRef, type RefObject } from "react";
import { chapterAt, residenceChapters } from "../../content/heroWalkthrough";
import { createTourPlayer } from "./tourPlayer";

/** Same camera journey as WebGL, with a fixed pixel and decoded-memory budget. */
export function ResidenceTour({ progress, redraw, overlay, onReady, onFailure }: {
  progress: RefObject<number>;
  redraw: RefObject<(() => void) | null>;
  overlay: RefObject<HTMLDivElement | null>;
  onReady: () => void;
  onFailure: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const node = canvas.current!;
    const portrait = matchMedia("(orientation: portrait)");
    let player: ReturnType<typeof createTourPlayer>;
    let visible = true, chapterIndex = -1;
    const hud = overlay.current;
    const title = hud?.querySelector<HTMLElement>("[data-residence-title]");
    const subtitle = hud?.querySelector<HTMLElement>("[data-residence-subtitle]");
    const indexLabel = hud?.querySelector<HTMLElement>("[data-residence-index]");
    const levelLabel = hud?.querySelector<HTMLElement>("[data-residence-level]");
    const levels = hud?.querySelectorAll<HTMLElement>("[data-level]");
    const update = () => {
      if (!visible || document.hidden) { player.pause(); return; }
      player.seek(progress.current);
      const chapter = chapterAt(progress.current);
      const index = residenceChapters.indexOf(chapter);
      // Update captions once per chapter; no projected SVG or per-frame HUD writes.
      if (index === chapterIndex || !hud) return;
      chapterIndex = index;
      title!.textContent = chapter.title;
      subtitle!.textContent = chapter.subtitle;
      indexLabel!.textContent = `0${index + 1} — 08`;
      levelLabel!.textContent = chapter.level < 0 ? "EXTERIOR" : `LEVEL 0${chapter.level}`;
      hud.dataset.level = String(chapter.level);
      hud.dataset.chapter = String(index);
      levels?.forEach(level => { level.dataset.active = String(Number(level.dataset.level) === chapter.level); });
    };
    const configure = () => {
      player?.dispose();
      player = createTourPlayer(node, portrait.matches ? "portrait" : "wide", onReady, onFailure);
      update();
    };
    configure();
    redraw.current = update;
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    });
    observer.observe(node);
    document.addEventListener("visibilitychange", update);
    portrait.addEventListener("change", configure);
    return () => {
      redraw.current = null; observer.disconnect(); player.dispose();
      document.removeEventListener("visibilitychange", update);
      portrait.removeEventListener("change", configure);
    };
  }, [progress, redraw, overlay, onReady, onFailure]);
  return <canvas ref={canvas} className="residence-tour-canvas" aria-hidden="true" />;
}
