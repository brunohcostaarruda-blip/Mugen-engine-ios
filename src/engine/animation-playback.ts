export interface AnimationPlaybackState {
  frameIndex: number;
  frameTicks: number;
  finished: boolean;
}
export interface AnimationPlaybackStep {
  frameIndex: number;
  frameTicks: number;
  finished: boolean;
}

/** Advance one AIR frame, respecting LoopStart and holding the last frame when no loop exists. */
export function advanceAnimationFrame(
  durations: readonly number[],
  loopStart: number,
  state: AnimationPlaybackState
): AnimationPlaybackStep {
  if (!durations.length) return { frameIndex: 0, frameTicks: 0, finished: true };
  const lastIndex = durations.length - 1;
  const requestedIndex = Number.isFinite(state.frameIndex) ? Math.floor(state.frameIndex) : 0;
  const frameIndex = Math.max(0, Math.min(lastIndex, requestedIndex));
  if (state.finished) return { frameIndex, frameTicks: 0, finished: true };
  const rawDuration = durations[frameIndex];
  const duration = Number.isFinite(rawDuration) ? rawDuration : 1;
  if (duration < 0) return { frameIndex, frameTicks: 0, finished: false };
  const previousTicks = Number.isFinite(state.frameTicks) ? Math.max(0, state.frameTicks) : 0;
  const frameTicks = previousTicks + 1;
  if (frameTicks < Math.max(1, duration)) return { frameIndex, frameTicks, finished: false };
  if (frameIndex < lastIndex) return { frameIndex: frameIndex + 1, frameTicks: 0, finished: false };
  if (Number.isInteger(loopStart) && loopStart >= 0 && loopStart < durations.length) {
    return { frameIndex: loopStart, frameTicks: 0, finished: false };
  }
  return { frameIndex: lastIndex, frameTicks: 0, finished: true };
}


export interface AnimationTimelineSource {
  frames: readonly { duration: number }[];
  loopStart: number;
}

export interface AnimationTimeline {
  elementStarts: number[];
  totalDuration: number;
  hasLoop: boolean;
}

export interface AnimationClock {
  element: number;
  time: number;
  remaining: number;
}

const timelineCache = new WeakMap<object, AnimationTimeline>();

/** Build an AIR action's cumulative frame timeline once and reuse it while the parsed action is unchanged. */
export function getAnimationTimeline(animation: AnimationTimelineSource): AnimationTimeline {
  const cached = timelineCache.get(animation as object);
  if (cached) return cached;
  const elementStarts: number[] = [];
  let totalDuration = 0;
  let hasIndefiniteFrame = false;
  for (const frame of animation.frames) {
    elementStarts.push(totalDuration);
    if (frame.duration < 0) {
      hasIndefiniteFrame = true;
    } else {
      // Match advanceAnimationFrame: malformed, zero and fractional durations
      // still consume whole simulation ticks.
      const duration = Number.isFinite(frame.duration) ? frame.duration : 1;
      totalDuration += Math.max(1, Math.ceil(duration));
    }
  }
  const timeline = {
    elementStarts,
    totalDuration,
    hasLoop: (Number.isInteger(animation.loopStart) && animation.loopStart >= 0 &&
      animation.loopStart < animation.frames.length) || hasIndefiniteFrame
  };
  timelineCache.set(animation as object, timeline);
  return timeline;
}

/** Return the current AIR element and its elapsed/remaining action time in simulation ticks. */
export function getAnimationClock(
  animation: AnimationTimelineSource,
  frameIndex: number,
  frameTicks: number
): AnimationClock {
  const timeline = getAnimationTimeline(animation);
  const safeIndex = animation.frames.length
    ? Math.max(0, Math.min(animation.frames.length - 1, Math.floor(Number.isFinite(frameIndex) ? frameIndex : 0)))
    : 0;
  const elapsed = timeline.elementStarts[safeIndex] ?? 0;
  const time = elapsed + Math.max(0, Number.isFinite(frameTicks) ? frameTicks : 0);
  return {
    element: safeIndex + 1,
    time,
    remaining: timeline.hasLoop ? -1 : Math.max(0, timeline.totalDuration - time)
  };
}
