import { describe, expect, it } from "vitest";
import { chooseAttackAction } from "./attack-selection";

describe("character attack selection", () => {
  const actions = [
    { action: 0, hasHitbox: false },
    { action: 200, hasHitbox: true },
    { action: 210, hasHitbox: true },
    { action: 600, hasHitbox: true },
    { action: 610, hasHitbox: true },
    { action: 5000, hasHitbox: true }
  ];
  it("uses the preferred ground action when it has an attack box", () => {
    expect(chooseAttackAction(actions, "x", false, 0)).toBe(200);
  });
  it("selects aerial attacks instead of ground attacks while airborne", () => {
    expect(chooseAttackAction(actions, "x", true, 0)).toBe(600);
    expect(chooseAttackAction(actions, "y", true, 0)).toBe(610);
  });
  it("does not select common hit-reaction actions as attacks", () => {
    expect(chooseAttackAction([{ action: 5000, hasHitbox: true }], "x", false, 0)).toBe(-1);
  });
  it("falls back to another available attack when the preferred action is absent", () => {
    expect(chooseAttackAction([{ action: 240, hasHitbox: true }], "x", false, 0)).toBe(240);
  });
  it("returns no action when no animation has a hitbox", () => {
    expect(chooseAttackAction([{ action: 200, hasHitbox: false }], "x", false, 0)).toBe(-1);
  });
});
