import { describe, expect, it } from "vitest";
import { advanceAnimationFrame, getAnimationClock, getAnimationTimeline } from "./animation-playback";

describe("advanceAnimationFrame", () => {
  it("advances only after the AIR frame duration", () => {
    expect(advanceAnimationFrame([2, 3], -1, { frameIndex: 0, frameTicks: 0, finished: false }))
      .toEqual({ frameIndex: 0, frameTicks: 1, finished: false });
    expect(advanceAnimationFrame([2, 3], -1, { frameIndex: 0, frameTicks: 1, finished: false }))
      .toEqual({ frameIndex: 1, frameTicks: 0, finished: false });
  });
  it("loops from the declared LoopStart frame", () => {
    expect(advanceAnimationFrame([1, 1, 1], 1, { frameIndex: 2, frameTicks: 0, finished: false }))
      .toEqual({ frameIndex: 1, frameTicks: 0, finished: false });
  });
  it("finishes and holds the final frame when LoopStart is absent", () => {
    const result = advanceAnimationFrame([1, 1], -1, { frameIndex: 1, frameTicks: 0, finished: false });
    expect(result).toEqual({ frameIndex: 1, frameTicks: 0, finished: true });
    expect(advanceAnimationFrame([1, 1], -1, result)).toEqual(result);
  });
  it("keeps negative-duration frames indefinitely", () => {
    expect(advanceAnimationFrame([1, -1, 1], -1, { frameIndex: 1, frameTicks: 0, finished: false }))
      .toEqual({ frameIndex: 1, frameTicks: 0, finished: false });
  });
  it("handles empty animations safely", () => {
    expect(advanceAnimationFrame([], -1, { frameIndex: 0, frameTicks: 0, finished: false }))
      .toEqual({ frameIndex: 0, frameTicks: 0, finished: true });
  });
});


describe("AIR animation timeline", () => {
  it("precomputes cumulative element start times and total duration", () => {
    const animation = { loopStart: -1, frames: [{ duration: 3 }, { duration: 5 }, { duration: 2 }] };
    expect(getAnimationTimeline(animation)).toEqual({
      elementStarts: [0, 3, 8], totalDuration: 10, hasLoop: false
    });
  });

  it("reuses the cached timeline for an unchanged parsed action", () => {
    const animation = { loopStart: 1, frames: [{ duration: 2 }, { duration: 4 }] };
    expect(getAnimationTimeline(animation)).toBe(getAnimationTimeline(animation));
  });

  it("marks looped and indefinite actions as having no finite remaining time", () => {
    const looped = { loopStart: 0, frames: [{ duration: 3 }, { duration: 4 }] };
    const indefinite = { loopStart: -1, frames: [{ duration: 3 }, { duration: -1 }] };
    expect(getAnimationTimeline(looped).hasLoop).toBe(true);
    expect(getAnimationTimeline(indefinite).hasLoop).toBe(true);
    expect(getAnimationClock(indefinite, 1, 6).remaining).toBe(-1);
  });

  it("reports one-based AIR element, elapsed time and remaining time", () => {
    const animation = { loopStart: -1, frames: [{ duration: 4 }, { duration: 6 }] };
    expect(getAnimationClock(animation, 1, 2)).toEqual({ element: 2, time: 6, remaining: 4 });
  });

  it("clamps invalid frame positions and safely handles empty actions", () => {
    const animation = { loopStart: -1, frames: [{ duration: 5 }, { duration: 5 }] };
    expect(getAnimationClock(animation, 99, 0)).toEqual({ element: 2, time: 5, remaining: 5 });
    expect(getAnimationClock({ loopStart: -1, frames: [] }, 0, 0))
      .toEqual({ element: 1, time: 0, remaining: 0 });
  });
});


describe("AIR playback defensive bounds", () => {
  it("normalizes non-finite frame indexes and tick counters", () => {
    expect(advanceAnimationFrame([2, 2], -1, {
      frameIndex: Number.NaN, frameTicks: Number.NaN, finished: false
    })).toEqual({ frameIndex: 0, frameTicks: 1, finished: false });
    expect(advanceAnimationFrame([2, 2], -1, {
      frameIndex: Number.POSITIVE_INFINITY, frameTicks: Number.POSITIVE_INFINITY, finished: false
    })).toEqual({ frameIndex: 0, frameTicks: 1, finished: false });
  });

  it("treats malformed frame durations as a single safe tick", () => {
    expect(advanceAnimationFrame([Number.NaN, 2], -1, {
      frameIndex: 0, frameTicks: 0, finished: false
    })).toEqual({ frameIndex: 1, frameTicks: 0, finished: false });
  });

  it("clamps negative frame indexes and excessive tick counts", () => {
    expect(advanceAnimationFrame([2, 2], -1, {
      frameIndex: -20, frameTicks: 0, finished: false
    })).toEqual({ frameIndex: 0, frameTicks: 1, finished: false });
    expect(advanceAnimationFrame([2, 2], -1, {
      frameIndex: 0, frameTicks: 50, finished: false
    })).toEqual({ frameIndex: 1, frameTicks: 0, finished: false });
  });

  it("uses the same whole-tick duration rules as AIR playback", () => {
    const animation = {
      loopStart: -1,
      frames: [{ duration: 0 }, { duration: 1.5 }, { duration: Number.NaN }]
    };
    expect(getAnimationTimeline(animation)).toEqual({
      elementStarts: [0, 1, 3],
      totalDuration: 4,
      hasLoop: false
    });
    expect(getAnimationClock(animation, 2, 0).time).toBe(3);
  });

  it("does not treat an out-of-range LoopStart as a real loop", () => {
    const animation = { loopStart: 9, frames: [{ duration: 2 }, { duration: 3 }] };
    expect(getAnimationTimeline(animation).hasLoop).toBe(false);
    expect(getAnimationClock(animation, 0, 0).remaining).toBe(5);
  });

  it("recognizes only valid LoopStart indexes", () => {
    expect(getAnimationTimeline({ loopStart: 0, frames: [{ duration: 2 }] }).hasLoop).toBe(true);
    expect(getAnimationTimeline({ loopStart: 1, frames: [{ duration: 2 }] }).hasLoop).toBe(false);
    expect(getAnimationTimeline({ loopStart: 0, frames: [] }).hasLoop).toBe(false);
  });
});
