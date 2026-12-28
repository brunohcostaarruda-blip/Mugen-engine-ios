import { describe, expect, it } from "vitest";
import { decideFighterAI } from "./fighter-ai";

describe("fighter AI", () => {
  const base = {
    distance: 70,
    selfHealth: 100,
    opponentHealth: 100,
    opponentAttacking: false,
    selfBusy: false
  };

  it("approaches when fighters are far apart", () => {
    expect(decideFighterAI({ ...base, distance: 240, frame: 1 }).move).toBe(1);
  });

  it("guards against a nearby active attack", () => {
    expect(decideFighterAI({ ...base, distance: 80, opponentAttacking: true, frame: 11 }).guard).toBe(true);
  });

  it("eventually releases guard at critical health instead of turtling forever", () => {
    const decision = decideFighterAI({ ...base, selfHealth: 10, distance: 80, opponentAttacking: true, frame: 8, difficulty: 5 });
    expect(decision.guard).toBe(false);
  });

  it("keeps defensive reactions shorter at higher difficulty", () => {
    const easy = decideFighterAI({ ...base, distance: 80, opponentAttacking: true, frame: 1, difficulty: 1 });
    const hard = decideFighterAI({ ...base, distance: 80, opponentAttacking: true, frame: 1, difficulty: 8 });
    expect(easy.guard).toBe(true);
    expect(hard.guard).toBe(true);
    expect(decideFighterAI({ ...base, distance: 80, opponentAttacking: true, frame: 4, difficulty: 8 }).guard).toBe(false);
  });

  it("does not issue a second action while busy", () => {
    expect(decideFighterAI({ ...base, distance: 60, selfBusy: true, frame: 31 })).toEqual({ move: 0, jump: false, guard: false });
  });

  it("chooses a normal attack in range on its decision frame", () => {
    const decision = decideFighterAI({ ...base, frame: 31 });
    expect(decision.attack).toBe("y");
  });

  it("uses stronger attacks more often against a nearly defeated opponent", () => {
    const decision = decideFighterAI({ ...base, opponentHealth: 10, frame: 19, difficulty: 8 });
    expect(["a", "b"]).toContain(decision.attack);
  });

  it("higher difficulty attacks more frequently", () => {
    expect(decideFighterAI({ ...base, frame: 20, difficulty: 8 }).attack).toBeDefined();
    expect(decideFighterAI({ ...base, frame: 20, difficulty: 1 }).attack).toBeUndefined();
  });

  it("jumps to challenge an airborne opponent at close range", () => {
    const decision = decideFighterAI({ ...base, distance: 120, verticalDistance: 95, opponentAirborne: true, frame: 88, difficulty: 8 });
    expect(decision.jump).toBe(true);
  });

  it("does not waste grounded attacks when the opponent is at a different height", () => {
    const decision = decideFighterAI({ ...base, distance: 70, verticalDistance: 110, opponentAirborne: true, frame: 66 });
    expect(decision.attack).toBeUndefined();
  });

  it("punishes a recovering opponent in range", () => {
    const decision = decideFighterAI({ ...base, distance: 90, opponentRecovering: true, frame: 3 });
    expect(["a", "b"]).toContain(decision.attack);
  });

  it("uses deterministic decisions for identical states", () => {
    const state = { ...base, distance: 90, selfHealth: 40, opponentHealth: 70, frame: 62 };
    expect(decideFighterAI(state)).toEqual(decideFighterAI(state));
  });

  it("keeps its inputs within safe bounds", () => {
    const decision = decideFighterAI({ ...base, distance: -10, selfHealth: 150, opponentHealth: -20, frame: -4, difficulty: 99 });
    expect(decision.move).toBe(-1);
    expect(decision.guard).toBe(false);
  });
});
