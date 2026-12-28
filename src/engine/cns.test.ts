import { describe, expect, it } from "vitest";
import { parseCns } from "./cns";

describe("CNS parser", () => {
  it("reads statedef metadata, constants and controller triggers", () => {
    const parsed = parseCns([
      "[Data]", "life = 1000", "attack = 100",
      "[Statedef 200]", "type = S", "movetype = A", "physics = S", "anim = 200", "velset = 2.5, -3",
      "[State 200, HitDef]", "type = HitDef", "triggerall = time = 0", "trigger1 = animelem = 3", "damage = 40, 10", "attr = S, NA"
    ].join("\n"));
    expect(parsed.constants["data.life"]).toBe("1000");
    expect(parsed.states).toHaveLength(1);
    expect(parsed.states[0]).toMatchObject({ number: 200, label: "HitDef", type: "S", moveType: "A", physics: "S", animation: 200, velocity: [2.5, -3] });
    expect(parsed.states[0].controllers[0]).toMatchObject({
      type: "hitdef", triggerAll: ["time = 0"], triggerAny: ["animelem = 3"],
      fields: { damage: "40, 10", attr: "S, NA" }
    });
  });
  it("supports multiple controllers and state labels", () => {
    const parsed = parseCns([
      "[Statedef 0]", "type = S",
      "[State 0, Idle]", "type = ChangeAnim", "trigger1 = time = 0", "value = 0",
      "[State 0, Loop]", "type = VelSet", "trigger1 = 1", "x = 0"
    ].join("\n"));
    expect(parsed.states[0].controllers).toHaveLength(2);
    expect(parsed.states[0].controllers[1].type).toBe("velset");
  });
});
