import { getSection, parseIni } from "./ini";
export type CharacterDefinition = {
  name: string; displayName: string; author: string; version: string;
  spriteFile?: string; animationFile?: string; commandFile?: string; soundFile?: string;
  constantsFile?: string; commonStateFile?: string; stateFiles: string[];
  introStoryboard?: string; endingStoryboard?: string; diagnostics: string[];
};
function cleanPath(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const path = value.trim().replace(/^["']|["']$/g, "").replace(/\\/g, "/");
  return path || undefined;
}
export function parseCharacterDef(source: string): CharacterDefinition {
  const doc = parseIni(source);
  const info = getSection(doc, "Info");
  const files = getSection(doc, "Files");
  const arcade = getSection(doc, "Arcade");
  const stateFiles = files ? [...files.values.entries()]
    .filter(([key]) => /^st\d*$/.test(key) && key !== "stcommon")
    .map(([, value]) => value) : [];
  return {
    name: info?.values.get("name") ?? "Unknown character",
    displayName: info?.values.get("displayname") ?? info?.values.get("name") ?? "Unknown character",
    author: info?.values.get("author") ?? "Unknown",
    version: info?.values.get("mugenversion") ?? info?.values.get("versiondate") ?? "unspecified",
    spriteFile: cleanPath(files?.values.get("sprite")),
    animationFile: cleanPath(files?.values.get("anim")),
    commandFile: cleanPath(files?.values.get("cmd")),
    soundFile: cleanPath(files?.values.get("sound")),
    constantsFile: cleanPath(files?.values.get("cns")),
    commonStateFile: cleanPath(files?.values.get("stcommon")),
    stateFiles: stateFiles.map(cleanPath).filter((v): v is string => Boolean(v)),
    introStoryboard: cleanPath(arcade?.values.get("intro.storyboard")),
    endingStoryboard: cleanPath(arcade?.values.get("ending.storyboard")),
    diagnostics: doc.diagnostics
  };
}
