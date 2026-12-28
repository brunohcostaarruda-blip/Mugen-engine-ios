import { describe, expect, it, vi } from "vitest";
import { drawStageBackground } from "./stage-render";
import type { StageDefinition } from "./stage-def";
import type { AirAnimation } from "./air";

const definition: StageDefinition = {
  name: "Test", author: "Test", camera: {}, playerInfo: {}, stageInfo: {},
  backgrounds: [
    { section: "BG 0", type: "normal", sprite: [0, 0], start: [10, 20], delta: [0.5, 1], raw: {} },
    { section: "BG 1", type: "normal", sprite: [1, 0], start: [0, 0], tile: [1, 0], raw: {} },
    { section: "BG 2", type: "anim", sprite: [2, 0], raw: {} }
  ], controllers: [], diagnostics: []
};

describe("stage background renderer", () => {
  it("draws static layers and skips animated layers not yet supported", () => {
    const ctx = { save: vi.fn(), restore: vi.fn(), drawImage: vi.fn(), globalCompositeOperation: "source-over" } as unknown as CanvasRenderingContext2D;
    const sprite = { canvas: { width: 100, height: 50 } as HTMLCanvasElement, axisX: 0, axisY: 0 };
    const count = drawStageBackground(ctx, definition, new Map([["0,0", sprite], ["1,0", sprite]]), 300, 200);
    expect(count).toBeGreaterThan(2);
    expect(ctx.drawImage).toHaveBeenCalled();
  });
  it("applies parallax and camera offsets to layer positions", () => {
    const ctx = { save: vi.fn(), restore: vi.fn(), drawImage: vi.fn(), globalCompositeOperation: "source-over" } as unknown as CanvasRenderingContext2D;
    const sprite = { canvas: { width: 100, height: 50 } as HTMLCanvasElement, axisX: 0, axisY: 0 };
    drawStageBackground(ctx, { ...definition, backgrounds: [definition.backgrounds[0]] }, new Map([["0,0", sprite]]), 900, 420, { cameraX: 100, cameraY: 0 });
    expect(ctx.drawImage).toHaveBeenCalledWith(sprite.canvas, -40, 20, 100, 50);
  });
  it("renders animated BG frames and respects LoopStart", () => {
    const ctx = { save: vi.fn(), restore: vi.fn(), drawImage: vi.fn(), translate: vi.fn(), scale: vi.fn(), globalCompositeOperation: "source-over" } as unknown as CanvasRenderingContext2D;
    const canvasA = { width: 20, height: 20 } as HTMLCanvasElement;
    const canvasB = { width: 20, height: 20 } as HTMLCanvasElement;
    const animation: AirAnimation = {
      action: 7, loopStart: 1,
      frames: [
        { group: 1, image: 0, x: 0, y: 0, duration: 2, flipH: false, flipV: false, clsn1: [], clsn2: [] },
        { group: 1, image: 1, x: 4, y: 0, duration: 1, flipH: true, flipV: false, clsn1: [], clsn2: [] }
      ]
    };
    const stage: StageDefinition = { ...definition, backgrounds: [{ section: "BG anim", type: "anim", action: 7, raw: {} }] };
    const sprites = new Map([
      ["1,0", { canvas: canvasA, axisX: 0, axisY: 0 }],
      ["1,1", { canvas: canvasB, axisX: 0, axisY: 0 }]
    ]);
    drawStageBackground(ctx, stage, sprites, 200, 100, { frame: 0, animations: new Map([[7, animation]]) });
    expect(ctx.drawImage).toHaveBeenLastCalledWith(canvasA, 0, 0, 20, 20);
    drawStageBackground(ctx, stage, sprites, 200, 100, { frame: 2, animations: new Map([[7, animation]]) });
    expect(ctx.drawImage).toHaveBeenLastCalledWith(canvasB, -10, -10, 20, 20);
    expect(ctx.scale).toHaveBeenCalledWith(-1, 1);
  });

  it("scales layer output and applies additive alpha blending", () => {
    const ctx = { save: vi.fn(), restore: vi.fn(), drawImage: vi.fn(), globalCompositeOperation: "source-over", globalAlpha: 1 } as unknown as CanvasRenderingContext2D;
    const sprite = { canvas: { width: 40, height: 20 } as HTMLCanvasElement, axisX: 0, axisY: 0 };
    const scaled: StageDefinition = { ...definition, backgrounds: [{
      section: "BG 3", type: "normal", sprite: [3, 0], scale: [2, 1.5], trans: "addalpha", alpha: [128, 255], raw: {}
    }] };
    drawStageBackground(ctx, scaled, new Map([["3,0", sprite]]), 320, 200);
    expect(ctx.drawImage).toHaveBeenCalledWith(sprite.canvas, 0, 0, 80, 30);
    expect(ctx.globalCompositeOperation).toBe("lighter");
    expect(ctx.globalAlpha).toBeCloseTo(128 / 255);
  });

});
