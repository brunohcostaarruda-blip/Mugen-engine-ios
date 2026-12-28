export interface AttackInterruptionResult {
  attackFramesRemaining: number;
  hitDefActive: boolean;
  hitApplied: boolean;
}

/** A CNS state transition ends the previous state's active attack window. */
export function interruptAttackOnStateChange(): AttackInterruptionResult {
  return { attackFramesRemaining: 0, hitDefActive: false, hitApplied: false };
}
