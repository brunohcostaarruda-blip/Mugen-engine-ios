export type CameraInput = {
  p1X: number;
  p2X: number;
  p1Y: number;
  p2Y: number;
  width: number;
  height: number;
  shakeFrame?: number;
  shakeStrength?: number;
  bounds?: { left?: number; right?: number; high?: number; low?: number };
};

export type CameraPose = { centerX: number; centerY: number; zoom: number; shakeX: number; shakeY: number };

/** Computes a bounded camera target for a fixed-size 2D fighting arena. */
export function computeCameraPose(input: CameraInput): CameraPose {
  const width = Math.max(1, input.width);
  const height = Math.max(1, input.height);
  const midpointX = (input.p1X + input.p2X) / 2;
  const midpointY = (input.p1Y + input.p2Y) / 2;
  const separation = Math.abs(input.p1X - input.p2X);
  const zoom = Math.max(1, Math.min(1.12, 1.12 - Math.max(0, separation - 90) / 1800));
  const strength = Math.max(0, Math.min(12, input.shakeStrength ?? 0));
  const frame = Math.max(0, Math.floor(input.shakeFrame ?? 0));
  const decay = strength * Math.max(0, 1 - frame / 9);
  const shakeX = frame >= 9 ? 0 : Math.sin(frame * 2.7) * decay;
  const rawShakeY = frame >= 9 ? 0 : Math.cos(frame * 3.4) * decay * 0.55;
  const shakeY = Math.max(-6.6, Math.min(6.6, rawShakeY));
  const halfViewX = width / (2 * zoom);
  const left = input.bounds?.left;
  const right = input.bounds?.right;
  let centerX = Math.max(0, Math.min(width, midpointX));
  if (left !== undefined && right !== undefined && right >= left) {
    const minCenter = left + halfViewX;
    const maxCenter = right - halfViewX;
    centerX = minCenter <= maxCenter ? Math.max(minCenter, Math.min(maxCenter, midpointX)) : (left + right) / 2;
  }
  const high = input.bounds?.high;
  const low = input.bounds?.low;
  let centerY = Math.max(height * 0.35, Math.min(height * 0.82, midpointY - 45));
  if (high !== undefined && low !== undefined && low >= high) {
    const halfViewY = height / (2 * zoom);
    const minCenter = high + halfViewY;
    const maxCenter = low - halfViewY;
    centerY = minCenter <= maxCenter ? Math.max(minCenter, Math.min(maxCenter, midpointY - 45)) : (high + low) / 2;
  }
  return {
    centerX,
    centerY,
    zoom,
    shakeX,
    shakeY
  };
}
