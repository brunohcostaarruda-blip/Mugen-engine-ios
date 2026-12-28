export type AirBox = { x1: number; y1: number; x2: number; y2: number };
export type AirFrame = { group: number; image: number; x: number; y: number; duration: number; flipH: boolean; flipV: boolean; clsn1: AirBox[]; clsn2: AirBox[] };
export type AirAnimation = { action: number; loopStart: number; frames: AirFrame[] };
export type AirDocument = { animations: AirAnimation[]; diagnostics: string[] };
function boxes(lines: string[], kind: "Clsn1" | "Clsn2", diagnostics: string[], frameLine: number): AirBox[] {
  const countLine = lines.find(line => new RegExp("^" + kind + "(?:Default)?\\s*:", "i").test(line));
  if (!countLine) return [];
  const rawCount = countLine.split(":")[1]?.trim() ?? "";
  const count = Number(rawCount);
  if (!/^-?\d+$/.test(rawCount) || !Number.isInteger(count) || count < 0 || count > 4096) {
    diagnostics.push("Line " + frameLine + ": invalid " + kind + " box count");
    return [];
  }
  const found: AirBox[] = [];
  for (let i = 0; i < count; i++) {
    const matches = lines.filter(item => new RegExp("^" + kind + "\\[" + i + "\\]\\s*=", "i").test(item));
    if (matches.length > 1) diagnostics.push("Line " + frameLine + ": duplicate " + kind + "[" + i + "] definition");
    const line = matches[0];
    if (!line) {
      diagnostics.push("Line " + frameLine + ": missing " + kind + "[" + i + "] definition");
      continue;
    }
    const nums = line.slice(line.indexOf("=") + 1).split(",").map(v => Number(v.trim()));
    if (nums.length !== 4 || !nums.every(Number.isFinite)) {
      diagnostics.push("Line " + frameLine + ": invalid coordinates for " + kind + "[" + i + "]");
      continue;
    }
    if (nums[0] > nums[2] || nums[1] > nums[3]) {
      diagnostics.push("Line " + frameLine + ": inverted coordinates for " + kind + "[" + i + "]");
    }
    found.push({ x1: nums[0], y1: nums[1], x2: nums[2], y2: nums[3] });
  }
  return found;
}
export function parseAir(source: string): AirDocument {
  const animations: AirAnimation[] = [];
  const diagnostics: string[] = [];
  let current: AirAnimation | undefined;
  let pending: string[] = [];
  let defaultClsn1: AirBox[] = [];
  let defaultClsn2: AirBox[] = [];
  let loopStartSeen = false;
  const seenActions = new Set<number>();
  for (const [index, raw] of source.replace(/^\uFEFF/, "").split(/\r?\n/).entries()) {
    const line = raw.split(";")[0].trim();
    if (!line) continue;
    const header = line.match(/^\[\s*Begin\s+Action\s+(\d+)\s*\]$/i);
    if (header) {
      const action = Number(header[1]);
      if (seenActions.has(action)) diagnostics.push("Line " + (index + 1) + ": duplicate action " + action);
      seenActions.add(action);
      current = { action, loopStart: -1, frames: [] };
      animations.push(current);
      pending = [];
      defaultClsn1 = [];
      defaultClsn2 = [];
      loopStartSeen = false;
      continue;
    }
    if (!current) continue;
    if (/^LoopStart$/i.test(line)) {
      if (loopStartSeen) diagnostics.push("Line " + (index + 1) + ": duplicate LoopStart in action " + current.action);
      else {
        current.loopStart = current.frames.length;
        loopStartSeen = true;
      }
      continue;
    }
    if (/^Clsn[12](?:Default)?\s*:/i.test(line) || /^Clsn[12]\[\d+\]\s*=/i.test(line)) { pending.push(line); continue; }
    if (/^(H|V|HV)$/i.test(line)) {
      const last = current.frames[current.frames.length - 1];
      if (last) { last.flipH = line.toUpperCase().includes("H"); last.flipV = line.toUpperCase().includes("V"); }
      continue;
    }
    const values = line.split(",").map(value => value.trim());
    if (values.length < 5 || !values.slice(0, 5).every(value => Number.isFinite(Number(value)))) {
      diagnostics.push("Line " + (index + 1) + ": unrecognized AIR directive"); continue;
    }
    const [group, image, x, y, duration] = values.slice(0, 5).map(Number);
    const flags = values.slice(5).join("").toUpperCase();
    if (group < 0 || image < 0) diagnostics.push("Line " + (index + 1) + ": negative sprite group/image index");
    if (!/^(?:H|V|HV)?$/.test(flags)) diagnostics.push("Line " + (index + 1) + ": invalid AIR frame flip flags");
    if (!Number.isInteger(duration)) diagnostics.push("Line " + (index + 1) + ": non-integer AIR frame duration");
    const hasDefault1 = pending.some(item => /^Clsn1Default\s*:/i.test(item));
    const hasDefault2 = pending.some(item => /^Clsn2Default\s*:/i.test(item));
    const hasSpecific1 = pending.some(item => /^Clsn1\s*:/i.test(item));
    const hasSpecific2 = pending.some(item => /^Clsn2\s*:/i.test(item));
    if (hasDefault1) defaultClsn1 = boxes(pending, "Clsn1", diagnostics, index + 1);
    if (hasDefault2) defaultClsn2 = boxes(pending, "Clsn2", diagnostics, index + 1);
    current.frames.push({ group, image, x, y, duration, flipH: flags.includes("H"), flipV: flags.includes("V"),
      clsn1: hasSpecific1 ? boxes(pending, "Clsn1", diagnostics, index + 1) : defaultClsn1,
      clsn2: hasSpecific2 ? boxes(pending, "Clsn2", diagnostics, index + 1) : defaultClsn2 });
    pending = [];
  }
  for (const animation of animations) if (animation.loopStart >= animation.frames.length) diagnostics.push("Action " + animation.action + ": LoopStart has no following frame");
  return { animations, diagnostics };
}
