import { describe, expect, it } from "vitest";
import { parseStageDef } from "./stage-def";

describe("stage DEF parser", () => {
  it("reads stage metadata, camera and background layers", () => {
    const parsed = parseStageDef([
      "[Info]", "name = Training Hall", "author = Example",
      "[Camera]", "boundleft = -240", "boundright = 240", "verticalfollow = 0.2",
      "[BGdef]", "spr = stages/hall.sff",
      "[BG 0]", "type = normal", "spriteno = 0, 0", "start = 0, 0", "delta = 0.5, 1", "tile = 1, 0",
      "[BG 1]", "type = anim", "action = 10", "start = 20, 30", "trans = add"
    ].join("\n"));
    expect(parsed.name).toBe("Training Hall");
    expect(parsed.spriteFile).toBe("stages/hall.sff");
    expect(parsed.camera.boundleft).toBe("-240");
    expect(parsed.backgrounds).toHaveLength(2);
    expect(parsed.backgrounds[0]).toMatchObject({ sprite: [0, 0], start: [0, 0], delta: [0.5, 1], tile: [1, 0] });
    expect(parsed.backgrounds[1]).toMatchObject({ type: "anim", action: 10, trans: "add" });
  });
});
