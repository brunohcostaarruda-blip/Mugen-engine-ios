export interface CpuAirRecoveryInput {
  falling: boolean;
  recoverable: boolean;
  airborne: boolean;
  elapsedFrames: number;
  difficulty: number;
}

/** CPU reacts to a recoverable fall after a difficulty-scaled reaction delay. */
export function shouldCpuAirRecover(input: CpuAirRecoveryInput): boolean {
  if (!input.falling || !input.recoverable || !input.airborne) return false;
  const difficulty = Math.max(1, Math.min(8, Math.floor(input.difficulty)));
  const reactionDelay = 24 - difficulty * 2;
  return Number.isFinite(input.elapsedFrames) && input.elapsedFrames >= reactionDelay;
}
