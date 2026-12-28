import { describe, expect, it } from "vitest";
import { selectCombatAnimationAction } from "./combat-animation";

describe("selectCombatAnimationAction", () => {
  it("uses the conventional MUGEN reaction when present", () => {
    expect(selectCombatAnimationAction("hitstun", [0, 5000, 5050], 0)).toBe(5000);
    expect(selectCombatAnimationAction("knockdown", [0, 5050], 0)).toBe(5050);
    expect(selectCombatAnimationAction("recovery", [0, 5060], 0)).toBe(5060);
  });
  it("falls back to the character idle action when the reaction is absent", () => {
    expect(selectCombatAnimationAction("hitstun", [0, 200, 210], 0)).toBe(0);
    expect(selectCombatAnimationAction("knockdown", [4, 200], 4)).toBe(4);
  });
  it("uses the first available action if the configured idle action is absent", () => {
    expect(selectCombatAnimationAction("recovery", [12, 20, 30], 0)).toBe(12);
  });
  it("returns the idle fallback when no animation exists", () => {
    expect(selectCombatAnimationAction("hitstun", [], 0)).toBe(0);
  });
  it("does not mistake another reaction for the requested one", () => {
    expect(selectCombatAnimationAction("hitstun", [0, 5050, 5060], 0)).toBe(0);
  });
});
