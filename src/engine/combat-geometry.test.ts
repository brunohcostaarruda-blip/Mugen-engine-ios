import { describe, expect, it } from "vitest";
import { airAttackConnects, airBoxBounds, boundsOverlap } from "./combat-geometry";

describe("AIR collision geometry", () => {
  const pose = { x: 100, y: 200, facing: 1 as const };
  it("transforms horizontal flips around the fighter origin", () => {
    expect(airBoxBounds(pose, { flipH: true, flipV: false }, { x1: 10, y1: -20, x2: 30, y2: -5 }))
      .toEqual({ left: 70, right: 90, top: 180, bottom: 195 });
  });
  it("transforms vertical flips around the fighter origin", () => {
    expect(airBoxBounds(pose, { flipH: false, flipV: true }, { x1: 10, y1: -20, x2: 30, y2: -5 }))
      .toEqual({ left: 110, right: 130, top: 205, bottom: 220 });
  });
  it("detects overlapping and separated boxes", () => {
    expect(boundsOverlap({ left: 0, right: 10, top: 0, bottom: 10 }, { left: 10, right: 20, top: 5, bottom: 15 })).toBe(true);
    expect(boundsOverlap({ left: 0, right: 9, top: 0, bottom: 10 }, { left: 10, right: 20, top: 5, bottom: 15 })).toBe(false);
  });
  it("uses the defender AIR Clsn2 boxes when available", () => {
    const attackFrame = { flipH: false, flipV: false, clsn1: [{ x1: 10, y1: -20, x2: 30, y2: -5 }], clsn2: [] };
    const defenseFrame = { flipH: false, flipV: false, clsn1: [], clsn2: [{ x1: -8, y1: -50, x2: 8, y2: 0 }] };
    expect(airAttackConnects(pose, attackFrame, { x: 125, y: 200, facing: -1 }, defenseFrame)).toBe(true);
    expect(airAttackConnects(pose, attackFrame, { x: 160, y: 200, facing: -1 }, defenseFrame)).toBe(false);
  });
  it("mirrors collision boxes when the attacker faces left", () => {
    const attackFrame = { flipH: false, flipV: false, clsn1: [{ x1: 10, y1: -20, x2: 30, y2: -5 }], clsn2: [] };
    expect(airAttackConnects({ x: 100, y: 200, facing: -1 }, attackFrame, { x: 75, y: 200, facing: 1 })).toBe(true);
    expect(airAttackConnects({ x: 100, y: 200, facing: -1 }, attackFrame, { x: 130, y: 200, facing: 1 })).toBe(false);
  });
  it("combines horizontal and vertical AIR frame flips", () => {
    expect(airBoxBounds(pose, { flipH: true, flipV: true }, { x1: 10, y1: -20, x2: 30, y2: -5 }))
      .toEqual({ left: 70, right: 90, top: 205, bottom: 220 });
  });
  it("falls back to a simple body box when no Clsn2 is defined", () => {
    const attackFrame = { flipH: false, flipV: false, clsn1: [{ x1: 10, y1: -80, x2: 30, y2: -10 }], clsn2: [] };
    expect(airAttackConnects(pose, attackFrame, { x: 125, y: 200, facing: -1 })).toBe(true);
  });
});
