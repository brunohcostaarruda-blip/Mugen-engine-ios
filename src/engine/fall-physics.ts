export interface FallPhysicsInput {
  y: number;
  velocityY: number;
  groundY: number;
  gravity?: number;
}

export interface FallPhysicsResult {
  y: number;
  velocityY: number;
  landed: boolean;
}

/** Advances vertical fall physics and clamps the fighter to the floor on landing. */
export function advanceFallPhysics(input: FallPhysicsInput): FallPhysicsResult {
  const groundY = Number.isFinite(input.groundY) ? input.groundY : 300;
  const gravity = Number.isFinite(input.gravity) ? Math.max(0, input.gravity!) : 0.44;
  const y = Number.isFinite(input.y) ? input.y : groundY;
  const velocityY = Number.isFinite(input.velocityY) ? input.velocityY : 0;
  if (y >= groundY) return { y: groundY, velocityY: 0, landed: true };
  const nextY = y + velocityY;
  if (nextY >= groundY) return { y: groundY, velocityY: 0, landed: true };
  return { y: nextY, velocityY: velocityY + gravity, landed: false };
}
