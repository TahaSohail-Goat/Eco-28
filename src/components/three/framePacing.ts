/** Chooses the phone render quality from measured frame intervals, aiming for 60 fps.
 *
 * Screens refresh in fixed steps, so one resolution step often shows no gain at
 * all. Every level is therefore tried before concluding that resolution is not
 * the limit (for example a browser capped at 30 fps), and only then is the
 * sharpest level restored.
 */
export type Pace = {
  level: number;
  /** Typical frame interval measured at the sharpest level. */
  top: number;
  locked: boolean;
  struggled: boolean;
};

/** Milliseconds: at or under this the device is keeping up with 60 fps. */
const SMOOTH = 20;
/** Above this, even the lowest level cannot animate acceptably. */
const TOO_SLOW = 40;

/** Returns the level to switch to, "stepped" to stop animating between views, or null. */
export function nextQuality(pace: Pace, median: number, lowest: number): number | "stepped" | null {
  if (pace.struggled || median <= SMOOTH) return null;
  if (pace.level < lowest && !pace.locked) {
    if (pace.level === 0) pace.top = median;
    pace.level += 1;
    return pace.level;
  }
  if (median > TOO_SLOW) {
    pace.struggled = true;
    return "stepped";
  }
  if (pace.locked) return null;
  pace.locked = true;
  // No better than the sharpest level: resolution isn't the limit, so keep it sharp.
  if (pace.top && median >= pace.top * 0.85 && pace.level !== 0) {
    pace.level = 0;
    return 0;
  }
  return null;
}
