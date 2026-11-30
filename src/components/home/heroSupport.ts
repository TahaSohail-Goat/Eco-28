import { sectionId } from "../scroll/anchors";

/** Whether this visit can run the live 3D residence at all. */
export function canAnimate() {
  const device = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean; effectiveType?: string };
  };
  return (
    !device.connection?.saveData &&
    !["slow-2g", "2g"].includes(device.connection?.effectiveType ?? "") &&
    (device.deviceMemory === undefined || device.deviceMemory > 2) &&
    !matchMedia("(prefers-reduced-motion: reduce), (max-height: 500px)").matches
  );
}

export function opensOnHero() {
  const hash = window.location.hash;
  return !hash || hash === "#" || sectionId(hash) === "main";
}
