export type SffVersion = "1.x" | "2.x";
export type SffSpriteEntry = {
  index: number; group: number; image: number; axisX: number; axisY: number;
  width?: number; height?: number; linkedIndex: number; format?: number;
  colorDepth?: number; dataOffset?: number; dataLength: number;
  paletteIndex?: number; flags?: number; dataBlock?: "LData" | "TData";
};
export type SffPaletteEntry = {
  index: number; group: number; number: number; colorCount: number;
  linkedIndex: number; dataOffset: number; dataLength: number;
};
export type SffDocument = {
  version: SffVersion; versionBytes: number[]; spriteCount: number;
  paletteCount: number; sprites: SffSpriteEntry[];
  palettes: SffPaletteEntry[]; diagnostics: string[];
};
const SIGNATURE = "ElecbyteSpr";
const MAX_SPRITES = 100000;
function u16(view: DataView, offset: number): number { return view.getUint16(offset, true); }
function i16(view: DataView, offset: number): number { return view.getInt16(offset, true); }
function u32(view: DataView, offset: number): number { return view.getUint32(offset, true); }
function checkRange(total: number, offset: number, length: number, label: string): void {
  if (!Number.isSafeInteger(offset) || !Number.isSafeInteger(length) || offset < 0 || length < 0 || offset + length > total)
    throw new Error("SFF inválido: " + label + " fora dos limites do arquivo.");
}
export function parseSff(buffer: ArrayBuffer): SffDocument {
  if (buffer.byteLength < 512) throw new Error("SFF inválido: cabeçalho incompleto.");
  const bytes = new Uint8Array(buffer);
  const signature = new TextDecoder("ascii").decode(bytes.subarray(0, 11));
  if (signature !== SIGNATURE) throw new Error("SFF inválido: assinatura ElecbyteSpr não encontrada.");
  const view = new DataView(buffer);
  const versionBytes = Array.from(bytes.subarray(12, 16));
  const isV2 = bytes[15] === 2;
  const isV1 = bytes[13] === 1 && bytes[15] === 1;
  if (!isV1 && !isV2) throw new Error("Versão SFF não suportada: " + versionBytes.join("."));
  const diagnostics: string[] = [];
  const sprites: SffSpriteEntry[] = [];
  const palettes: SffPaletteEntry[] = [];
  if (isV1) {
    const spriteCount = u32(view, 20);
    const firstOffset = u32(view, 24);
    const subHeaderSize = u32(view, 28) || 32;
    if (spriteCount > MAX_SPRITES) throw new Error("SFF inválido: quantidade de sprites excede o limite.");
    if (subHeaderSize < 32 || subHeaderSize > 4096) throw new Error("SFF inválido: tamanho de subcabeçalho v1 inválido.");
    let offset = firstOffset;
    const visited = new Set<number>();
    for (let index = 0; index < spriteCount && offset !== 0; index++) {
      if (visited.has(offset)) { diagnostics.push("Lista de sprites v1 contém ciclo no índice " + index); break; }
      visited.add(offset);
      checkRange(buffer.byteLength, offset, subHeaderSize, "subcabeçalho v1");
      const nextOffset = u32(view, offset);
      const dataLength = u32(view, offset + 4);
      const axisX = i16(view, offset + 8);
      const axisY = i16(view, offset + 10);
      const group = u16(view, offset + 12);
      const image = u16(view, offset + 14);
      const linkedIndex = u16(view, offset + 16);
      if (dataLength > 0) checkRange(buffer.byteLength, offset + subHeaderSize, dataLength, "dados PCX v1");
      const pcxOffset = offset + subHeaderSize;
      let width: number | undefined;
      let height: number | undefined;
      if (dataLength >= 128 && bytes[pcxOffset] === 0x0a) {
        const xmin = u16(view, pcxOffset + 4);
        const ymin = u16(view, pcxOffset + 6);
        const xmax = u16(view, pcxOffset + 8);
        const ymax = u16(view, pcxOffset + 10);
        width = xmax - xmin + 1;
        height = ymax - ymin + 1;
      }
      sprites.push({ index, group, image, axisX, axisY, linkedIndex, dataLength,
        dataOffset: dataLength > 0 ? pcxOffset : undefined, width, height });
      if (nextOffset === offset) { diagnostics.push("Ponteiro de próximo sprite aponta para si mesmo."); break; }
      offset = nextOffset;
    }
    if (sprites.length !== spriteCount) diagnostics.push("Cabeçalho declara " + spriteCount + " sprites, mas " + sprites.length + " entradas foram percorridas.");
    return { version: "1.x", versionBytes, spriteCount, paletteCount: 0, sprites, palettes: [], diagnostics };
  }
  const spriteOffset = u32(view, 36);
  const spriteCount = u32(view, 40);
  const paletteOffset = u32(view, 44);
  const paletteCount = u32(view, 48);
  const literalDataOffset = u32(view, 52);
  const literalDataLength = u32(view, 56);
  const translatedDataOffset = u32(view, 60);
  const translatedDataLength = u32(view, 64);
  if (spriteCount > MAX_SPRITES || paletteCount > MAX_SPRITES) throw new Error("SFF inválido: quantidade de entradas excede o limite.");
  checkRange(buffer.byteLength, spriteOffset, spriteCount * 28, "tabela de sprites v2");
  checkRange(buffer.byteLength, paletteOffset, paletteCount * 16, "tabela de paletas v2");
  if (literalDataLength > 0) checkRange(buffer.byteLength, literalDataOffset, literalDataLength, "bloco LData");
  if (translatedDataLength > 0) checkRange(buffer.byteLength, translatedDataOffset, translatedDataLength, "bloco TData");
  for (let index = 0; index < paletteCount; index++) {
    const offset = paletteOffset + index * 16;
    const entry: SffPaletteEntry = {
      index, group: u16(view, offset), number: u16(view, offset + 2),
      colorCount: u16(view, offset + 4), linkedIndex: u16(view, offset + 6),
      dataOffset: u32(view, offset + 8), dataLength: u32(view, offset + 12)
    };
    if (entry.dataLength > 0 && entry.dataOffset + entry.dataLength > literalDataLength)
      diagnostics.push("Paleta " + index + " aponta para fora do bloco LData.");
    palettes.push(entry);
  }
  for (let index = 0; index < spriteCount; index++) {
    const offset = spriteOffset + index * 28;
    const group = u16(view, offset);
    const image = u16(view, offset + 2);
    const width = u16(view, offset + 4);
    const height = u16(view, offset + 6);
    const axisX = i16(view, offset + 8);
    const axisY = i16(view, offset + 10);
    const linkedIndex = u16(view, offset + 12);
    const format = bytes[offset + 14];
    const colorDepth = bytes[offset + 15];
    const dataOffset = u32(view, offset + 16);
    const dataLength = u32(view, offset + 20);
    const paletteIndex = u16(view, offset + 24);
    const flags = u16(view, offset + 26);
    const dataBlock = (flags & 1) === 1 ? "TData" : "LData";
    const blockLength = dataBlock === "TData" ? translatedDataLength : literalDataLength;
    if (dataLength > 0 && dataOffset + dataLength > blockLength)
      diagnostics.push("Sprite " + index + " aponta para fora do bloco " + dataBlock + ".");
    sprites.push({ index, group, image, width, height, axisX, axisY, linkedIndex, format,
      colorDepth, dataOffset, dataLength, paletteIndex, flags, dataBlock });
  }
  return { version: "2.x", versionBytes, spriteCount, paletteCount, sprites, palettes, diagnostics };
}
