import type { StageDefinition } from "./stage-def";
import type { AirAnimation } from "./air";
import { evaluateStageBackgroundControl } from "./stage-controls";

export type StageSprite = { canvas: HTMLCanvasElement; axisX: number; axisY: number };
export type StageRenderOptions = {
  cameraX?: number;
  cameraY?: number;
  frame?: number;
  animations?: ReadonlyMap<number, AirAnimation>;
};

function animationFrame(animation: AirAnimation, frame: number) {
  const frames = animation.frames;
  if (!frames.length) return undefined;
  const loopIndex = animation.loopStart >= 0 && animation.loopStart < frames.length ? animation.loopStart : 0;
  let prefixDuration = 0;
  let loopDuration = 0;
  for (let index = 0; index < frames.length; index++) {
    const duration = Math.max(1, frames[index].duration);
    if (index < loopIndex) prefixDuration += duration;
    else loopDuration += duration;
  }
  let tick = Math.max(0, Math.floor(frame));
  if (tick >= prefixDuration && loopDuration > 0) tick = prefixDuration + (tick - prefixDuration) % loopDuration;
  for (let index = 0; index < frames.length; index++) {
    const duration = Math.max(1, frames[index].duration);
    if (tick < duration) return frames[index];
    tick -= duration;
  }
  return frames[frames.length - 1];
}

/** Draw static and AIR-animated stage background layers with parallax and tiling. */
export function drawStageBackground(
  ctx: CanvasRenderingContext2D,
  definition: StageDefinition,
  sprites: ReadonlyMap<string, StageSprite>,
  width: number,
  height: number,
  options: StageRenderOptions = {}
): number {
  let drawn = 0;
  const cameraX = options.cameraX ?? 0;
  const cameraY = options.cameraY ?? 0;
  const frame = Math.max(0, Math.floor(options.frame ?? 0));
  for (const layer of definition.backgrounds) {
    const animated = layer.type === "anim";
    const animation = animated && layer.action !== undefined ? options.animations?.get(layer.action) : undefined;
    const airFrame = animation ? animationFrame(animation, frame) : undefined;
    const spriteKey = airFrame ? airFrame.group + "," + airFrame.image
      : layer.sprite ? layer.sprite[0] + "," + layer.sprite[1] : undefined;
    if (!spriteKey || (animated && !airFrame)) continue;
    const sprite = sprites.get(spriteKey);
    if (!sprite) continue;
    const control = evaluateStageBackgroundControl(definition, layer, frame);
    if (!control.visible) continue;
    const startX = (layer.start?.[0] ?? 0) + (airFrame?.x ?? 0) * (layer.scale?.[0] ?? 1) + control.x;
    const startY = (layer.start?.[1] ?? 0) + (airFrame?.y ?? 0) * (layer.scale?.[1] ?? 1) + control.y;
    const deltaX = layer.delta?.[0] ?? 1;
    const deltaY = layer.delta?.[1] ?? 1;
    const velocityX = layer.velocity?.[0] ?? 0;
    const velocityY = layer.velocity?.[1] ?? 0;
    const x = startX - cameraX * deltaX + velocityX * frame;
    const y = startY - cameraY * deltaY + velocityY * frame;
    const tileX = layer.tile?.[0] ?? 0;
    const tileY = layer.tile?.[1] ?? 0;
    const scaleX = layer.scale?.[0] ?? 1;
    const scaleY = layer.scale?.[1] ?? 1;
    const stepX = Math.max(1, sprite.canvas.width * scaleX);
    const stepY = Math.max(1, sprite.canvas.height * scaleY);
    const repetitionsX = tileX === 0 ? 1 : Math.min(64, Math.ceil(width / stepX) + 2);
    const repetitionsY = tileY === 0 ? 1 : Math.min(32, Math.ceil(height / stepY) + 2);
    const baseX = tileX === 0 ? x : ((x % stepX) + stepX) % stepX - stepX;
    const baseY = tileY === 0 ? y : ((y % stepY) + stepY) % stepY - stepY;
    ctx.save();
    const blend = layer.trans?.toLowerCase().trim() ?? "";
    if (blend.startsWith("add")) ctx.globalCompositeOperation = "lighter";
    else if (blend.startsWith("sub")) ctx.globalCompositeOperation = "multiply";
    if (blend.startsWith("addalpha")) ctx.globalAlpha = Math.max(0, Math.min(1, (layer.alpha?.[0] ?? 255) / 255));
    else if (blend === "add1") ctx.globalAlpha = Math.max(0, Math.min(1, (layer.alpha?.[0] ?? 255) / 255));
    for (let ix = 0; ix < repetitionsX; ix++) {
      for (let iy = 0; iy < repetitionsY; iy++) {
        const drawX = baseX + (tileX === 0 ? 0 : ix * stepX) - sprite.axisX * scaleX;
        const drawY = baseY + (tileY === 0 ? 0 : iy * stepY) - sprite.axisY * scaleY;
        if (drawX > width || drawY > height || drawX + stepX < 0 || drawY + stepY < 0) continue;
        ctx.save();
        if (airFrame?.flipH || airFrame?.flipV) {
          const centerX = drawX + stepX / 2;
          const centerY = drawY + stepY / 2;
          ctx.translate(centerX, centerY);
          ctx.scale(airFrame.flipH ? -1 : 1, airFrame.flipV ? -1 : 1);
          ctx.drawImage(sprite.canvas, -stepX / 2, -stepY / 2, stepX, stepY);
        } else ctx.drawImage(sprite.canvas, drawX, drawY, stepX, stepY);
        ctx.restore();
        drawn++;
      }
    }
    ctx.restore();
  }
  return drawn;
}
