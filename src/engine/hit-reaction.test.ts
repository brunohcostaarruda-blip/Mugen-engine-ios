import { describe, expect, it } from "vitest";
import { parseHitDef } from "./hitdef";
import { resolveHitReaction } from "./hit-reaction";

const hit = parseHitDef({
  damage: "12, 4", "pausetime": "8, 3",
  "ground.velocity": "2, -1", "air.velocity": "4, -6", "guard.velocity": "1, -2",
  "ground.hittime": "13", "air.hittime": "21", "guard.hittime": "7",
  fall: "1", "fall.recover": "1"
});

describe("resolveHitReaction", () => {
  it("uses air velocity and starts knockdown when a grounded hit has Fall=1", () => {
    const result = resolveHitReaction(hit, { guarded: false, airborne: false });
    expect(result).toEqual({ state: "knockdown", hitstunFrames: 13, horizontalVelocity: 4, verticalVelocity: -6, startsFall: true, canAirRecover: true });
  });
  it("uses guard timing and guard velocity without starting a fall", () => {
    const result = resolveHitReaction(hit, { guarded: true, airborne: true });
    expect(result).toEqual({ state: "hitstun", hitstunFrames: 7, horizontalVelocity: 1, verticalVelocity: -2, startsFall: false, canAirRecover: false });
  });
  it("uses air hitstun and air velocity for a non-fall aerial hit", () => {
    const aerial = { ...hit, fall: false, fallRecover: false };
    const result = resolveHitReaction(aerial, { guarded: false, airborne: true });
    expect(result).toEqual({ state: "hitstun", hitstunFrames: 21, horizontalVelocity: 4, verticalVelocity: -6, startsFall: false, canAirRecover: false });
  });
  it("uses ground velocity for a non-fall grounded hit", () => {
    const grounded = { ...hit, fall: false, fallRecover: false };
    const result = resolveHitReaction(grounded, { guarded: false, airborne: false });
    expect(result).toEqual({ state: "hitstun", hitstunFrames: 13, horizontalVelocity: 2, verticalVelocity: -1, startsFall: false, canAirRecover: false });
  });
  it("does not allow air recovery unless the hit starts a recoverable fall", () => {
    const noRecovery = { ...hit, fallRecover: false };
    expect(resolveHitReaction(noRecovery, { guarded: false, airborne: false }).canAirRecover).toBe(false);
  });
});
