import { describe, expect, it } from "vitest";
import { computeCameraPose } from "./camera";

describe("fighting camera", () => {
  it("centers between the fighters", () => {
    expect(computeCameraPose({ p1X: 200, p2X: 700, p1Y: 300, p2Y: 300, width: 900, height: 420 })).toMatchObject({ centerX: 450 });
  });
  it("zooms in when fighters are close and never zooms below one", () => {
    const close = computeCameraPose({ p1X: 400, p2X: 470, p1Y: 300, p2Y: 300, width: 900, height: 420 });
    const far = computeCameraPose({ p1X: 100, p2X: 850, p1Y: 300, p2Y: 300, width: 900, height: 420 });
    expect(close.zoom).toBeGreaterThan(far.zoom);
    expect(far.zoom).toBe(1);
  });
  it("clamps vertical framing and camera shake", () => {
    const pose = computeCameraPose({ p1X: 0, p2X: 0, p1Y: -100, p2Y: -100, width: 900, height: 420, shakeFrame: 0, shakeStrength: 99 });
    expect(pose.centerY).toBe(147);
    expect(Math.abs(pose.shakeX)).toBeLessThanOrEqual(12);
    expect(Math.abs(pose.shakeY)).toBeLessThanOrEqual(6.6);
  });
  it("decays shake to zero", () => {
    const pose = computeCameraPose({ p1X: 100, p2X: 200, p1Y: 300, p2Y: 300, width: 900, height: 420, shakeFrame: 9, shakeStrength: 8 });
    expect(pose.shakeX).toBe(0);
    expect(pose.shakeY).toBe(0);
  });
  it("keeps the camera inside stage horizontal bounds", () => {
    const left = computeCameraPose({ p1X: 20, p2X: 80, p1Y: 300, p2Y: 300, width: 900, height: 420, bounds: { left: 0, right: 1400 } });
    const right = computeCameraPose({ p1X: 1320, p2X: 1380, p1Y: 300, p2Y: 300, width: 900, height: 420, bounds: { left: 0, right: 1400 } });
    expect(left.centerX).toBeCloseTo(900 / (2 * left.zoom));
    expect(right.centerX).toBeCloseTo(1400 - 900 / (2 * right.zoom));
  });
  it("uses the stage midpoint when bounds are narrower than the viewport", () => {
    const pose = computeCameraPose({ p1X: 50, p2X: 150, p1Y: 300, p2Y: 300, width: 900, height: 420, bounds: { left: 0, right: 400 } });
    expect(pose.centerX).toBe(200);
  });
  it("respects vertical stage bounds", () => {
    const pose = computeCameraPose({ p1X: 200, p2X: 700, p1Y: -500, p2Y: -500, width: 900, height: 420, bounds: { high: -300, low: 500 } });
    expect(pose.centerY).toBeCloseTo(-300 + 420 / (2 * pose.zoom));
  });

});
