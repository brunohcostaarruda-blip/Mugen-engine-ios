import { describe, expect, it } from "vitest";
import { shouldAirRecover } from "./air-recovery";
describe("air recovery eligibility", () => {
  it("requires a recoverable airborne fall and an input", () => {
    expect(shouldAirRecover({falling:true,recoverable:true,airborne:true,inputPressed:true})).toBe(true);
    expect(shouldAirRecover({falling:true,recoverable:false,airborne:true,inputPressed:true})).toBe(false);
    expect(shouldAirRecover({falling:true,recoverable:true,airborne:false,inputPressed:true})).toBe(false);
    expect(shouldAirRecover({falling:true,recoverable:true,airborne:true,inputPressed:false})).toBe(false);
    expect(shouldAirRecover({falling:false,recoverable:true,airborne:true,inputPressed:true})).toBe(false);
  });
});
