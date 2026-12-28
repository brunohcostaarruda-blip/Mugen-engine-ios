import type { StageBackground, StageDefinition } from "./stage-def";

export type StageControlOffset = { x: number; y: number; visible: boolean };
type StageControlCache = {
  controllersById: Map<number, StageDefinition["controllers"]>;
  lastResultById: Map<number, { frame: number; result: StageControlOffset }>;
};
const stageControlCaches = new WeakMap<StageDefinition, StageControlCache>();
function cacheFor(definition: StageDefinition): StageControlCache {
  let cache = stageControlCaches.get(definition);
  if (!cache) {
    const controllersById = new Map<number, StageDefinition["controllers"]>();
    for (const controller of definition.controllers) {
      const id = Number(controller.values.ctrlid ?? 0);
      const group = controllersById.get(id) ?? [];
      group.push(controller);
      controllersById.set(id, group);
    }
    cache = { controllersById, lastResultById: new Map() };
    stageControlCaches.set(definition, cache);
  }
  return cache;
}
function numbers(value: string | undefined): number[] {
  if (!value) return [];
  return value.split(",").map(part => Number(part.trim())).filter(Number.isFinite);
}
function controllerOffset(controllers: StageDefinition["controllers"], frame: number): StageControlOffset {
  let x = 0;
  let y = 0;
  let visible = true;
  for (const controller of controllers) {
    const values = controller.values;
    const range = numbers(values.time);
    const start = range[0] ?? 0;
    const end = range[1] ?? -1;
    if (frame < start) continue;
    const type = (values.type ?? "").toLowerCase();
    const vx = Number(values.x ?? 0);
    const vy = Number(values.y ?? 0);
    const axis = numbers(values.value);
    if (type === "veladd") {
      const elapsedFrames = end < 0 ? frame - start + 1 : Math.min(frame - start + 1, Math.max(0, end - start + 1));
      x += vx * elapsedFrames;
      y += vy * elapsedFrames;
      continue;
    }
    if (end >= 0 && frame > end) continue;
    if (type === "velset") {
      const elapsedFrames = frame - start;
      x += vx * elapsedFrames;
      y += vy * elapsedFrames;
    } else if (type === "posset") {
      x = vx;
      y = vy;
    } else if (type === "posadd" && frame >= start) {
      x += vx;
      y += vy;
    } else if (type === "sinx" || type === "siny") {
      const amplitude = axis[0] ?? 0;
      const period = Math.max(1, Math.abs(axis[1] ?? 1));
      const phase = axis[2] ?? 0;
      const wave = amplitude * Math.sin((2 * Math.PI * (frame - start) / period) + phase * Math.PI / 180);
      if (type === "sinx") x += wave;
      else y += wave;
    } else if (type === "visible") {
      visible = Number(values.value ?? 1) !== 0;
    }
  }
  return { x, y, visible };
}

/** Evaluates the supported subset of MUGEN BGCtrl directives for one background ID. */
export function evaluateStageBackgroundControl(
  definition: StageDefinition,
  layer: StageBackground,
  frame: number
): StageControlOffset {
  if (layer.ctrlId === undefined) return { x: 0, y: 0, visible: true };
  const safeFrame = Math.max(0, Math.floor(frame));
  const loopTime = definition.bgCtrlLoopTime;
  const localFrame = loopTime && loopTime > 0 ? safeFrame % loopTime : safeFrame;
  const cache = cacheFor(definition);
  const previous = cache.lastResultById.get(layer.ctrlId);
  if (previous?.frame === localFrame) return previous.result;
  const result = controllerOffset(cache.controllersById.get(layer.ctrlId) ?? [], localFrame);
  cache.lastResultById.set(layer.ctrlId, { frame: localFrame, result });
  return result;
}
