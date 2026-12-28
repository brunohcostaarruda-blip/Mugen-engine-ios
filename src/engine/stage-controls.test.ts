import { describe, expect, it } from "vitest";
import { evaluateStageBackgroundControl } from "./stage-controls";
import { parseStageDef } from "./stage-def";
import type { StageDefinition } from "./stage-def";

const layer = { section: "BG 0", type: "normal", ctrlId: 2, raw: {} };
const base: StageDefinition = {
  name: "Test", author: "Test", camera: {}, playerInfo: {}, stageInfo: {},
  backgrounds: [layer], controllers: [], diagnostics: []
};
describe("stage BGCtrl evaluation", () => {
  it("applies VelSet and PosAdd for the matching ctrlid", () => {
    const definition: StageDefinition = { ...base, controllers: [
      { section: "BGCtrl 0", values: { type: "VelSet", ctrlid: "2", x: "1.5", y: "-0.5" } },
      { section: "BGCtrl 1", values: { type: "PosAdd", ctrlid: "2", x: "4", y: "3" } },
      { section: "BGCtrl 2", values: { type: "PosAdd", ctrlid: "9", x: "100", y: "100" } }
    ] };
    expect(evaluateStageBackgroundControl(definition, layer, 10)).toEqual({ x: 19, y: -2, visible: true });
  });
  it("honors controller time ranges and sine movement", () => {
    const definition: StageDefinition = { ...base, controllers: [
      { section: "BGCtrl 0", values: { type: "VelAdd", ctrlid: "2", time: "5,8", x: "2", y: "0" } },
      { section: "BGCtrl 1", values: { type: "SinY", ctrlid: "2", value: "10,20,0" } }
    ] };
    expect(evaluateStageBackgroundControl(definition, layer, 4).x).toBe(0);
    expect(evaluateStageBackgroundControl(definition, layer, 6).x).toBe(4);
    expect(evaluateStageBackgroundControl(definition, layer, 12).x).toBe(8);
    expect(evaluateStageBackgroundControl(definition, layer, 5).y).toBeCloseTo(10);
  });
  it("supports visibility switches", () => {
    const definition: StageDefinition = { ...base, controllers: [
      { section: "BGCtrl 0", values: { type: "Visible", ctrlid: "2", value: "0", time: "0,4" } }
    ] };
    expect(evaluateStageBackgroundControl(definition, layer, 2).visible).toBe(false);
    expect(evaluateStageBackgroundControl(definition, layer, 5).visible).toBe(true);
  });
  it("parses BG layer ctrlid and controller sections from DEF", () => {
    const stage = parseStageDef(`
[Info]
name = Test Stage
author = Engine
[BGdef]
spr = stage.sff
[BG 0]
type = normal
spriteno = 0, 1
ctrlid = 4
[BGCtrlDef]
looptime = 240
[BGCtrl 0]
type = SinX
ctrlid = 4
time = 0, -1
value = 8, 60, 0
`);
    expect(stage.bgCtrlLoopTime).toBe(240);
    expect(stage.backgrounds[0].ctrlId).toBe(4);
    expect(stage.controllers[0].values.type).toBe("SinX");
    expect(stage.controllers[0].values.time).toBe("0, -1");
  });

  it("restarts controller timing at BGCtrlDef looptime", () => {
    const definition = { ...base, bgCtrlLoopTime: 60, controllers: [
      { section: "BGCtrl 0", values: { type: "VelSet", ctrlid: "2", x: "1", y: "0", time: "0,-1" } }
    ] };
    expect(evaluateStageBackgroundControl(definition, layer, 10).x).toBe(10);
    expect(evaluateStageBackgroundControl(definition, layer, 70).x).toBe(10);
  });

  it("parses per-layer scale and alpha coefficients", () => {
    const stage = parseStageDef(`
[Info]
name = Scale Test
[BGdef]
spr = stage.sff
[BG 0]
type = normal
spriteno = 0, 0
xscale = 1.5
yscale = 2
trans = addalpha
alpha = 96, 180
`);
    expect(stage.backgrounds[0].scale).toEqual([1.5, 2]);
    expect(stage.backgrounds[0].alpha).toEqual([96, 180]);
  });

  it("reuses a controller result for layers sharing the same ID and frame", () => {
    const definition: StageDefinition = { ...base, controllers: [
      { section: "BGCtrl 0", values: { type: "VelSet", ctrlid: "2", x: "2", y: "1", time: "0,-1" } }
    ] };
    const first = evaluateStageBackgroundControl(definition, layer, 12);
    const second = evaluateStageBackgroundControl(definition, { ...layer, section: "BG 1" }, 12);
    expect(second).toBe(first);
    expect(first).toEqual({ x: 24, y: 12, visible: true });
  });

  it("returns a neutral offset when a layer references an unknown controller ID", () => {
    expect(evaluateStageBackgroundControl(base, { ...layer, ctrlId: 999 }, 40)).toEqual({ x: 0, y: 0, visible: true });
  });

});
