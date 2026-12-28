import { describe, expect, it } from "vitest";
import { compareHitPriorities, guardFlagAllows, hitFlagAllows, parseHitDef } from "./hitdef";

describe("HitDef normalization", () => {
  it("reads damage, hit pause, velocities and hitstun", () => {
    expect(parseHitDef({
      damage: "45, 8",
      pausetime: "10, 6",
      "ground.velocity": "-4, 0",
      "air.velocity": "-2.5, -6",
      "guard.velocity": "-1, 0",
      "ground.hittime": "22",
      "guard.hittime": "11",
      "air.hittime": "27",
      fall: "1",
      "fall.recover": "1"
    })).toEqual({
      damage: 45, guardDamage: 8, pauseTime: 10, guardPauseTime: 6,
      groundVelocity: [-4, 0], airVelocity: [-2.5, -6], guardVelocity: [-1, 0],
      groundHitTime: 22, guardHitTime: 11, airHitTime: 27, fall: true, fallRecover: true,
      hitFlag: "MAF", guardFlag: "MA", priority: 4, priorityType: "hit"
    });
  });

  it("uses safe defaults for absent or malformed fields", () => {
    expect(parseHitDef({ damage: "bad", "ground.velocity": "1" })).toEqual({
      damage: 8, guardDamage: 8, pauseTime: 0, guardPauseTime: 0,
      groundVelocity: [3.2, 0], airVelocity: [1.5, -4], guardVelocity: [1.2, 0],
      groundHitTime: 14, guardHitTime: 8, airHitTime: 20, fall: false, fallRecover: false,
      hitFlag: "MAF", guardFlag: "MA", priority: 4, priorityType: "hit"
    });
  });

  it("clamps negative damage and minimum hitstun", () => {
    const parsed = parseHitDef({ damage: "-5, -2", "ground.hittime": "-10" });
    expect(parsed.damage).toBe(0);
    expect(parsed.guardDamage).toBe(0);
    expect(parsed.groundHitTime).toBe(1);
  });
  it("parses hitflag, guardflag and priority", () => {
    const parsed = parseHitDef({ hitflag: "M F", guardflag: "A", priority: "6, miss" });
    expect(parsed.hitFlag).toBe("MF");
    expect(parsed.guardFlag).toBe("A");
    expect(parsed.priority).toBe(6);
    expect(parsed.priorityType).toBe("miss");
  });

  it("checks target posture against hit and guard flags", () => {
    expect(hitFlagAllows("MA", "air")).toBe(true);
    expect(hitFlagAllows("MA", "falling")).toBe(false);
    expect(hitFlagAllows("F", "falling")).toBe(true);
    expect(guardFlagAllows("MA", "standing")).toBe(true);
    expect(guardFlagAllows("M", "air")).toBe(false);
    expect(guardFlagAllows("MA", "down")).toBe(false);
  });

  it("compares hit priorities and priority types", () => {
    const hit = parseHitDef({ priority: "5, hit" });
    const miss = parseHitDef({ priority: "5, miss" });
    expect(compareHitPriorities(hit, miss)).toBe("attacker");
    expect(compareHitPriorities(miss, hit)).toBe("defender");
    expect(compareHitPriorities(hit, hit)).toBe("trade");
    expect(compareHitPriorities(parseHitDef({ priority: "6, hit" }), hit)).toBe("attacker");
  });

  it("uses the default airborne hitstun and clamps invalid values", () => {
    expect(parseHitDef({}) .airHitTime).toBe(20);
    expect(parseHitDef({ "air.hittime": "-4" }).airHitTime).toBe(1);
    expect(parseHitDef({ "air.hittime": "31" }).airHitTime).toBe(31);
  });


  it("rejects unknown HitDef flag characters instead of partially accepting them", () => {
    const parsed = parseHitDef({ hitflag: "MAZ", guardflag: "MX" });
    expect(parsed.hitFlag).toBe("MAF");
    expect(parsed.guardFlag).toBe("MA");
  });

  it("deduplicates valid flags and accepts whitespace separators", () => {
    const parsed = parseHitDef({ hitflag: "M A M F", guardflag: "A M A" });
    expect(parsed.hitFlag).toBe("MAF");
    expect(parsed.guardFlag).toBe("AM");
  });

  it("uses defaults when a two-value HitDef field contains extra or empty values", () => {
    expect(parseHitDef({ damage: "20, 5, 1" }).damage).toBe(8);
    expect(parseHitDef({ "ground.velocity": "2,,3" }).groundVelocity).toEqual([3.2, 0]);
    expect(parseHitDef({ pausetime: "4, 2, 1" }).pauseTime).toBe(0);
  });

  it("keeps HitDef priority within integer MUGEN bounds", () => {
    expect(parseHitDef({ priority: "5.9, hit" }).priority).toBe(5);
    expect(parseHitDef({ priority: "99, hit" }).priority).toBe(7);
    expect(parseHitDef({ priority: "-2, hit" }).priority).toBe(0);
  });
});