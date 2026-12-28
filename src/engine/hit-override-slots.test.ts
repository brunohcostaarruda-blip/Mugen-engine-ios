import { describe, expect, it } from "vitest";
import { HitOverrideSlots } from "./hit-override-slots";

describe("HitOverrideSlots", () => {
  it("keeps four slots independent and replaces only the selected slot", () => {
    const slots = new HitOverrideSlots();
    expect(slots.register({ slot: 0, attr: "S, NA", stateNo: 700, expiresAt: 30 })).toBe(true);
    expect(slots.register({ slot: 1, attr: "A, HP", stateNo: 701, expiresAt: 30 })).toBe(true);
    expect(slots.register({ slot: 0, attr: "C, SA", stateNo: 702, expiresAt: 40 })).toBe(true);
    expect(slots.snapshot(10)).toEqual([
      { slot: 0, attr: "C, SA", stateNo: 702, expiresAt: 40 },
      { slot: 1, attr: "A, HP", stateNo: 701, expiresAt: 30 }
    ]);
  });

  it("matches incoming attributes by slot order", () => {
    const slots = new HitOverrideSlots();
    slots.register({ slot: 2, attr: "S, NA", stateNo: 702, expiresAt: 20 });
    slots.register({ slot: 0, attr: "S, NA", stateNo: 700, expiresAt: 20 });
    expect(slots.find("S, NA", 5)?.stateNo).toBe(700);
  });

  it("does not match expired slots and removes them during lookup", () => {
    const slots = new HitOverrideSlots();
    slots.register({ slot: 0, attr: "S, NA", stateNo: 700, expiresAt: 5 });
    expect(slots.find("S, NA", 6)).toBeUndefined();
    expect(slots.snapshot(6)).toEqual([]);
  });

  it("consumes one slot without clearing the others", () => {
    const slots = new HitOverrideSlots();
    slots.register({ slot: 0, attr: "S, NA", stateNo: 700, expiresAt: 20 });
    slots.register({ slot: 3, attr: "A, HP", stateNo: 703, expiresAt: 20 });
    slots.consume(0);
    expect(slots.find("S, NA", 1)).toBeUndefined();
    expect(slots.find("A, HP", 1)?.stateNo).toBe(703);
  });

  it("rejects invalid slot indices and malformed entries", () => {
    const slots = new HitOverrideSlots();
    expect(slots.register({ slot: 4, attr: "S, NA", stateNo: 700, expiresAt: 20 })).toBe(false);
    expect(slots.register({ slot: 1, attr: "", stateNo: 700, expiresAt: 20 })).toBe(false);
    expect(slots.snapshot(0)).toEqual([]);
  });

  it("rejects malformed attack attributes even when the slot is valid", () => {
    const slots = new HitOverrideSlots();
    expect(slots.register({ slot: 1, attr: "S,,NA", stateNo: 700, expiresAt: 20 })).toBe(false);
    expect(slots.register({ slot: 2, attr: "S, NAX", stateNo: 701, expiresAt: 20 })).toBe(false);
    expect(slots.snapshot(0)).toEqual([]);
  });

  it("purges expired entries when taking a snapshot", () => {
    const slots = new HitOverrideSlots();
    slots.register({ slot: 0, attr: "S, NA", stateNo: 700, expiresAt: 5 });
    slots.register({ slot: 1, attr: "A, HP", stateNo: 701, expiresAt: 10 });
    expect(slots.snapshot(6)).toEqual([
      { slot: 1, attr: "A, HP", stateNo: 701, expiresAt: 10 }
    ]);
    expect(slots.snapshot(11)).toEqual([]);
  });

  it("clears all slots between rounds", () => {
    const slots = new HitOverrideSlots();
    slots.register({ slot: 0, attr: "S, NA", stateNo: 700, expiresAt: 20 });
    slots.register({ slot: 2, attr: "A, HP", stateNo: 702, expiresAt: 20 });
    slots.clear();
    expect(slots.snapshot(0)).toEqual([]);
  });
});
