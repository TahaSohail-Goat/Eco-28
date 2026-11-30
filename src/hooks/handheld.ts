/** Phones and tablets, where touch is the primary input. They get a calm page:
 * no live 3D and no scroll-driven motion. Laptops never match, including touch
 * laptops whose main input is a mouse or trackpad. Mirrored in handheld.css.
 */
export const isHandheld =
  typeof window !== "undefined" &&
  window.matchMedia("(hover: none) and (pointer: coarse)").matches;
