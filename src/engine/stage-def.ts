import { parseIni, type IniSection } from "./ini";

export type StageBackground = {
  section: string;
  type: string;
  sprite?: [number, number];
  start?: [number, number];
  delta?: [number, number];
  velocity?: [number, number];
  tile?: [number, number];
  trans?: string;
  action?: number;
  ctrlId?: number;
  scale?: [number, number];
  alpha?: [number, number];
  raw: Record<string, string>;
};
export type StageDefinition = {
  name: string;
  author: string;
  spriteFile?: string;
  bgCtrlLoopTime?: number;
  camera: Record<string, string>;
  playerInfo: Record<string, string>;
  stageInfo: Record<string, string>;
  backgrounds: StageBackground[];
  controllers: Array<{ section: string; values: Record<string, string> }>;
  diagnostics: string[];
};
function sectionValues(section: IniSection | undefined): Record<string, string> {
  return section ? Object.fromEntries(section.values.entries()) : {};
}
function cleanPath(value: string | undefined): string | undefined {
  return value?.trim().replace(/^["']|["']$/g, "").replace(/\\/g, "/") || undefined;
}
function pair(value: string | undefined): [number, number] | undefined {
  if (!value) return undefined;
  const values = value.split(",").map(item => Number(item.trim()));
  return values.length === 2 && values.every(Number.isFinite) ? [values[0], values[1]] : undefined;
}
export function parseStageDef(source: string): StageDefinition {
  const doc = parseIni(source);
  const info = doc.sections.find(section => section.name.toLowerCase() === "info");
  const bgdef = doc.sections.find(section => section.name.toLowerCase() === "bgdef");
  const backgrounds: StageBackground[] = [];
  const controllers: Array<{ section: string; values: Record<string, string> }> = [];
  for (const section of doc.sections) {
    const name = section.name.trim();
    if (/^bg\s+\d+/i.test(name)) {
      const raw = sectionValues(section);
      const sprite = raw.spriteno?.split(",").map(Number);
      backgrounds.push({
        section: name,
        type: raw.type?.toLowerCase() ?? "normal",
        sprite: sprite?.length === 2 && sprite.every(Number.isFinite) ? [sprite[0], sprite[1]] : undefined,
        start: pair(raw.start),
        delta: pair(raw.delta),
        velocity: pair(raw.velocity),
        tile: pair(raw.tile),
        trans: raw.trans,
        action: raw.action !== undefined && Number.isFinite(Number(raw.action)) ? Number(raw.action) : undefined,
        ctrlId: raw.ctrlid !== undefined && Number.isFinite(Number(raw.ctrlid)) ? Number(raw.ctrlid) : undefined,
        scale: (() => { const x = Number(raw.xscale ?? 1); const y = Number(raw.yscale ?? raw.xscale ?? 1); return Number.isFinite(x) && Number.isFinite(y) && x > 0 && y > 0 ? [x, y] as [number, number] : undefined; })(),
        alpha: pair(raw.alpha),
        raw
      });
    } else if (/^bgctrl\s+\d+/i.test(name)) {
      controllers.push({ section: name, values: sectionValues(section) });
    }
  }
  return {
    name: info?.values.get("name") ?? "Unnamed stage",
    author: info?.values.get("author") ?? "Unknown",
    spriteFile: cleanPath(bgdef?.values.get("spr")),
    bgCtrlLoopTime: (() => { const value = Number(doc.sections.find(section => section.name.toLowerCase() === "bgctrldef")?.values.get("looptime")); return Number.isFinite(value) && value > 0 ? value : undefined; })(),
    camera: sectionValues(doc.sections.find(section => section.name.toLowerCase() === "camera")),
    playerInfo: sectionValues(doc.sections.find(section => section.name.toLowerCase() === "playerinfo")),
    stageInfo: sectionValues(doc.sections.find(section => section.name.toLowerCase() === "stageinfo")),
    backgrounds,
    controllers,
    diagnostics: [...doc.diagnostics]
  };
}
