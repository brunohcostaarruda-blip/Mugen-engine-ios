export type CmdCommand = {
  name: string;
  alternatives: string[][];
  time: number;
  bufferTime: number;
};
export type CmdDocument = {
  commands: CmdCommand[];
  defaultTime: number;
  defaultBufferTime: number;
  diagnostics: string[];
};
export type CmdInputEvent = {
  input: string;
  frame: number;
};
function stripComment(line: string, preserveAlternatives = false): string {
  if (preserveAlternatives) return line;
  const marker = line.indexOf(";");
  if (marker < 0) return line;
  const next = line.slice(marker + 1).trimStart()[0];
  if (marker === 0 || /\s/.test(line[marker - 1])) return line.slice(0, marker);
  if (next === "~" || next === "$" || next === "/" || next === ">") return line;
  return line.slice(0, marker);
}
function unquote(value: string): string {
  return value.trim().replace(/^["']|["']$/g, "");
}
export function parseCmd(source: string): CmdDocument {
  const commands: CmdCommand[] = [];
  const diagnostics: string[] = [];
  let section = "";
  let current: Partial<CmdCommand> | undefined;
  let defaultTime = 15;
  let defaultBufferTime = 1;
  const finish = () => {
    if (!current) return;
    if (!current.name || !current.alternatives?.length) {
      diagnostics.push("Bloco [Command] incompleto: nome ou comando ausente.");
    } else {
      commands.push({
        name: current.name,
        alternatives: current.alternatives,
        time: current.time ?? defaultTime,
        bufferTime: current.bufferTime ?? defaultBufferTime
      });
    }
    current = undefined;
  };
  for (const [index, raw] of source.replace(/^\uFEFF/, "").split(/\r?\n/).entries()) {
    const line = stripComment(raw, section === "command" && /^\s*command\s*=/i.test(raw)).trim();
    if (!line) continue;
    const header = line.match(/^\[\s*([^\]]+)\s*\]$/);
    if (header) {
      if (section.toLowerCase() === "command") finish();
      section = header[1].trim().toLowerCase();
      if (section === "command") current = { alternatives: [], time: undefined, bufferTime: undefined };
      continue;
    }
    const equals = line.indexOf("=");
    if (equals < 0) continue;
    const key = line.slice(0, equals).trim().toLowerCase();
    const value = line.slice(equals + 1).trim();
    if (section === "defaults") {
      const number = Number(value);
      if (key === "command.time" && Number.isFinite(number)) defaultTime = Math.max(1, number);
      if (key === "command.buffer.time" && Number.isFinite(number)) defaultBufferTime = Math.min(30, Math.max(1, number));
    } else if (section === "command" && current) {
      if (key === "name") current.name = unquote(value);
      if (key === "command") {
        const alternatives = value.split(";").map(item => item.trim()).filter(Boolean);
        current.alternatives = alternatives.map(item => item.split(",").map(token => token.trim()).filter(Boolean));
        if (!current.alternatives.length) diagnostics.push("Line " + (index + 1) + ": comando sem sequência válida.");
      }
      if (key === "time" && Number.isFinite(Number(value))) current.time = Math.max(1, Number(value));
      if (key === "buffer.time" && Number.isFinite(Number(value))) current.bufferTime = Math.min(30, Math.max(1, Number(value)));
    }
  }
  if (section === "command") finish();
  return { commands, defaultTime, defaultBufferTime, diagnostics };
}

/**
 * Small, deterministic CMD motion matcher. Inputs are symbolic MUGEN tokens
 * (D, DF, F, x, etc.); callers provide relative F/B tokens using fighter facing.
 * Release tokens such as ~D are represented as the literal event "~D".
 * This is an initial motion recognizer, not the complete MUGEN command grammar.
 */
export class CmdRecognizer {
  private history: CmdInputEvent[] = [];
  private held = new Set<string>();
  private heldSince = new Map<string, number>();
  constructor(private readonly historyLimit = 96) {}

  clear(): void {
    this.history = [];
    this.held.clear();
    this.heldSince.clear();
  }

  push(input: string, frame: number): void {
    const token = input.trim();
    if (!token || !Number.isFinite(frame)) return;
    if (!token.startsWith("~")) {
      const normalized = token.toLowerCase();
      if (!this.held.has(normalized)) this.heldSince.set(normalized, frame);
      this.held.add(normalized);
    }
    this.history.push({ input: token, frame });
    if (this.history.length > this.historyLimit) {
      this.history.splice(0, this.history.length - this.historyLimit);
    }
  }

  pushRelease(input: string, frame: number): void {
    const token = input.trim();
    if (!token) return;
    this.held.delete(token.toLowerCase());
    this.heldSince.delete(token.toLowerCase());
    this.push(token.startsWith("~") ? token : "~" + token, frame);
  }

  hasMatched(command: CmdCommand, frame: number): boolean {
    return command.alternatives.some(sequence => this.matchesSequence(sequence, command.time, command.bufferTime, frame));
  }

  matchedNames(document: CmdDocument, frame: number): string[] {
    return document.commands.filter(command => this.hasMatched(command, frame)).map(command => command.name);
  }

  private matchesSequence(sequence: string[], time: number, bufferTime: number, frame: number): boolean {
    if (!sequence.length || !this.history.length) return false;
    let cursor = this.history.length - 1;
    let newestFrame = -Infinity;
    let oldestFrame = Infinity;

    for (let tokenIndex = sequence.length - 1; tokenIndex >= 0; tokenIndex--) {
      const wanted = sequence[tokenIndex].replace(/\s+/g, "");
      let found = false;
      while (cursor >= 0) {
        const event = this.history[cursor--];
        if (event.frame > frame || event.frame < frame - time) continue;
        if (!this.tokenMatches(wanted, event.input, frame)) continue;
        newestFrame = Math.max(newestFrame, event.frame);
        oldestFrame = Math.min(oldestFrame, event.frame);
        found = true;
        break;
      }
      if (!found) return false;
    }
    return newestFrame - oldestFrame <= time && frame - newestFrame <= bufferTime;
  }

  private tokenMatches(wanted: string, actual: string, frame: number): boolean {
    const expected = wanted.toLowerCase();
    const received = actual.toLowerCase();
    if (expected.startsWith("/")) {
      const hold = expected.match(/^\/(\d*)(.+)$/);
      if (!hold) return false;
      const minimumFrames = hold[1] ? Number(hold[1]) : 1;
      const heldToken = hold[2];
      return [...this.held].some(input =>
        this.directionalMatch(heldToken, input) &&
        frame - (this.heldSince.get(input) ?? frame) >= minimumFrames
      );
    }
    return this.directionalMatch(expected, received);
  }

  private directionalMatch(expected: string, received: string): boolean {
    if (expected === received) return true;
    if (!expected.startsWith("$") || expected.length !== 2) return false;
    const direction = expected[1];
    const directionalTokens: Record<string, string[]> = {
      d: ["d", "df", "db"], u: ["u", "uf", "ub"],
      f: ["f", "df", "uf"], b: ["b", "db", "ub"]
    };
    return directionalTokens[direction]?.includes(received) ?? false;
  }
}
