import JSZip from "jszip";
import { parseCharacterDef, type CharacterDefinition } from "./def";
import { parseAir, type AirDocument } from "./air";
import { parseSff, type SffDocument } from "./sff";
import { parseCmd, type CmdDocument } from "./cmd";
import { parseCns, type CnsDocument } from "./cns";
import { parseStageDef, type StageDefinition } from "./stage-def";
export type ImportedCharacter = {
  fileName: string; definitionPath: string; definition: CharacterDefinition;
  animations?: AirDocument; sprites?: SffDocument; files: string[];
  missingCharacterFiles: string[]; sharedEngineFiles: string[];
  spriteData?: ArrayBuffer; soundData?: ArrayBuffer; commands?: CmdDocument;
  stateDocuments: CnsDocument[];
};
function findAsset(files: string[], requested: string | undefined, extension: string): string | undefined {
  if (requested) {
    const normalized = requested.replace(/\\/g, "/").replace(/^\.\//, "").toLowerCase();
    const exact = files.find(path => path.replace(/\\/g, "/").toLowerCase() === normalized);
    if (exact) return exact;
    const suffix = files.find(path => path.replace(/\\/g, "/").toLowerCase().endsWith("/" + normalized));
    if (suffix) return suffix;
    return undefined;
  }
  return files.find(path => path.toLowerCase().endsWith(extension));
}
function validateArchiveEntries(zip: JSZip): string[] {
  const entries = Object.entries(zip.files).filter(([, entry]) => !entry.dir);
  if (entries.length > 50000) throw new Error("ZIP rejeitado: mais de 50.000 arquivos.");
  const normalized = new Set<string>();
  let totalBytes = 0;
  for (const [path, entry] of entries) {
    const originalPath = (entry as unknown as { unsafeOriginalName?: string }).unsafeOriginalName ?? path;
    const portable = originalPath.replace(/\\/g, "/");
    if (!portable || portable.startsWith("/") || /^[a-zA-Z]:/.test(portable) ||
        portable.split("/").some(part => part === "..") || portable.includes("\0")) {
      throw new Error("ZIP rejeitado: caminho inseguro em " + path);
    }
    if (portable.length > 1024) throw new Error("ZIP rejeitado: caminho excessivamente longo.");
    const key = portable.toLowerCase();
    if (normalized.has(key)) throw new Error("ZIP rejeitado: caminhos duplicados sem diferenciar maiúsculas/minúsculas: " + path);
    normalized.add(key);
    const metadata = (entry as unknown as { _data?: { uncompressedSize?: number } })._data;
    const size = metadata?.uncompressedSize ?? 0;
    if (size > 536870912) throw new Error("ZIP rejeitado: arquivo individual excede 512 MiB: " + path);
    totalBytes += size;
    if (totalBytes > 2147483648) throw new Error("ZIP rejeitado: conteúdo descompactado excede 2 GiB.");
  }
  return entries.map(([path]) => path);
}
export async function inspectCharacterArchive(file: File): Promise<ImportedCharacter> {
  const zip = await JSZip.loadAsync(file);
  const files = validateArchiveEntries(zip);
  const definitionCandidates = files.filter(path => path.toLowerCase().endsWith(".def"));
  let definitionPath: string | undefined;
  let definition: CharacterDefinition | undefined;
  for (const candidate of definitionCandidates) {
    const source = await zip.file(candidate)!.async("string");
    const parsed = parseCharacterDef(source);
    if (parsed.spriteFile && parsed.animationFile) {
      definitionPath = candidate;
      definition = parsed;
      break;
    }
  }
  if (!definitionPath || !definition) throw new Error("O pacote não contém um DEF de personagem com referências a sprite e animação.");
  const required = [
    definition.commandFile, definition.constantsFile, definition.spriteFile,
    definition.animationFile, definition.soundFile, ...definition.stateFiles
  ].filter((value): value is string => Boolean(value));
  const missingCharacterFiles = required.filter(requested => !findAsset(files, requested, ""));
  const sharedEngineFiles = definition.commonStateFile && !findAsset(files, definition.commonStateFile, "")
    ? [definition.commonStateFile] : [];
  const commandPath = findAsset(files, definition.commandFile, ".cmd");
  const commands = commandPath ? parseCmd(await zip.file(commandPath)!.async("string")) : undefined;
  const stateDocuments: CnsDocument[] = [];
  const statePaths = [definition.constantsFile, ...definition.stateFiles].filter((path): path is string => Boolean(path));
  for (const statePath of [...new Set(statePaths)]) {
    const actualPath = findAsset(files, statePath, ".cns");
    if (actualPath) stateDocuments.push(parseCns(await zip.file(actualPath)!.async("string")));
  }
  const airPath = findAsset(files, definition.animationFile, ".air");
  const sffPath = findAsset(files, definition.spriteFile, ".sff");
  const animations = airPath ? parseAir(await zip.file(airPath)!.async("string")) : undefined;
  const spriteData = sffPath ? await zip.file(sffPath)!.async("arraybuffer") : undefined;
  const sprites = spriteData ? parseSff(spriteData) : undefined;
  const soundPath = findAsset(files, definition.soundFile, ".snd");
  const soundData = soundPath ? await zip.file(soundPath)!.async("arraybuffer") : undefined;
  return { fileName: file.name, definitionPath, definition, animations, sprites, files, missingCharacterFiles, sharedEngineFiles, spriteData, soundData, commands, stateDocuments };
}


export type ImportedStage = {
  fileName: string;
  definitionPath: string;
  definition: StageDefinition;
  files: string[];
  missingFiles: string[];
  spriteData?: ArrayBuffer;
  sprites?: SffDocument;
  animations?: AirDocument;
};

/** Inspect a stage ZIP without extracting files to the device filesystem. */
export async function inspectStageArchive(file: File): Promise<ImportedStage> {
  const zip = await JSZip.loadAsync(file);
  const files = validateArchiveEntries(zip);
  let definitionPath: string | undefined;
  let definition: StageDefinition | undefined;
  let definitionSource = "";
  for (const candidate of files.filter(path => path.toLowerCase().endsWith(".def"))) {
    const source = await zip.file(candidate)!.async("string");
    const parsed = parseStageDef(source);
    if (parsed.spriteFile && (parsed.backgrounds.length || parsed.name !== "Unnamed stage")) {
      definitionPath = candidate;
      definition = parsed;
      definitionSource = source;
      break;
    }
  }
  if (!definitionPath || !definition) {
    throw new Error("O ZIP não contém um DEF de cenário reconhecível com BGdef.");
  }
  const spritePath = findAsset(files, definition.spriteFile, ".sff");
  const missingFiles = definition.spriteFile && !spritePath ? [definition.spriteFile] : [];
  const spriteData = spritePath ? await zip.file(spritePath)!.async("arraybuffer") : undefined;
  const sprites = spriteData ? parseSff(spriteData) : undefined;
  const animations = parseAir(definitionSource);
  return { fileName: file.name, definitionPath, definition, files, missingFiles, spriteData, sprites, animations };
}
