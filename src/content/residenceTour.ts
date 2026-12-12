/** Baked from the same cameraBeats as the live residence (see capture script). */
export const residenceTour = {
  frames: 361,
  wide: { width: 960, height: 540 },
  portrait: { width: 540, height: 960 },
};
export type TourFormat = "wide" | "portrait";
export const tourFrameUrl = (format: TourFormat, index: number) =>
  `/media/residence-tour/${format}/${String(index).padStart(3, "0")}.webp`;
