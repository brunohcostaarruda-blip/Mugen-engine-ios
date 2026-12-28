export type IniSection = { name: string; values: Map<string, string>; lines: string[] };
export type IniDocument = { sections: IniSection[]; diagnostics: string[] };

export function parseIni(source: string): IniDocument {
  const sections: IniSection[] = [];
  const diagnostics: string[] = [];
  let current: IniSection | undefined;
  source.replace(/^\uFEFF/, "").split(/\r?\n/).forEach((raw, index) => {
    const line = raw.trim();
    if (!line || line.startsWith(";") || line.startsWith("#")) return;
    const header = line.match(/^\[([^\]]+)\]$/);
    if (header) {
      current = { name: header[1].trim(), values: new Map(), lines: [] };
      sections.push(current);
      return;
    }
    if (!current) { diagnostics.push("Line " + (index + 1) + ": content outside a section"); return; }
    current.lines.push(raw);
    const equals = line.indexOf("=");
    if (equals < 0) return;
    const key = line.slice(0, equals).trim().toLowerCase();
    const value = line.slice(equals + 1).split(";")[0].trim();
    if (key) current.values.set(key, value);
  });
  return { sections, diagnostics };
}
export function getSection(doc: IniDocument, name: string): IniSection | undefined {
  return doc.sections.find(section => section.name.toLowerCase() === name.toLowerCase());
}
