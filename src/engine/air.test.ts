import { describe, expect, it } from "vitest";
import { parseAir } from "./air";
import { parseCharacterDef } from "./def";

describe("AIR parser", () => {
  it("reads actions, frames, loop markers and collision boxes", () => {
    const result = parseAir("[Begin Action 0]\nClsn2: 1\nClsn2[0] = -10,-20,10,0\n0,0,0,0,4\nLoopStart\n0,1,0,0,5,H");
    expect(result.animations).toHaveLength(1);
    expect(result.animations[0].frames[0].clsn2[0].x1).toBe(-10);
    expect(result.animations[0].loopStart).toBe(1);
    expect(result.animations[0].frames[1].flipH).toBe(true);
  });
  it("carries default collision boxes into later AIR frames", () => {
    const result = parseAir("[Begin Action 0]\nClsn1Default: 1\nClsn1[0] = 2,-20,30,-5\n0,0,0,0,3\n0,1,0,0,3");
    expect(result.animations[0].frames[0].clsn1[0]).toMatchObject({ x1: 2, y1: -20, x2: 30, y2: -5 });
    expect(result.animations[0].frames[1].clsn1[0]).toMatchObject({ x1: 2, y1: -20, x2: 30, y2: -5 });
  });
  it("preserves horizontal, vertical and combined frame flips", () => {
    const result = parseAir("[Begin Action 0]\n0,0,0,0,2,H\n0,1,0,0,2,V\n0,2,0,0,2,HV");
    expect(result.animations[0].frames.map(frame => [frame.flipH, frame.flipV])).toEqual([
      [true, false], [false, true], [true, true]
    ]);
  });
});

describe("character DEF parser", () => {
  it("reads Info and Files sections", () => {
    const result = parseCharacterDef("[Info]\nname = Test Fighter\nauthor = Creator\n[Files]\nsprite = chars/test.sff\nanim = test.air\ncmd = test.cmd");
    expect(result.name).toBe("Test Fighter");
    expect(result.author).toBe("Creator");
    expect(result.spriteFile).toBe("chars/test.sff");
    expect(result.animationFile).toBe("test.air");
  });
});


describe("AIR parser diagnostics", () => {
  it("reports duplicate action identifiers without discarding parsed actions", () => {
    const result = parseAir("[Begin Action 0]\n0,0,0,0,2\n[Begin Action 0]\n0,1,0,0,2");
    expect(result.animations).toHaveLength(2);
    expect(result.diagnostics).toContain("Line 3: duplicate action 0");
  });

  it("reports repeated LoopStart markers and preserves the first marker", () => {
    const result = parseAir("[Begin Action 4]\n0,0,0,0,2\nLoopStart\n0,1,0,0,2\nLoopStart");
    expect(result.animations[0].loopStart).toBe(1);
    expect(result.diagnostics).toContain("Line 5: duplicate LoopStart in action 4");
  });

  it("reports invalid flip flags and negative sprite indexes", () => {
    const result = parseAir("[Begin Action 2]\n-1,0,0,0,2,X\n0,-2,0,0,2");
    expect(result.diagnostics).toContain("Line 2: negative sprite group/image index");
    expect(result.diagnostics).toContain("Line 2: invalid AIR frame flip flags");
    expect(result.diagnostics).toContain("Line 3: negative sprite group/image index");
  });

  it("reports fractional AIR frame durations", () => {
    const result = parseAir("[Begin Action 3]\n0,0,0,0,1.5");
    expect(result.diagnostics).toContain("Line 2: non-integer AIR frame duration");
  });

  it("reports missing and malformed AIR collision box coordinates", () => {
    const result = parseAir([
      "[Begin Action 8]",
      "Clsn1: 2",
      "Clsn1[0] = 1,2,3",
      "0,0,0,0,2"
    ].join("\n"));
    expect(result.animations[0].frames[0].clsn1).toEqual([]);
    expect(result.diagnostics).toContain("Line 4: invalid coordinates for Clsn1[0]");
    expect(result.diagnostics).toContain("Line 4: missing Clsn1[1] definition");
  });

  it("rejects unreasonable AIR collision box counts safely", () => {
    const result = parseAir("[Begin Action 9]\nClsn2Default: 999999\n0,0,0,0,2");
    expect(result.animations[0].frames[0].clsn2).toEqual([]);
    expect(result.diagnostics).toContain("Line 3: invalid Clsn2 box count");
  });

  it("reports duplicate and inverted AIR collision boxes", () => {
    const result = parseAir([
      "[Begin Action 10]",
      "Clsn1Default: 1",
      "Clsn1[0] = 10,5,0,-5",
      "Clsn1[0] = 1,1,2,2",
      "0,0,0,0,2"
    ].join("\n"));
    expect(result.animations[0].frames[0].clsn1).toHaveLength(1);
    expect(result.diagnostics).toContain("Line 5: duplicate Clsn1[0] definition");
    expect(result.diagnostics).toContain("Line 5: inverted coordinates for Clsn1[0]");
  });

  it("reports non-numeric and negative AIR collision box counts", () => {
    const malformed = parseAir("[Begin Action 11]\nClsn1: many\n0,0,0,0,2");
    const negative = parseAir("[Begin Action 12]\nClsn2: -1\n0,0,0,0,2");
    expect(malformed.diagnostics).toContain("Line 3: invalid Clsn1 box count");
    expect(negative.diagnostics).toContain("Line 3: invalid Clsn2 box count");
  });
});
