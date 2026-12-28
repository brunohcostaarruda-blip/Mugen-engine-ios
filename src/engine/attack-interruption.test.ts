import { describe, expect, it } from "vitest";
import { interruptAttackOnStateChange } from "./attack-interruption";

describe("interruptAttackOnStateChange", () => {
  it("clears the previous attack timer and active HitDef", () => {
    expect(interruptAttackOnStateChange()).toEqual({
      attackFramesRemaining: 0,
      hitDefActive: false,
      hitApplied: false
    });
  });
  it("allows the new CNS state to create a fresh attack window", () => {
    const interrupted = interruptAttackOnStateChange();
    const nextStateAttack = { ...interrupted, attackFramesRemaining: 8, hitDefActive: true };
    expect(nextStateAttack).toEqual({
      attackFramesRemaining: 8,
      hitDefActive: true,
      hitApplied: false
    });
  });
});