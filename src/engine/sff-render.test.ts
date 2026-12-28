import { describe, expect, it } from "vitest";
import { decodeSffV1Sprite, decodeSffV2Sprite } from "./sff-render";

function lz5Fixture(): ArrayBuffer {
  const buffer = new ArrayBuffer(600);
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  bytes.set(new TextEncoder().encode("ElecbyteSpr\0"), 0);
  bytes[15] = 2;
  view.setUint32(36, 512, true);
  view.setUint32(40, 1, true);
  view.setUint32(44, 540, true);
  view.setUint32(48, 1, true);
  view.setUint32(52, 560, true);
  view.setUint32(56, 19, true);
  // Sprite directory entry: 2x1, LZ5, 5-bit palette indices.
  view.setUint16(512, 0, true);
  view.setUint16(514, 0, true);
  view.setUint16(516, 2, true);
  view.setUint16(518, 1, true);
  bytes[526] = 4;
  bytes[527] = 5;
  view.setUint32(528, 12, true);
  view.setUint32(532, 7, true);
  // Three RGBA palette entries.
  view.setUint16(540, 1, true);
  view.setUint16(542, 1, true);
  view.setUint16(544, 3, true);
  view.setUint32(548, 0, true);
  view.setUint32(552, 12, true);
  bytes.set([255, 0, 0, 0, 0, 255, 0, 255, 0, 0, 255, 255], 560);
  // Four-byte sprite data prefix followed by two LZ5 literal runs.
  bytes.set([0, 0, 0, 0, 0, 0x21, 0x22], 572);
  return buffer;
}


function pcxV1Fixture(): ArrayBuffer {
  const pcxLength = 128 + 2 + 769;
  const buffer = new ArrayBuffer(512 + 32 + pcxLength);
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  bytes.set(new TextEncoder().encode("ElecbyteSpr\0"), 0);
  bytes[13] = 1;
  bytes[15] = 1;
  view.setUint32(20, 1, true);
  view.setUint32(24, 512, true);
  view.setUint32(28, 32, true);
  view.setUint32(512, 0, true);
  view.setUint32(516, pcxLength, true);
  view.setInt16(520, 3, true);
  view.setInt16(522, 4, true);
  view.setUint16(524, 0, true);
  view.setUint16(526, 0, true);
  const pcx = 544;
  bytes[pcx] = 0x0a;
  bytes[pcx + 2] = 1;
  bytes[pcx + 3] = 8;
  view.setUint16(pcx + 8, 1, true);
  view.setUint16(pcx + 10, 0, true);
  bytes[pcx + 65] = 1;
  view.setUint16(pcx + 66, 2, true);
  bytes.set([1, 2], pcx + 128);
  const palette = pcx + 130;
  bytes[palette] = 0x0c;
  bytes.set([255, 0, 0], palette + 1 + 3);
  bytes.set([0, 255, 0], palette + 1 + 6);
  return buffer;
}

describe("SFF v2 sprite pixel decoder", () => {
  it("decodes LZ5 palette indices and applies the selected RGBA palette", () => {
    const sprite = decodeSffV2Sprite(lz5Fixture(), 0);
    expect(sprite).toMatchObject({ width: 2, height: 1, group: 0, image: 0 });
    expect(Array.from(sprite.pixels)).toEqual([0, 255, 0, 255, 0, 0, 255, 255]);
  });
  it("rejects sprite indices outside the directory", () => {
    expect(() => decodeSffV2Sprite(lz5Fixture(), 1)).toThrow(/fora dos limites/);
  });
});

describe("SFF v1 PCX sprite decoder", () => {
  it("decodes an indexed PCX sprite and preserves sprite axes", () => {
    const sprite = decodeSffV1Sprite(pcxV1Fixture(), 0);
    expect(sprite).toMatchObject({ width: 2, height: 1, group: 0, image: 0, axisX: 3, axisY: 4 });
    expect(Array.from(sprite.pixels)).toEqual([255, 0, 0, 255, 0, 255, 0, 255]);
  });
  it("rejects a v2 archive in the PCX decoder", () => {
    expect(() => decodeSffV1Sprite(lz5Fixture(), 0)).toThrow(/SFF v1/);
  });
});
