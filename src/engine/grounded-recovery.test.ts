import { describe, expect, it } from "vitest";
import { advanceGroundedRecovery } from "./grounded-recovery";

describe("advanceGroundedRecovery", () => {
  it("does not advance knockdown while airborne", () => {
    expect(advanceGroundedRecovery({
      state: "knockdown", downTimer: 12, recoveryTimer: 0, grounded: false
    })).toEqual({ state: "knockdown", downTimer: 12, recoveryTimer: 0, changed: false });
  });
  it("counts down the grounded knockdown timer", () => {
    expect(advanceGroundedRecovery({
      state: "knockdown", downTimer: 2, recoveryTimer: 0, grounded: true
    })).toEqual({ state: "knockdown", downTimer: 1, recoveryTimer: 0, changed: false });
  });
  it("enters recovery after knockdown expires", () => {
    expect(advanceGroundedRecovery({
      state: "knockdown", downTimer: 0, recoveryTimer: 0, grounded: true
    })).toEqual({ state: "recovery", downTimer: 0, recoveryTimer: 18, changed: true });
  });
  it("counts recovery down before returning to idle", () => {
    expect(advanceGroundedRecovery({
      state: "recovery", downTimer: 0, recoveryTimer: 2, grounded: true
    })).toEqual({ state: "recovery", downTimer: 0, recoveryTimer: 1, changed: false });
    expect(advanceGroundedRecovery({
      state: "recovery", downTimer: 0, recoveryTimer: 0, grounded: true
    })).toEqual({ state: "idle", downTimer: 0, recoveryTimer: 0, changed: true });
  });
  it("leaves idle and hitstun unchanged", () => {
    for (const state of ["idle", "hitstun"] as const) {
      expect(advanceGroundedRecovery({
        state, downTimer: 0, recoveryTimer: 0, grounded: true
      }).state).toBe(state);
    }
  });
  it("uses custom recovery timing and sanitizes invalid timers", () => {
    expect(advanceGroundedRecovery({
      state: "knockdown", downTimer: Number.NaN, recoveryTimer: -4, grounded: true,
      recoveryDuration: 7
    })).toEqual({ state: "recovery", downTimer: 0, recoveryTimer: 7, changed: true });
    expect(advanceGroundedRecovery({
      state: "recovery", downTimer: Infinity, recoveryTimer: Number.NaN, grounded: true
    })).toEqual({ state: "idle", downTimer: 0, recoveryTimer: 0, changed: true });
  });
});
