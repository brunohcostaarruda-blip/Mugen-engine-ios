import { describe, expect, it } from "vitest";
import { shouldCpuAirRecover } from "./cpu-air-recovery";

describe("CPU air recovery timing", () => {
  const eligible = { falling: true, recoverable: true, airborne: true };
  it("requires a recoverable airborne fall", () => {
    expect(shouldCpuAirRecover({ ...eligible, elapsedFrames: 30, difficulty: 8 })).toBe(true);
    expect(shouldCpuAirRecover({ ...eligible, recoverable: false, elapsedFrames: 30, difficulty: 8 })).toBe(false);
    expect(shouldCpuAirRecover({ ...eligible, airborne: false, elapsedFrames: 30, difficulty: 8 })).toBe(false);
    expect(shouldCpuAirRecover({ ...eligible, falling: false, elapsedFrames: 30, difficulty: 8 })).toBe(false);
  });
  it("waits for the reaction delay before recovering", () => {
    expect(shouldCpuAirRecover({ ...eligible, elapsedFrames: 7, difficulty: 8 })).toBe(false);
    expect(shouldCpuAirRecover({ ...eligible, elapsedFrames: 8, difficulty: 8 })).toBe(true);
  });
  it("higher difficulty reacts sooner", () => {
    expect(shouldCpuAirRecover({ ...eligible, elapsedFrames: 8, difficulty: 8 })).toBe(true);
    expect(shouldCpuAirRecover({ ...eligible, elapsedFrames: 8, difficulty: 1 })).toBe(false);
    expect(shouldCpuAirRecover({ ...eligible, elapsedFrames: 22, difficulty: 1 })).toBe(true);
  });
  it("clamps difficulty and rejects non-finite elapsed time", () => {
    expect(shouldCpuAirRecover({ ...eligible, elapsedFrames: 8, difficulty: 99 })).toBe(true);
    expect(shouldCpuAirRecover({ ...eligible, elapsedFrames: 22, difficulty: 0 })).toBe(true);
    expect(shouldCpuAirRecover({ ...eligible, elapsedFrames: Number.NaN, difficulty: 8 })).toBe(false);
  });
});
