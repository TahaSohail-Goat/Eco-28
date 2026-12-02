import { lightweightMotion } from "./graphicsBudget";

/** Phone and tablet entrances: one shared observer flips an attribute once, and
 * CSS (handheld.css) animates transform and opacity on the compositor. Nothing
 * runs while the visitor scrolls. Content stays visible if motion is reduced.
 */
let observer: IntersectionObserver | undefined;

export function enterOnScreen(nodes: Iterable<HTMLElement>, kind: "rise" | "lift" | "zoom" | "words") {
  if (!lightweightMotion || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return () => {};
  observer ??= new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      (entry.target as HTMLElement).dataset.shown = "";
      observer!.unobserve(entry.target);
    }
  }, { rootMargin: "0px 0px -24px 0px" });
  const list = [...nodes];
  for (const node of list) {
    node.dataset.enter = kind;
    observer.observe(node);
  }
  return () => {
    for (const node of list) {
      observer?.unobserve(node);
      delete node.dataset.enter;
      delete node.dataset.shown;
    }
  };
}
