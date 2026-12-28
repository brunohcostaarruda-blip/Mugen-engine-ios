import { describe, expect, it } from "vitest";
import { resolvePlayerPush } from "./player-push";
describe("MUGEN-style player push", () => {
  it("separates overlapping grounded fighters symmetrically", () => {
    expect(resolvePlayerPush({ p1X: 100, p2X: 130, p1Y: 300, p2Y: 300 })).toMatchObject({ p1X: 89, p2X: 141, pushed: true });
  });
  it("respects either fighter disabling PlayerPush", () => {
    expect(resolvePlayerPush({ p1X: 100, p2X: 110, p1Y: 300, p2Y: 300, p1Enabled: false })).toEqual({ p1X: 100, p2X: 110, pushed: false });
  });
  it("does not push fighters at different heights", () => {
    expect(resolvePlayerPush({ p1X: 100, p2X: 110, p1Y: 300, p2Y: 250 })).toMatchObject({ pushed: false });
  });
  it("respects arena boundaries", () => {
    const result = resolvePlayerPush({ p1X: 36, p2X: 50, p1Y: 300, p2Y: 300, leftBound: 35, rightBound: 865 });
    expect(result.p1X).toBeGreaterThanOrEqual(35); expect(result.p2X).toBeLessThanOrEqual(865);
  });
  it("leaves separated fighters unchanged", () => {
    expect(resolvePlayerPush({ p1X: 100, p2X: 180, p1Y: 300, p2Y: 300 })).toEqual({ p1X: 100, p2X: 180, pushed: false });
  });
  it("preserves fighter order near the left boundary", () => {
    const result = resolvePlayerPush({ p1X: 50, p2X: 36, p1Y: 300, p2Y: 300, leftBound: 35, rightBound: 865 });
    expect(result.p1X).toBeGreaterThan(result.p2X);
    expect(result.p1X - result.p2X).toBe(52);
    expect(result.p2X).toBeGreaterThanOrEqual(35);
  });
  it("preserves fighter order near the right boundary", () => {
    const result = resolvePlayerPush({ p1X: 860, p2X: 850, p1Y: 300, p2Y: 300, leftBound: 35, rightBound: 865 });
    expect(result.p1X).toBeGreaterThan(result.p2X);
    expect(result.p1X - result.p2X).toBe(52);
    expect(result.p1X).toBeLessThanOrEqual(865);
  });

});