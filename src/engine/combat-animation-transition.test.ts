import { describe, expect, it } from "vitest";
import { resolveCombatAnimationTransition } from "./combat-animation";

describe("resolveCombatAnimationTransition", () => {
  const actions = [0, 200, 5000, 5050, 5060];
  it("starts a reaction animation when entering hitstun", () => {
    expect(resolveCombatAnimationTransition("idle", "hitstun", actions, 0))
      .toEqual({ action: 5000, restart: true });
  });
  it("restarts the same reaction when another hit lands during hitstun", () => {
    expect(resolveCombatAnimationTransition("hitstun", "hitstun", actions, 0, true))
      .toEqual({ action: 5000, restart: true });
  });
  it("does not restart an unchanged state without a new hit", () => {
    expect(resolveCombatAnimationTransition("hitstun", "hitstun", actions, 0))
      .toEqual({ action: 5000, restart: false });
  });
  it("changes to knockdown animation when the reaction state changes", () => {
    expect(resolveCombatAnimationTransition("hitstun", "knockdown", actions, 0))
      .toEqual({ action: 5050, restart: true });
  });
  it("uses the available fallback if a common reaction action is missing", () => {
    expect(resolveCombatAnimationTransition("idle", "hitstun", [0, 200], 0))
      .toEqual({ action: 0, restart: true });
  });
});