export type GroundedCombatState = "idle" | "hitstun" | "knockdown" | "recovery";

export interface GroundedRecoveryInput {
  state: GroundedCombatState;
  downTimer: number;
  recoveryTimer: number;
  grounded: boolean;
  recoveryDuration?: number;
}

export interface GroundedRecoveryResult {
  state: GroundedCombatState;
  downTimer: number;
  recoveryTimer: number;
  changed: boolean;
}

function safeTimer(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

/** Advances only the grounded knockdown/recovery lifecycle. Air movement stays in the caller. */
export function advanceGroundedRecovery(input: GroundedRecoveryInput): GroundedRecoveryResult {
  const recoveryDuration = Number.isFinite(input.recoveryDuration)
    ? Math.max(1, Math.floor(input.recoveryDuration!))
    : 18;
  let state = input.state;
  let downTimer = safeTimer(input.downTimer);
  let recoveryTimer = safeTimer(input.recoveryTimer);
  if (!input.grounded) return { state, downTimer, recoveryTimer, changed: false };

  if (state === "knockdown") {
    if (downTimer > 0) downTimer--;
    else {
      state = "recovery";
      recoveryTimer = recoveryDuration;
    }
  } else if (state === "recovery") {
    if (recoveryTimer > 0) recoveryTimer--;
    else state = "idle";
  }
  return { state, downTimer, recoveryTimer, changed: state !== input.state };
}