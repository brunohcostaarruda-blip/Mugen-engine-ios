export type PlayerPushInput = {
  p1X: number; p2X: number; p1Y: number; p2Y: number;
  p1Enabled?: boolean; p2Enabled?: boolean;
  minimumDistance?: number; leftBound?: number; rightBound?: number;
};
export type PlayerPushResult = { p1X: number; p2X: number; pushed: boolean };

/** Resolves grounded player-body overlap without moving either fighter through arena bounds. */
export function resolvePlayerPush(input: PlayerPushInput): PlayerPushResult {
  const p1X = input.p1X, p2X = input.p2X;
  if (input.p1Enabled === false || input.p2Enabled === false || Math.abs(input.p1Y - input.p2Y) > 18)
    return { p1X, p2X, pushed: false };
  const minimum = Math.max(0, input.minimumDistance ?? 52);
  const distance = Math.abs(p2X - p1X);
  if (distance >= minimum) return { p1X, p2X, pushed: false };
  const left = input.leftBound ?? 35, right = input.rightBound ?? 865;
  const half = minimum / 2;
  const center = Math.max(left + half, Math.min(right - half, (p1X + p2X) / 2));
  const leftX = center - half;
  const rightX = center + half;
  return p1X <= p2X
    ? { p1X: leftX, p2X: rightX, pushed: true }
    : { p1X: rightX, p2X: leftX, pushed: true };
}
