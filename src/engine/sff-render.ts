import { parseSff, type SffDocument } from "./sff";
export type DecodedSffSprite = {
  width: number;
  height: number;
  pixels: Uint8ClampedArray;
  group: number;
  image: number;
  axisX: number;
  axisY: number;
};

function readU32(view: DataView, offset: number): number {
  return view.getUint32(offset, true);
}

function decodeLz5(data: Uint8Array, outputLength: number): Uint8Array {
  if (data.length === 0) throw new Error("SFF LZ5: dados comprimidos vazios.");
  const out = new Uint8Array(outputLength);
  let input = 0, written = 0, bit = 0, control = data[0], packedDistance = 0, packedBits = 0;
  const read = (): number => {
    const value = data[input];
    if (input < data.length - 1) input++;
    return value;
  };
  if (input < data.length - 1) input++;
  while (written < outputLength) {
    let distance: number;
    let length: number;
    const value = read();
    if ((control & (1 << bit)) !== 0) {
      if ((value & 0x3f) === 0) {
        distance = ((value << 2) | read()) + 1;
        length = read() + 2;
      } else {
        packedDistance |= ((value & 0xc0) >> packedBits);
        packedBits += 2;
        length = value & 0x3f;
        if (packedBits < 8) distance = read() + 1;
        else {
          distance = packedDistance + 1;
          packedDistance = 0;
          packedBits = 0;
        }
      }
      if (distance <= 0 || distance > written) throw new Error("SFF LZ5: referência inválida.");
      for (let n = 0; n <= length && written < outputLength; n++) {
        out[written] = out[written - distance];
        written++;
      }
    } else {
      let count: number;
      let color: number;
      if ((value & 0xe0) === 0) count = read() + 8, color = value;
      else count = value >> 5, color = value & 0x1f;
      for (let n = 0; n < count && written < outputLength; n++) out[written++] = color;
    }
    bit++;
    if (bit >= 8) {
      control = read();
      bit = 0;
    }
  }
  return out;
}
function decodeRle8(data: Uint8Array, outputLength: number): Uint8Array {
  const out = new Uint8Array(outputLength);
  let i = 0, o = 0;
  while (o < outputLength) {
    if (i >= data.length) throw new Error("SFF RLE8: dados truncados.");
    const value = data[i++];
    if (value === 0x40) {
      if (i + 1 >= data.length) throw new Error("SFF RLE8: sequência truncada.");
      const count = data[i++], color = data[i++];
      out.fill(color, o, Math.min(outputLength, o + count));
      o += count;
    } else if (value === 0x80) {
      if (i >= data.length) throw new Error("SFF RLE8: sequência truncada.");
      const count = data[i++], color = data[i++];
      out.fill(color, o, Math.min(outputLength, o + count));
      o += count;
    } else {
      out[o++] = value;
    }
  }
  return out;
}

export function decodeSffV2Sprite(buffer: ArrayBuffer, spriteIndex: number, requestedPalette?: number): DecodedSffSprite {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  if (bytes.length < 512 || bytes[15] !== 2) throw new Error("O decodificador de pixels atual requer SFF v2.");
  const spriteTable = readU32(view, 36);
  const spriteCount = readU32(view, 40);
  const paletteTable = readU32(view, 44);
  const paletteCount = readU32(view, 48);
  const literalOffset = readU32(view, 52);
  const literalLength = readU32(view, 56);
  if (!Number.isInteger(spriteIndex) || spriteIndex < 0 || spriteIndex >= spriteCount) throw new Error("Índice de sprite fora dos limites.");
  const entryOffset = spriteTable + spriteIndex * 28;
  const group = view.getUint16(entryOffset, true);
  const image = view.getUint16(entryOffset + 2, true);
  const width = view.getUint16(entryOffset + 4, true);
  const height = view.getUint16(entryOffset + 6, true);
  const axisX = view.getInt16(entryOffset + 8, true);
  const axisY = view.getInt16(entryOffset + 10, true);
  const linkedIndex = view.getUint16(entryOffset + 12, true);
  const format = bytes[entryOffset + 14];
  const colorDepth = bytes[entryOffset + 15];
  const dataOffset = readU32(view, entryOffset + 16);
  const dataLength = readU32(view, entryOffset + 20);
  const paletteIndex = requestedPalette ?? view.getUint16(entryOffset + 24, true);
  if (width === 0 || height === 0 || width * height > 16_777_216) throw new Error("Dimensões de sprite inválidas.");
  if (dataLength === 0) {
    if (linkedIndex >= spriteCount || linkedIndex === spriteIndex) throw new Error("Sprite vinculado inválido.");
    return decodeSffV2Sprite(buffer, linkedIndex, requestedPalette);
  }
  if (literalOffset + literalLength > bytes.length || dataOffset + dataLength > literalLength) throw new Error("Dados do sprite fora do bloco LData.");
  const encodedStart = literalOffset + dataOffset;
  const payloadStart = encodedStart + 4;
  const payloadEnd = encodedStart + dataLength;
  if (payloadStart > payloadEnd || payloadEnd > bytes.length) throw new Error("Dados comprimidos do sprite truncados.");
  const encoded = bytes.subarray(payloadStart, payloadEnd);
  const pixelCount = width * height;
  let indices: Uint8Array;
  if (format === 4) indices = decodeLz5(encoded, pixelCount);
  else if (format === 2) indices = decodeRle8(encoded, pixelCount);
  else if (format === 0 && colorDepth === 8) {
    if (encoded.length < pixelCount) throw new Error("Sprite RAW truncado.");
    indices = encoded.subarray(0, pixelCount);
  } else {
    throw new Error("Formato SFF ainda não suportado pelo renderizador: " + format + ".");
  }
  if (paletteIndex >= paletteCount) throw new Error("Paleta do sprite não encontrada.");
  const paletteEntry = paletteTable + paletteIndex * 16;
  const colorCount = view.getUint16(paletteEntry + 4, true);
  const paletteDataOffset = readU32(view, paletteEntry + 8);
  const paletteDataLength = readU32(view, paletteEntry + 12);
  const paletteStart = literalOffset + paletteDataOffset;
  if (paletteDataLength === 0 || paletteStart + paletteDataLength > bytes.length) throw new Error("Dados da paleta indisponíveis ou vinculados.");
  const availableColors = Math.min(colorCount, Math.floor(paletteDataLength / 4));
  const rgba = new Uint8ClampedArray(pixelCount * 4);
  for (let i = 0; i < pixelCount; i++) {
    const color = indices[i];
    if (color >= availableColors) continue;
    const source = paletteStart + color * 4;
    const target = i * 4;
    rgba[target] = bytes[source];
    rgba[target + 1] = bytes[source + 1];
    rgba[target + 2] = bytes[source + 2];
    rgba[target + 3] = bytes[source + 3];
  }
  return { width, height, pixels: rgba, group, image, axisX, axisY };
}

/** Decode an SFF v1 sprite stored as an 8-bit, single-plane PCX image. */
export function decodeSffV1Sprite(buffer: ArrayBuffer, spriteIndex: number, parsedDocument?: SffDocument): DecodedSffSprite {
  const document = parsedDocument ?? parseSff(buffer);
  if (document.version !== "1.x") throw new Error("O decodificador PCX requer SFF v1.");
  const entry = document.sprites[spriteIndex];
  if (!entry) throw new Error("Índice de sprite fora dos limites.");
  const visited = new Set<number>();
  const decode = (index: number): DecodedSffSprite => {
    if (visited.has(index)) throw new Error("SFF v1: ciclo em sprites vinculados.");
    visited.add(index);
    const current = document.sprites[index];
    if (!current) throw new Error("SFF v1: sprite vinculado inexistente.");
    if (!current.dataLength) {
      if (current.linkedIndex >= document.sprites.length) throw new Error("SFF v1: índice de sprite vinculado inválido.");
      const linked = decode(current.linkedIndex);
      return { ...linked, group: current.group, image: current.image, axisX: current.axisX, axisY: current.axisY };
    }
    const start = current.dataOffset;
    if (start === undefined || start + current.dataLength > buffer.byteLength || current.dataLength < 128)
      throw new Error("SFF v1: dados PCX incompletos.");
    const bytes = new Uint8Array(buffer, start, current.dataLength);
    const view = new DataView(buffer, start, current.dataLength);
    if (bytes[0] !== 0x0a || bytes[2] !== 1 || bytes[3] !== 8 || bytes[65] !== 1)
      throw new Error("SFF v1: apenas PCX RLE de 8 bits e uma camada é suportado.");
    const width = view.getUint16(8, true) - view.getUint16(4, true) + 1;
    const height = view.getUint16(10, true) - view.getUint16(6, true) + 1;
    const bytesPerLine = view.getUint16(66, true);
    if (width < 1 || height < 1 || width * height > 16_777_216 || bytesPerLine < width || bytesPerLine > 65535)
      throw new Error("SFF v1: dimensões PCX inválidas.");
    const paletteMarker = bytes.length - 769;
    if (paletteMarker < 128 || bytes[paletteMarker] !== 0x0c)
      throw new Error("SFF v1: paleta PCX de 256 cores não encontrada.");
    const required = bytesPerLine * height;
    const decoded = new Uint8Array(required);
    let input = 128;
    let output = 0;
    while (output < required) {
      if (input >= paletteMarker) throw new Error("SFF v1: dados PCX comprimidos truncados.");
      const value = bytes[input++];
      let count = 1;
      let color = value;
      if ((value & 0xc0) === 0xc0) {
        count = value & 0x3f;
        if (!count || input >= paletteMarker) throw new Error("SFF v1: sequência RLE PCX inválida.");
        color = bytes[input++];
      }
      if (output + count > required) throw new Error("SFF v1: sequência RLE excede as dimensões da imagem.");
      decoded.fill(color, output, output + count);
      output += count;
    }
    const pixels = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const color = decoded[y * bytesPerLine + x];
        const source = paletteMarker + 1 + color * 3;
        const target = (y * width + x) * 4;
        pixels[target] = bytes[source];
        pixels[target + 1] = bytes[source + 1];
        pixels[target + 2] = bytes[source + 2];
        pixels[target + 3] = color === 0 ? 0 : 255;
      }
    }
    return { width, height, pixels, group: current.group, image: current.image, axisX: current.axisX, axisY: current.axisY };
  };
  return decode(spriteIndex);
}
