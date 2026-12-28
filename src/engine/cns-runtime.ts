import type { CnsController, CnsDocument, CnsState } from "./cns";
import { hitAttributeMatches } from "./hit-attributes";

export type CnsRuntimeContext = {
  stateNo: number;
  stateTime: number;
  animation: number;
  animationElement?: number;
  animationTime?: number;
  animationTimeRemaining?: number;
  gameTime?: number;
  animationElementStarts?: number[];
  x: number;
  y: number;
  velocityX: number;
  velocityY: number;
  life: number;
  power: number;
  control: boolean;
  command?: string;
  vars?: number[];
  fvars?: number[];
  sysvars?: number[];
  sysfvars?: number[];
  aiLevel?: number;
  stateType?: string;
  moveType?: string;
  constants?: Record<string, string>;
  moveContact?: boolean;
  moveHit?: boolean;
  moveGuarded?: boolean;
  p2BodyDistX?: number;
  p2BodyDistY?: number;
  p2DistX?: number;
  p2DistY?: number;
  p2Life?: number;
  p2StateNo?: number;
  p2StateType?: string;
  p2MoveType?: string;
  p2Control?: boolean;
  facing?: number;
  p2Facing?: number;
  playerPush?: boolean;
  hitVelocityX?: number;
  hitVelocityY?: number;
  hitBy?: string;
  notHitBy?: string;
  /** Single-opponent target model; multi-target IDs are not implemented yet. */
  targetCount?: number;
  targetLife?: number;
  targetStateNo?: number;
};
export type CnsRuntimeEvent = {
  type: "state-change" | "animation-change" | "velocity" | "position" | "life" | "power" | "control" | "hitdef" | "variable" | "fvariable" | "sysvariable" | "sysfvariable" | "facing" | "player-push" | "hit-filter" | "hit-override" | "target-life" | "target-state";
  value: number | boolean | [number, number] | Record<string, string | number>;
};
export type CnsRuntimeStep = {
  context: CnsRuntimeContext;
  events: CnsRuntimeEvent[];
  unsupported: string[];
};
type ExpressionValue = number | boolean | string;
function controllerDisplayName(type: string): string {
  const names: Record<string, string> = {
    varset: "VarSet", varadd: "VarAdd", fvarset: "FVarSet", fvaradd: "FVarAdd",
    sysvarset: "SysVarSet", sysvaradd: "SysVarAdd", sysfvarset: "SysFVarSet", sysfvaradd: "SysFVarAdd",
    hitby: "HitBy", nothitby: "NotHitBy"
  };
  return names[type] ?? type;
}
function evaluateExpression(source: string, context: CnsRuntimeContext): ExpressionValue | undefined {
  const withVariables = source.replace(/\b(sys)?(f?var)\s*\(\s*(\d+)\s*\)/gi, (_match, system: string | undefined, kind: string, rawIndex: string) => {
    const index = Number(rawIndex);
    const values = system ? (kind.toLowerCase() === "fvar" ? context.sysfvars : context.sysvars) : (kind.toLowerCase() === "fvar" ? context.fvars : context.vars);
    const value = values?.[index] ?? 0;
    return Number.isFinite(value) ? String(value) : "0";
  });
  const expanded = withVariables.replace(/\bconst\s*\(\s*([a-z0-9_.]+)\s*\)/gi, (_match, rawKey: string) => {
    const key = rawKey.toLowerCase();
    const entry = Object.entries(context.constants ?? {}).find(([name]) => name.toLowerCase() === key)?.[1];
    const value = entry === undefined ? Number.NaN : Number(entry.trim());
    return Number.isFinite(value) ? String(value) : "const_unsupported";
  });
  const normalized = expanded.replace(/\b(p2bodydist|p2dist)\s+(x|y)\b/gi, "$1$2");
  const tokens = normalized.match(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|>=|<=|!=|==|&&|\|\||[(),+\-*/%!<>=]|(?:\d+\.?\d*|\.\d+)|[A-Za-z_][A-Za-z0-9_]*/g);
  if (!tokens || tokens.join("").length !== normalized.replace(/\s+/g, "").length) return undefined;
  let cursor = 0;
  const peek = () => tokens[cursor];
  const take = () => tokens[cursor++];
  const numericNames: Record<string, ExpressionValue> = {
    time: context.stateTime, gametime: context.gameTime ?? 0, stateno: context.stateNo, anim: context.animation,
    animtime: context.animationTimeRemaining ?? 0,
    command: context.command ?? "",
    posx: context.x, posy: context.y, velx: context.velocityX, vely: context.velocityY,
    life: context.life, power: context.power, alive: context.life > 0 ? 1 : 0, ctrl: context.control ? 1 : 0,
    ailevel: Math.max(0, Math.min(8, context.aiLevel ?? 0)),
    statetype: (context.stateType ?? "S").toUpperCase(),
    movetype: (context.moveType ?? "I").toUpperCase(),
    movecontact: context.moveContact ? 1 : 0,
    movehit: context.moveHit ? 1 : 0,
    moveguarded: context.moveGuarded ? 1 : 0,
    p2bodydistx: context.p2BodyDistX ?? 0,
    p2bodydisty: context.p2BodyDistY ?? 0,
    p2distx: context.p2DistX ?? 0,
    p2disty: context.p2DistY ?? 0,
    p2life: context.p2Life ?? 0,
    numtarget: context.targetCount ?? 0,
    targetlife: context.targetCount ? context.targetLife ?? 0 : 0,
    targetstateno: context.targetCount ? context.targetStateNo ?? 0 : 0,
    p2stateno: context.p2StateNo ?? 0,
    p2statetype: (context.p2StateType ?? "S").toUpperCase(),
    p2movetype: (context.p2MoveType ?? "I").toUpperCase(),
    p2ctrl: context.p2Control ? 1 : 0,
    pi: Math.PI,
    facing: context.facing ?? 1,
    p2facing: context.p2Facing ?? 1,
    playerpush: context.playerPush === false ? 0 : 1
  };
  const truthy = (value: ExpressionValue): boolean => typeof value === "boolean" ? value : value !== 0;
  const primary = (): ExpressionValue | undefined => {
    const token = take();
    if (token === undefined) return undefined;
    if (token === "(") {
      const value = logicalOr();
      if (take() !== ")") return undefined;
      return value;
    }
    if (/^(?:\d+\.?\d*|\.\d+)$/.test(token)) return Number(token);
    if ((token.startsWith('"') && token.endsWith('"')) || (token.startsWith("'") && token.endsWith("'"))) return token.slice(1, -1);
    const name = token.toLowerCase();
    if (name === "true") return true;
    if (name === "false") return false;
    if (["s", "c", "a", "i", "n", "h"].includes(name)) return name.toUpperCase();
    if (peek() === "(") {
      take();
      const args: ExpressionValue[] = [];
      if (peek() !== ")") {
        while (true) {
          const argument = logicalOr();
          if (argument === undefined) return undefined;
          args.push(argument);
          if (peek() !== ",") break;
          take();
        }
      }
      if (take() !== ")") return undefined;
      const numbers = args.every((argument): argument is number => typeof argument === "number");
      if (name === "ifelse" && args.length === 3) return truthy(args[0]) ? args[1] : args[2];
      if (numbers && name === "animelem" && args.length === 1) {
        const requested = Math.floor(args[0]);
        const count = context.animationElementStarts?.length ?? 0;
        const element = requested < 0 ? count + requested + 1 : requested;
        return element >= 1 && element === (context.animationElement ?? 1);
      }
      if (numbers && name === "animelemtime" && args.length === 1) {
        const requested = Math.floor(args[0]);
        const count = context.animationElementStarts?.length ?? 0;
        const element = requested < 0 ? count + requested + 1 : requested;
        const start = context.animationElementStarts?.[element - 1];
        if (element < 1 || start === undefined || !Number.isFinite(start)) return undefined;
        return (context.animationTime ?? 0) - start;
      }
      if (!numbers) return undefined;
      const numericArgs = args as number[];
      const value = numericArgs[0];
      let result: number | undefined;
      switch (name) {
        case "min": if (args.length >= 1) result = Math.min(...numericArgs); break;
        case "max": if (args.length >= 1) result = Math.max(...numericArgs); break;
        case "abs": if (args.length === 1) result = Math.abs(value); break;
        case "acos": if (args.length === 1 && value >= -1 && value <= 1) result = Math.acos(value) * 180 / Math.PI; break;
        case "asin": if (args.length === 1 && value >= -1 && value <= 1) result = Math.asin(value) * 180 / Math.PI; break;
        case "atan": if (args.length === 1) result = Math.atan(value) * 180 / Math.PI; break;
        case "ceil": if (args.length === 1) result = Math.ceil(value); break;
        case "cos": if (args.length === 1) result = Math.cos(value * Math.PI / 180); break;
        case "exp": if (args.length === 1) result = Math.exp(value); break;
        case "floor": if (args.length === 1) result = Math.floor(value); break;
        case "ln": if (args.length === 1 && value > 0) result = Math.log(value); break;
        case "log": if (args.length === 1 && value > 0) result = Math.log10(value); break;
        case "sin": if (args.length === 1) result = Math.sin(value * Math.PI / 180); break;
        case "sqrt": if (args.length === 1 && value >= 0) result = Math.sqrt(value); break;
        case "tan": if (args.length === 1) result = Math.tan(value * Math.PI / 180); break;
        case "atan2": if (args.length === 2) result = Math.atan2(numericArgs[0], numericArgs[1]) * 180 / Math.PI; break;
      }
      return result !== undefined && Number.isFinite(result) ? result : undefined;
    }
    return Object.hasOwn(numericNames, name) ? numericNames[name] : undefined;
  };
  const unary = (): ExpressionValue | undefined => {
    if (peek() === "!") { take(); const value = unary(); return value === undefined ? undefined : !truthy(value); }
    if (peek() === "-") { take(); const value = unary(); return typeof value === "number" ? -value : undefined; }
    if (peek() === "+") { take(); const value = unary(); return typeof value === "number" ? value : undefined; }
    return primary();
  };
  const multiply = (): ExpressionValue | undefined => {
    let left = unary();
    while (peek() === "*" || peek() === "/" || peek() === "%") {
      const op = take(); const right = unary();
      if (typeof left !== "number" || typeof right !== "number" || ((op === "/" || op === "%") && right === 0)) return undefined;
      left = op === "*" ? left * right : op === "/" ? left / right : left % right;
      if (!Number.isFinite(left)) return undefined;
    }
    return left;
  };
  const add = (): ExpressionValue | undefined => {
    let left = multiply();
    while (peek() === "+" || peek() === "-") {
      const op = take(); const right = multiply();
      if (typeof left !== "number" || typeof right !== "number") return undefined;
      left = op === "+" ? left + right : left - right;
    }
    return left;
  };
  const compare = (): ExpressionValue | undefined => {
    let left = add();
    while (["=", "==", "!=", ">", "<", ">=", "<="].includes(peek() ?? "")) {
      const op = take(); const right = add();
      if (left === undefined || right === undefined) return undefined;
      switch (op) {
        case "=": case "==": left = left === right; break;
        case "!=": left = left !== right; break;
        case ">": if (typeof left !== "number" || typeof right !== "number") return undefined; left = left > right; break;
        case "<": if (typeof left !== "number" || typeof right !== "number") return undefined; left = left < right; break;
        case ">=": if (typeof left !== "number" || typeof right !== "number") return undefined; left = left >= right; break;
        case "<=": if (typeof left !== "number" || typeof right !== "number") return undefined; left = left <= right; break;
      }
    }
    return left;
  };
  const logicalAnd = (): ExpressionValue | undefined => {
    let left = compare();
    while (peek() === "&&") {
      take(); const right = compare();
      if (left === undefined || right === undefined) return undefined;
      left = truthy(left) && truthy(right);
    }
    return left;
  };
  const logicalOr = (): ExpressionValue | undefined => {
    let left = logicalAnd();
    while (peek() === "||") {
      take(); const right = logicalAnd();
      if (left === undefined || right === undefined) return undefined;
      left = truthy(left) || truthy(right);
    }
    return left;
  };
  const result = logicalOr();
  return cursor === tokens.length ? result : undefined;
}
function resolveNumber(source: string, context: CnsRuntimeContext): number | undefined {
  const result = evaluateExpression(source, context);
  return typeof result === "number" && Number.isFinite(result) ? result : undefined;
}
function evaluateTrigger(expression: string, context: CnsRuntimeContext): boolean | undefined {
  const commandMatch = expression.match(/^\s*command\s*=\s*[\"']?([^\"']+?)[\"']?\s*$/i);
  if (commandMatch) return (context.command ?? '').toLowerCase() === commandMatch[1].trim().toLowerCase();
  const elemMatch = expression.match(/^\s*animelem\s*=\s*(-?\d+)\s*(?:,\s*(>=|<=|==|=|>|<)\s*(-?\d+)\s*)?$/i);
  if (elemMatch) {
    const requested = Number(elemMatch[1]);
    const count = context.animationElementStarts?.length ?? 0;
    const element = requested < 0 ? count + requested + 1 : requested;
    if (context.animationElement === undefined) return undefined;
    if (element < 1 || element !== context.animationElement) return false;
    if (!elemMatch[2]) return true;
    const start = context.animationElementStarts?.[element - 1];
    if (start === undefined || !Number.isFinite(start)) return undefined;
    const elapsed = (context.animationTime ?? 0) - start;
    const target = Number(elemMatch[3]);
    switch (elemMatch[2]) {
      case "=": case "==": return elapsed === target;
      case ">": return elapsed > target;
      case "<": return elapsed < target;
      case ">=": return elapsed >= target;
      case "<=": return elapsed <= target;
    }
  }
  const result = evaluateExpression(expression, context);
  return result === undefined ? undefined : typeof result === "boolean" ? result : result !== 0;
}
function numberField(controller: CnsController, key: string, context: CnsRuntimeContext): number | undefined {
  const raw = controller.fields[key];
  return raw === undefined ? undefined : resolveNumber(raw, context);
}
function triggersPass(controller: CnsController, context: CnsRuntimeContext, unsupported: string[]): boolean {
  const all = controller.triggerAll.map(expression => evaluateTrigger(expression, context));
  const any = controller.triggerAny.map(expression => evaluateTrigger(expression, context));
  for (const [index, result] of [...all, ...any].entries()) {
    if (result === undefined) unsupported.push("Trigger não suportado: " + [...controller.triggerAll, ...controller.triggerAny][index]);
  }
  if (all.some(result => result === false)) return false;
  if (all.some(result => result === undefined)) return false;
  if (!any.length) return true;
  return any.some(result => result === true);
}

/** Executes a deliberately small, deterministic CNS controller subset. */
export class CnsRuntime {
  private stateMap = new Map<number, CnsState>();
  private constants: Record<string, string> = {};
  constructor(documents: CnsDocument[]) {
    for (const document of documents) {
      Object.assign(this.constants, document.constants);
      for (const state of document.states) this.stateMap.set(state.number, state);
    }
  }
  hasState(number: number): boolean { return this.stateMap.has(number); }
  getStateNumbers(): number[] { return [...this.stateMap.keys()].sort((a, b) => a - b); }
  start(context: CnsRuntimeContext, stateNo: number): CnsRuntimeStep {
    const state = this.stateMap.get(stateNo);
    if (!state) return { context, events: [], unsupported: ["Estado CNS não encontrado: " + stateNo] };
    const next = { ...context, constants: { ...this.constants, ...(context.constants ?? {}) }, stateNo, stateTime: 0,
      ...(state.animation === undefined ? {} : { animation: state.animation }),
      ...(state.control === undefined ? {} : { control: state.control }),
      stateType: state.type?.toUpperCase() ?? context.stateType ?? "S",
      moveType: state.moveType?.toUpperCase() ?? context.moveType ?? "I",
      ...(state.velocity ? { velocityX: state.velocity[0], velocityY: state.velocity[1] } : {}) };
    const events: CnsRuntimeEvent[] = [{ type: "state-change", value: stateNo }];
    if (state.animation !== undefined) events.push({ type: "animation-change", value: state.animation });
    if (state.velocity) events.push({ type: "velocity", value: state.velocity });
    return { context: next, events, unsupported: [] };
  }
  tick(context: CnsRuntimeContext): CnsRuntimeStep {
    const state = this.stateMap.get(context.stateNo);
    const globalState = this.stateMap.get(-1);
    if (!state && !globalState) return { context, events: [], unsupported: ["Estado CNS não encontrado: " + context.stateNo] };
    const next = { ...context, constants: { ...this.constants, ...(context.constants ?? {}) } };
    const events: CnsRuntimeEvent[] = [];
    const unsupported: string[] = [];
    let stateChanged = false;
    // State -1 is processed globally and may also be the active state in
    // malformed/imported data. Never execute the same controller list twice.
    const processingStates = globalState && state === globalState
      ? [globalState]
      : [globalState, state].filter((item): item is CnsState => Boolean(item));
    for (const processingState of processingStates) {
    for (const controller of processingState.controllers) {
      if (!triggersPass(controller, next, unsupported)) continue;
      const fields = controller.fields;
      const value = numberField(controller, "value", next);
      switch (controller.type) {
        case "changestate": case "selfstate":
          if (value !== undefined && this.stateMap.has(value)) {
            const target = this.stateMap.get(value)!;
            next.stateNo = value; next.stateTime = 0; stateChanged = true;
            next.stateType = target.type?.toUpperCase() ?? next.stateType ?? "S";
            next.moveType = target.moveType?.toUpperCase() ?? next.moveType ?? "I";
            if (target.animation !== undefined) { next.animation = target.animation; events.push({ type: "animation-change", value: target.animation }); }
            if (target.control !== undefined) { next.control = target.control; events.push({ type: "control", value: target.control }); }
            const requestedControl = fields.ctrl === undefined ? undefined : numberField(controller, "ctrl", next);
            if (requestedControl === 0 || requestedControl === 1) { next.control = requestedControl === 1; events.push({ type: "control", value: next.control }); }
            else if (fields.ctrl !== undefined) unsupported.push("ChangeState com ctrl inválido.");
            if (target.velocity) { next.velocityX = target.velocity[0]; next.velocityY = target.velocity[1]; events.push({ type: "velocity", value: target.velocity }); }
            events.push({ type: "state-change", value });
          } else unsupported.push("ChangeState com destino inválido ou ausente.");
          break;
        case "changeanim": {
          const element = fields.elem === undefined ? undefined : numberField(controller, "elem", next);
          if (value === undefined) {
            unsupported.push("ChangeAnim sem value numérico.");
          } else if (fields.elem !== undefined && (element === undefined || !Number.isInteger(element) || element < 1)) {
            unsupported.push("ChangeAnim com elem inválido; esperado índice inteiro a partir de 1.");
          } else {
            next.animation = value;
            events.push({ type: "animation-change", value: element === undefined ? value : { action: value, elem: element } });
          }
          break;
        }
        case "veladd": {
          const x = numberField(controller, "x", next);
          const y = numberField(controller, "y", next);
          if (x !== undefined) next.velocityX += x;
          if (y !== undefined) next.velocityY += y;
          if (x !== undefined || y !== undefined) events.push({ type: "velocity", value: [next.velocityX, next.velocityY] });
          else unsupported.push("VelAdd sem x/y numéricos.");
          break;
        }
        case "velset": {
          const x = numberField(controller, "x", next);
          const y = numberField(controller, "y", next);
          if (x !== undefined) next.velocityX = x;
          if (y !== undefined) next.velocityY = y;
          if (x !== undefined || y !== undefined) events.push({ type: "velocity", value: [next.velocityX, next.velocityY] });
          else unsupported.push("VelSet sem x/y numéricos.");
          break;
        }
        case "velmul": {
          const x = fields.x === undefined ? 1 : numberField(controller, "x", next);
          const y = fields.y === undefined ? 1 : numberField(controller, "y", next);
          if (x !== undefined && y !== undefined) {
            next.velocityX *= x;
            next.velocityY *= y;
            if (!Number.isFinite(next.velocityX) || !Number.isFinite(next.velocityY)) {
              unsupported.push("VelMul produziu velocidade inválida.");
              next.velocityX = Number.isFinite(next.velocityX) ? next.velocityX : 0;
              next.velocityY = Number.isFinite(next.velocityY) ? next.velocityY : 0;
            }
            events.push({ type: "velocity", value: [next.velocityX, next.velocityY] });
          } else unsupported.push("VelMul contém fator x/y inválido.");
          break;
        }
        case "hitvelset": {
          const xRaw = fields.x === undefined ? 1 : numberField(controller, "x", next);
          const yRaw = fields.y === undefined ? 1 : numberField(controller, "y", next);
          if (xRaw === undefined || yRaw === undefined) {
            unsupported.push("HitVelSet com x/y inválidos.");
            break;
          }
          if (xRaw !== 0 && next.hitVelocityX !== undefined) next.velocityX = next.hitVelocityX;
          if (yRaw !== 0 && next.hitVelocityY !== undefined) next.velocityY = next.hitVelocityY;
          if (xRaw !== 0 || yRaw !== 0) events.push({ type: "velocity", value: [next.velocityX, next.velocityY] });
          break;
        }
        case "posadd": {
          const x = numberField(controller, "x", next);
          const y = numberField(controller, "y", next);
          if (x !== undefined) next.x += x;
          if (y !== undefined) next.y += y;
          if (x !== undefined || y !== undefined) events.push({ type: "position", value: [next.x, next.y] });
          else unsupported.push("PosAdd sem x/y numéricos.");
          break;
        }
        case "posset": {
          const x = numberField(controller, "x", next);
          const y = numberField(controller, "y", next);
          if (x !== undefined) next.x = x;
          if (y !== undefined) next.y = y;
          if (x !== undefined || y !== undefined) events.push({ type: "position", value: [next.x, next.y] });
          else unsupported.push("PosSet sem x/y numéricos.");
          break;
        }
        case "lifeset": {
          if (value !== undefined) { next.life = Math.max(0, value); events.push({ type: "life", value: next.life }); }
          else unsupported.push("LifeSet sem value numérico.");
          break;
        }
        case "powerset":
          if (value !== undefined) { next.power = Math.max(0, Math.min(3000, value)); events.push({ type: "power", value: next.power }); }
          else unsupported.push("PowerSet sem value numérico.");
          break;
        case "lifeadd": {
          const amount = value ?? numberField(controller, "value", next);
          if (amount !== undefined) { next.life = Math.max(0, next.life + amount); events.push({ type: "life", value: next.life }); }
          else unsupported.push("LifeAdd sem value numérico.");
          break;
        }
        case "poweradd":
          if (value !== undefined) { next.power = Math.max(0, Math.min(3000, next.power + value)); events.push({ type: "power", value: next.power }); }
          else unsupported.push("PowerAdd sem value numérico.");
          break;
        case "varset": case "varadd": case "fvarset": case "fvaradd":
        case "sysvarset": case "sysvaradd": case "sysfvarset": case "sysfvaradd": {
          const index = numberField(controller, "v", next);
          const amount = numberField(controller, "value", next);
          const system = controller.type.startsWith("sys");
          const floating = controller.type.includes("fvar");
          const maxIndex = system ? 4 : 59;
          if (index === undefined || amount === undefined || !Number.isInteger(index) || index < 0 || index > maxIndex) {
            unsupported.push(controllerDisplayName(controller.type) + " com índice/value inválido.");
            break;
          }
          const source = system
            ? (floating ? next.sysfvars : next.sysvars)
            : (floating ? next.fvars : next.vars);
          const values = [...(source ?? [])];
          const previous = values[index] ?? 0;
          const result = controller.type.endsWith("add") ? previous + amount : amount;
          if (!Number.isFinite(previous) || !Number.isFinite(result)) {
            unsupported.push(controllerDisplayName(controller.type) + " produziu valor inválido.");
            break;
          }
          values[index] = result;
          if (system && floating) {
            next.sysfvars = values;
            events.push({ type: "sysfvariable", value: [index, values[index]] });
          } else if (system) {
            next.sysvars = values;
            events.push({ type: "sysvariable", value: [index, values[index]] });
          } else if (floating) {
            next.fvars = values;
            events.push({ type: "fvariable", value: [index, values[index]] });
          } else {
            next.vars = values;
            events.push({ type: "variable", value: [index, values[index]] });
          }
          break;
        }
        case "targetlifeadd": {
          if (fields.id !== undefined) {
            unsupported.push("TargetLifeAdd com ID não suportado pelo modelo de alvo único.");
            break;
          }
          if ((next.targetCount ?? 0) < 1 || next.targetLife === undefined) {
            unsupported.push("TargetLifeAdd sem alvo confirmado.");
            break;
          }
          const amount = value;
          const kill = fields.kill === undefined ? 1 : numberField(controller, "kill", next);
          const absolute = fields.absolute === undefined ? 0 : numberField(controller, "absolute", next);
          if (amount === undefined || (kill !== 0 && kill !== 1) || (absolute !== 0 && absolute !== 1)) {
            unsupported.push("TargetLifeAdd requer value numérico e kill/absolute iguais a 0 ou 1.");
            break;
          }
          const requestedLife = absolute === 1 ? amount : next.targetLife + amount;
          const targetLife = Math.max(kill === 1 ? 0 : 1, requestedLife);
          if (!Number.isFinite(targetLife)) {
            unsupported.push("TargetLifeAdd produziu vida inválida.");
            break;
          }
          next.targetLife = targetLife;
          events.push({ type: "target-life", value: { life: targetLife } });
          break;
        }
        case "targetstate": {
          if (fields.id !== undefined) {
            unsupported.push("TargetState com ID não suportado pelo modelo de alvo único.");
            break;
          }
          if ((next.targetCount ?? 0) < 1) {
            unsupported.push("TargetState sem alvo confirmado.");
            break;
          }
          const stateNo = value;
          const ctrl = fields.ctrl === undefined ? undefined : numberField(controller, "ctrl", next);
          if (stateNo === undefined || !Number.isInteger(stateNo) || (ctrl !== undefined && ctrl !== 0 && ctrl !== 1)) {
            unsupported.push("TargetState requer value inteiro e ctrl opcional igual a 0 ou 1.");
            break;
          }
          next.targetStateNo = stateNo;
          events.push({ type: "target-state", value: { stateNo, ...(ctrl === undefined ? {} : { control: ctrl }) } });
          break;
        }
        case "hitdef":
          events.push({ type: "hitdef", value: { ...fields } });
          break;
        case "hitoverride": {
          const attribute = fields.attr?.trim();
          const stateNo = numberField(controller, "stateno", next);
          const duration = numberField(controller, "time", next) ?? 1;
          const slot = fields.slot === undefined ? 0 : numberField(controller, "slot", next);
          if (!attribute || !hitAttributeMatches(attribute, attribute)) {
            unsupported.push("HitOverride requer attr válido.");
            break;
          }
          if (stateNo === undefined || !this.stateMap.has(stateNo)) {
            unsupported.push("HitOverride requer attr e stateno existente.");
            break;
          }
          if (!Number.isFinite(duration) || duration < 0) {
            unsupported.push("HitOverride com duração inválida.");
            break;
          }
          if (slot === undefined || !Number.isInteger(slot) || slot < 0 || slot > 3) {
            unsupported.push("HitOverride com slot inválido (0-3).");
            break;
          }
          events.push({ type: "hit-override", value: { attr: attribute, stateno: String(stateNo), time: String(duration), slot: String(slot) } });
          break;
        }
        case "hitby":
        case "nothitby": {
          const filter = fields.value?.trim();
          const duration = numberField(controller, "time", next) ?? 1;
          if (!filter || !hitAttributeMatches(filter, filter)) {
            unsupported.push(controllerDisplayName(controller.type) + " com value de atributo inválido.");
            break;
          }
          if (!Number.isFinite(duration) || duration < 0) {
            unsupported.push(controllerDisplayName(controller.type) + " com duração inválida.");
            break;
          }
          if (controller.type === "hitby") next.hitBy = filter;
          else next.notHitBy = filter;
          events.push({ type: "hit-filter", value: { kind: controller.type, value: filter, time: String(duration) } });
          break;
        }
        case "turn": {
          next.facing = (next.facing ?? 1) * -1;
          events.push({ type: "facing", value: next.facing });
          break;
        }
        case "playerpush": {
          const enabled = fields.value === undefined ? true : numberField(controller, "value", next);
          if (typeof enabled === "boolean" || enabled === 0 || enabled === 1) {
            next.playerPush = enabled === true || enabled === 1;
            events.push({ type: "player-push", value: next.playerPush });
          } else unsupported.push("PlayerPush com value inválido.");
          break;
        }
        case "ctrlset": {
          const ctrlValue = value;
          if (ctrlValue === 0 || ctrlValue === 1) {
            next.control = ctrlValue === 1;
            events.push({ type: "control", value: next.control });
          } else unsupported.push("CtrlSet com value inválido (esperado 0 ou 1).");
          break;
        }
        default:
          unsupported.push("Controller ainda não executado: " + controller.type);
      }
      if (next.stateNo !== context.stateNo) break;
    }
    if (stateChanged) break;
    }
    next.command = undefined;
    if (!stateChanged) next.stateTime++;
    return { context: next, events, unsupported: [...new Set(unsupported)] };
  }
}
