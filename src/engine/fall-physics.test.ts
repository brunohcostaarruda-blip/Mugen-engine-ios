import { describe, expect, it } from "vitest";
import { advanceFallPhysics } from "./fall-physics";

describe("advanceFallPhysics", () => {
  it("moves upward or downward using the current velocity", () => {
    expect(advanceFallPhysics({ y: 100, velocityY: -4, groundY: 300 }))
      .toEqual({ y: 96, velocityY: -3.56, landed: false });
  });
  it("accelerates a falling fighter with gravity", () => {
    expect(advanceFallPhysics({ y: 200, velocityY: 3, groundY: 300 }))
      .toEqual({ y: 203, velocityY: 3.44, landed: false });
  });
  it("clamps a fighter to the floor on impact", () => {
    expect(advanceFallPhysics({ y: 298, velocityY: 5, groundY: 300 }))
      .toEqual({ y: 300, velocityY: 0, landed: true });
  });
  it("reports landing when already at or below the floor", () => {
    expect(advanceFallPhysics({ y: 305, velocityY: 8, groundY: 300 }))
      .toEqual({ y: 300, velocityY: 0, landed: true });
  });
  it("supports custom gravity and floor height", () => {
    expect(advanceFallPhysics({ y: 10, velocityY: 2, groundY: 100, gravity: 1 }))
      .toEqual({ y: 12, velocityY: 3, landed: false });
  });
  it("sanitizes invalid numeric inputs", () => {
    expect(advanceFallPhysics({ y: Number.NaN, velocityY: Infinity, groundY: Number.NaN }))
      .toEqual({ y: 300, velocityY: 0, landed: true });
  });
});
