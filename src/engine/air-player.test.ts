import { describe, expect, it } from "vitest";
import { advanceAirAnimation, currentAirFrame, startAirAnimation } from "./air-player";
import type { AirAnimation } from "./air";

const sample: AirAnimation = {
  action: 0, loopStart: 1,
  frames: [
    { group: 0, image: 0, x: 0, y: 0, duration: 2, flipH: false, flipV: false, clsn1: [], clsn2: [] },
    { group: 0, image: 1, x: 0, y: 0, duration: 1, flipH: false, flipV: false, clsn1: [], clsn2: [] }
  ]
};

describe("AIR playback", () => {
  it("holds a frame for its declared game ticks", () => {
    let playback = startAirAnimation(sample);
    expect(currentAirFrame(playback)?.image).toBe(0);
    playback = advanceAirAnimation(playback);
    expect(currentAirFrame(playback)?.image).toBe(0);
    playback = advanceAirAnimation(playback);
    expect(currentAirFrame(playback)?.image).toBe(1);
  });
  it("loops from LoopStart instead of restarting the intro frames", () => {
    let playback = startAirAnimation(sample);
    for (let i = 0; i < 5; i++) playback = advanceAirAnimation(playback);
    expect(playback.frameIndex).toBe(1);
    expect(playback.finished).toBe(false);
  });
  it("keeps negative-duration frames displayed indefinitely", () => {
    const once = { ...sample, loopStart: -1, frames: [{ ...sample.frames[0], duration: -1 }] };
    let playback = startAirAnimation(once);
    for (let i = 0; i < 100; i++) playback = advanceAirAnimation(playback);
    expect(playback.frameIndex).toBe(0);
    expect(playback.finished).toBe(false);
  });
});
