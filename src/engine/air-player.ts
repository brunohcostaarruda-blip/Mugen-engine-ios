import type { AirAnimation, AirFrame } from "./air";

export type AirPlayback = {
  animation: AirAnimation;
  frameIndex: number;
  ticksOnFrame: number;
  finished: boolean;
};

export function startAirAnimation(animation: AirAnimation): AirPlayback {
  return { animation, frameIndex: 0, ticksOnFrame: 0, finished: false };
}

export function currentAirFrame(playback: AirPlayback): AirFrame | undefined {
  return playback.animation.frames[playback.frameIndex];
}

/** Advance one deterministic 60 Hz game tick. Negative frame duration holds forever. */
export function advanceAirAnimation(playback: AirPlayback): AirPlayback {
  const frames = playback.animation.frames;
  if (playback.finished || frames.length === 0) return playback;
  const frame = frames[playback.frameIndex];
  if (frame.duration < 0) return playback;
  const ticksOnFrame = playback.ticksOnFrame + 1;
  if (ticksOnFrame < Math.max(1, frame.duration)) return { ...playback, ticksOnFrame };
  const next = playback.frameIndex + 1;
  if (next < frames.length) return { ...playback, frameIndex: next, ticksOnFrame: 0 };
  if (playback.animation.loopStart >= 0 && playback.animation.loopStart < frames.length) {
    return { ...playback, frameIndex: playback.animation.loopStart, ticksOnFrame: 0 };
  }
  return { ...playback, ticksOnFrame: 0, finished: true };
}
