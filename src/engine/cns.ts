export type CnsValue = string | number;
export type CnsController = {
  type: string;
  triggerAll: string[];
  triggerAny: string[];
  fields: Record<string, string>;
  line: number;
};
export type CnsState = {
  number: number;
  label?: string;
  type?: string;
  moveType?: string;
  physics?: string;
  control?: boolean;
  animation?: number;
  velocity?: [number, number];
  controllers: CnsController[];
};
export type CnsDocument = {
  states: CnsState[];
  constants: Record<string, string>;
  diagnostics: string[];
};
function stripCnsComment(line: string): string {
  const index = line.indexOf(";");
  return index < 0 ? line : line.slice(0, index);
}
function splitPair(value: string): [string, string] {
  const index = value.indexOf("=");
  return index < 0 ? [value.trim().toLowerCase(), ""] :
    [value.slice(0, index).trim().toLowerCase(), value.slice(index + 1).trim()];
}
function stateHeader(header: string): { number: number; label?: string } | undefined {
  const match = header.match(/^state\s+(-?\d+)(?:\s*,\s*(.*))?$/i);
  if (!match) return undefined;
  return { number: Number(match[1]), label: match[2]?.trim() || undefined };
}
export function parseCns(source: string): CnsDocument {
  const states: CnsState[] = [];
  const constants: Record<string, string> = {};
  const diagnostics: string[] = [];
  let section = "";
  let currentState: CnsState | undefined;
  let currentController: CnsController | undefined;
  const finishController = () => {
    if (currentController && currentState) currentState.controllers.push(currentController);
    currentController = undefined;
  };
  const finishState = () => {
    finishController();
    currentState = undefined;
  };
  for (const [index, raw] of source.replace(/^\uFEFF/, "").split(/\r?\n/).entries()) {
    const line = stripCnsComment(raw).trim();
    if (!line) continue;
    const header = line.match(/^\[\s*([^\]]+)\s*\]$/);
    if (header) {
      finishController();
      section = header[1].trim();
      if (/^statedef\s+-?\d+/i.test(section)) {
        finishState();
        const number = Number(section.match(/-?\d+/)?.[0]);
        currentState = { number, controllers: [] };
        states.push(currentState);
        section = "statedef";
      } else {
        const parsed = stateHeader(section);
        if (parsed) {
          currentState = [...states].reverse().find(state => state.number === parsed.number);
          if (!currentState) {
            currentState = { number: parsed.number, controllers: [] };
            states.push(currentState);
          }
          currentState.label = parsed.label;
          section = "state";
        } else {
          finishState();
        }
      }
      continue;
    }
    const [key, value] = splitPair(line);
    if (!key) continue;
    if (section.toLowerCase() === "data" || section.toLowerCase() === "size" ||
        section.toLowerCase() === "velocity" || section.toLowerCase() === "movement") {
      constants[section.toLowerCase() + "." + key] = value;
      continue;
    }
    if (!currentState) continue;
    if (section === "statedef") {
      if (key === "type") currentState.type = value;
      else if (key === "movetype") currentState.moveType = value;
      else if (key === "physics") currentState.physics = value;
      else if (key === "ctrl") currentState.control = value.trim() === "1";
      else if (key === "anim" && Number.isFinite(Number(value))) currentState.animation = Number(value);
      else if (key === "velset") {
        const pair = value.split(",").map(Number);
        if (pair.length === 2 && pair.every(Number.isFinite)) currentState.velocity = [pair[0], pair[1]];
      }
      continue;
    }
    if (section === "state") {
      if (key === "type") {
        finishController();
        currentController = { type: value.toLowerCase(), triggerAll: [], triggerAny: [], fields: {}, line: index + 1 };
      } else if (currentController) {
        if (/^triggerall(?:\s*\(\d+\))?$/.test(key)) currentController.triggerAll.push(value);
        else if (/^trigger(?:1|2|3|4|5|6|7|8|9|\d+)(?:\s*\(\d+\))?$/.test(key)) currentController.triggerAny.push(value);
        else currentController.fields[key] = value;
      } else {
        diagnostics.push("Line " + (index + 1) + ": campo fora de um controller em [State].");
      }
    }
  }
  finishState();
  return { states, constants, diagnostics };
}
