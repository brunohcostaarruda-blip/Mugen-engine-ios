import { describe, expect, it } from "vitest";
import { opponentDistance } from "./opponent-distance";

describe("facing-relative opponent distance", () => {
  it("measures a target in front of a fighter facing right", () => {
    expect(opponentDistance({ x: 100, y: 200, facing: 1 }, { x: 160, y: 185 })).toEqual({ x: 60, y: -15 });
  });
  it("keeps a target in front positive when the fighter faces left", () => {
    expect(opponentDistance({ x: 160, y: 200, facing: -1 }, { x: 100, y: 190 })).toEqual({ x: 60, y: -10 });
  });
  it("returns negative horizontal distance for an opponent behind", () => {
    expect(opponentDistance({ x: 100, y: 200, facing: 1 }, { x: 70, y: 210 })).toEqual({ x: -30, y: 10 });
  });
});
