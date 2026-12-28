import { describe, expect, it } from "vitest";
import { shouldApplyCnsAnimation } from "./combat-animation";

describe("shouldApplyCnsAnimation", () => {
  it("allows CNS animations during normal combat", () => {
    expect(shouldApplyCnsAnimation("idle")).toBe(true);
  });
  it("preserves engine hit reactions while hitstun is active", () => {
    expect(shouldApplyCnsAnimation("hitstun")).toBe(false);
  });
  it("preserves engine knockdown and recovery animations", () => {
    expect(shouldApplyCnsAnimation("knockdown")).toBe(false);
    expect(shouldApplyCnsAnimation("recovery")).toBe(false);
  });
});
