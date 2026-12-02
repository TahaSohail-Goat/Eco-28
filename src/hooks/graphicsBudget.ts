/** Extra photo WebGL is optional. Unknown and integrated GPUs use the same
 * animated CSS composition, so CPU count alone never opts a weak laptop in. */
function hasGraphicsHeadroom() {
  if (typeof window === "undefined") return false;
  const device = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  if (matchMedia("(pointer: coarse)").matches || (device.hardwareConcurrency ?? 4) <= 8 ||
      (device.deviceMemory !== undefined && device.deviceMemory <= 4) || device.connection?.saveData) return false;
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl");
  if (!gl) return false;
  try {
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const renderer = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
    // Entry-level dedicated adapters (MX, GTX and xx50 laptop chips) also use
    // CSS. Reserve extra contexts for known graphics headroom, not any GPU name.
    return /geforce rtx (30[6-9]|40[6-9]|50[6-9])|radeon rx (6[7-9]|7[7-9]|9[7-9])/i.test(renderer) &&
      !/swiftshader|llvmpipe|software/i.test(renderer);
  } finally { gl.getExtension("WEBGL_lose_context")?.loseContext(); }
}

export const graphicsHeadroom = hasGraphicsHeadroom();
export const lightweightMotion = !graphicsHeadroom;
if (typeof document !== "undefined") document.documentElement.dataset.motionBudget = lightweightMotion ? "light" : "full";
