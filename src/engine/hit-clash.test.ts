import { describe, expect, it } from "vitest";
import { parseHitDef } from "./hitdef";
import { resolveHitClash } from "./hit-clash";
describe("HitDef clash arbitration", () => {
  it("selects the higher priority attack", () => {
    expect(resolveHitClash(parseHitDef({ priority: "6, hit" }), parseHitDef({ priority: "4, hit" }))).toBe("p1");
    expect(resolveHitClash(parseHitDef({ priority: "2, hit" }), parseHitDef({ priority: "5, hit" }))).toBe("p2");
  });
  it("uses hit and miss type to break equal-priority ties", () => {
    expect(resolveHitClash(parseHitDef({ priority: "4, hit" }), parseHitDef({ priority: "4, miss" }))).toBe("p1");
    expect(resolveHitClash(parseHitDef({ priority: "4, miss" }), parseHitDef({ priority: "4, hit" }))).toBe("p2");
  });
  it("allows equal priority hit attacks to trade", () => {
    expect(resolveHitClash(parseHitDef({ priority: "4, hit" }), parseHitDef({ priority: "4, hit" }))).toBe("trade");
  });
});
