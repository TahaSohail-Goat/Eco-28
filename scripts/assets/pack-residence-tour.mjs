import { readFile, writeFile } from "node:fs/promises";

// Pack the even-numbered source frames used by touch playback into small batches.
for (const format of ["portrait", "wide"]) {
  const directory = new URL(`../../public/media/residence-tour/${format}/`, import.meta.url);
  for (let first = 0; first <= 180; first += 12) {
    const frames = [];
    for (let index = first; index < first + 12 && index <= 180; index++) {
      const frame = String(index * 2).padStart(3, "0");
      frames.push(await readFile(new URL(`${frame}.webp`, directory)));
    }
    const lengths = Buffer.alloc(frames.length * 4);
    frames.forEach((frame, index) => lengths.writeUInt32LE(frame.length, index * 4));
    await writeFile(new URL(`frames-v1-${first / 12}.bin`, directory), Buffer.concat([lengths, ...frames]));
  }
}
