import { describe, expect, it } from "vitest";
import { parseSff } from "./sff";
function fixture(version: 1 | 2): ArrayBuffer {
  const size = version === 1 ? 580 : 580;
  const buffer = new ArrayBuffer(size);
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  bytes.set(new TextEncoder().encode("ElecbyteSpr\0"), 0);
  if (version === 1) {
    bytes[13] = 1; bytes[15] = 1;
    view.setUint32(20, 1, true); view.setUint32(24, 512, true); view.setUint32(28, 32, true);
    view.setUint32(512, 0, true); view.setUint32(516, 4, true);
    view.setInt16(520, -3, true); view.setInt16(522, 7, true);
    view.setUint16(524, 1, true); view.setUint16(526, 2, true);
    bytes.set([1,2,3,4], 544);
  } else {
    bytes[15] = 2;
    view.setUint32(36, 512, true); view.setUint32(40, 1, true);
    view.setUint32(44, 540, true); view.setUint32(48, 1, true);
    view.setUint16(540, 1, true); view.setUint16(542, 0, true);
    view.setUint16(544, 5, true); view.setUint16(546, 0, true);
    view.setUint32(548, 0, true); view.setUint32(552, 20, true);
    view.setUint32(52, 560, true); view.setUint32(56, 20, true);
    view.setUint16(512, 3, true); view.setUint16(514, 4, true);
    view.setUint16(516, 32, true); view.setUint16(518, 48, true);
    view.setInt16(520, -8, true); view.setInt16(522, 12, true);
    bytes[526] = 2; bytes[527] = 8;
    view.setUint32(528, 0, true); view.setUint32(532, 20, true);
    view.setUint16(536, 0, true); view.setUint16(538, 0, true);
  }
  return buffer;
}
describe("SFF index parser", () => {
  it("reads SFF v1 linked-list sprite headers", () => {
    const parsed = parseSff(fixture(1));
    expect(parsed.version).toBe("1.x");
    expect(parsed.sprites[0]).toMatchObject({ group: 1, image: 2, axisX: -3, axisY: 7, dataLength: 4 });
  });
  it("reads SFF v2 sprite directory metadata", () => {
    const parsed = parseSff(fixture(2));
    expect(parsed.version).toBe("2.x");
    expect(parsed.sprites[0]).toMatchObject({ group: 3, image: 4, width: 32, height: 48, format: 2, colorDepth: 8, dataBlock: "LData" });
    expect(parsed.palettes[0]).toMatchObject({ group: 1, number: 0, colorCount: 5, dataLength: 20 });
  });
  it("reports v2 sprite data that points outside its data block", () => {
    const buffer = fixture(2);
    const view = new DataView(buffer);
    view.setUint32(528, 10, true); view.setUint32(532, 500, true);
    const parsed = parseSff(buffer);
    expect(parsed.diagnostics[0]).toMatch(/fora do bloco/);
  });
  it("rejects invalid signatures and truncated headers", () => {
    expect(() => parseSff(new ArrayBuffer(12))).toThrow();
    const bad = new ArrayBuffer(512);
    expect(() => parseSff(bad)).toThrow(/assinatura/);
  });
});
