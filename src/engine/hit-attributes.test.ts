import { describe, expect, it } from "vitest";
import { isHitAllowed } from "./hit-attributes";
describe("CNS hit attribute filters", () => {
  it("blocks matching attributes with NotHitBy", () => {
    expect(isHitAllowed("S, NA", undefined, { value: "S, NA", expiresAt: 20 }, 10)).toBe(false);
  });
  it("allows attributes outside NotHitBy", () => {
    expect(isHitAllowed("A, HP", undefined, { value: "S, NA", expiresAt: 20 }, 10)).toBe(true);
  });
  it("allows only matching attributes with HitBy", () => {
    const filter = { value: "A, HP", expiresAt: 20 };
    expect(isHitAllowed("A, HP", filter, undefined, 10)).toBe(true);
    expect(isHitAllowed("S, NA", filter, undefined, 10)).toBe(false);
  });
  it("expires filters after their duration", () => {
    expect(isHitAllowed("S, NA", undefined, { value: "S, NA", expiresAt: 5 }, 6)).toBe(true);
  });
  it("leaves hits alone when the attack has no parsed attribute", () => {
    expect(isHitAllowed(undefined, { value: "A, HP", expiresAt: 20 })).toBe(true);
  });
  it("matches compatible MUGEN attack classes", async () => {
    const { hitAttributeMatches } = await import("./hit-attributes");
    expect(hitAttributeMatches("S, NA", "S, NA")).toBe(true);
    expect(hitAttributeMatches("S, NA", "A, HP")).toBe(false);
    expect(hitAttributeMatches("SA, NP", "A, NP")).toBe(true);
  });
  it("matches any listed attack class in a MUGEN attribute", async () => {
    const { hitAttributeMatches } = await import("./hit-attributes");
    expect(hitAttributeMatches("S, NA, SA, HA", "S, SA")).toBe(true);
    expect(hitAttributeMatches("S, NA, SA, HA", "S, HA")).toBe(true);
    expect(hitAttributeMatches("S, NA, SA", "S, HA")).toBe(false);
    expect(hitAttributeMatches("SC, NA, ST", "C, ST")).toBe(true);
    expect(hitAttributeMatches("S, NP, HP", "S, HP")).toBe(true);
    expect(hitAttributeMatches("S, NA", "S, NT")).toBe(false);
  });

  it("rejects malformed hit attributes instead of partially matching them", async () => {
    const { hitAttributeMatches } = await import("./hit-attributes");
    expect(hitAttributeMatches("SX, NA", "S, NA")).toBe(false);
    expect(hitAttributeMatches("S, NAX", "S, NA")).toBe(false);
    expect(hitAttributeMatches("S, NX", "S, NA")).toBe(false);
    expect(hitAttributeMatches("S, NA", "S, NP")).toBe(false);
    expect(hitAttributeMatches("S,,NA", "S, NA")).toBe(false);
    expect(hitAttributeMatches("S, NA,", "S, NA")).toBe(false);
    expect(hitAttributeMatches("S, , NA", "S, NA")).toBe(false);
  });

});