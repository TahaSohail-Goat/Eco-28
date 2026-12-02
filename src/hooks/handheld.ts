/** Phones/tablets with touch as the primary input. Mirrors handheld.css;
 * graphicsBudget also covers laptops whose GPUs need lighter effects. */
export const isHandheld =
  typeof window !== "undefined" &&
  window.matchMedia("(hover: none) and (pointer: coarse)").matches;
