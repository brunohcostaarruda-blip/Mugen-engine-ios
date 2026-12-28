export type CombatAnimationState = "idle" | "hitstun" | "knockdown" | "recovery";

const DEFAULT_ACTION: Record<CombatAnimationState, number> = {
  idle: 0,
  hitstun: 5000,
  knockdown: 5050,
  recovery: 5060
};

/** Resolve a conventional MUGEN reaction action without returning a missing action. */
export function selectCombatAnimationAction(
  state: CombatAnimationState,
  availableActions: Iterable<number>,
  idleAction: number
): number {
  const available = new Set(availableActions);
  const preferred = DEFAULT_ACTION[state];
  if (available.has(preferred)) return preferred;
  if (available.has(idleAction)) return idleAction;
  const first = available.values().next();
  return first.done ? idleAction : first.value;
}

export interface CombatAnimationTransition {
  action: number;
  restart: boolean;
}

/** A fresh confirmed hit must restart the reaction even when the state is unchanged. */
export function resolveCombatAnimationTransition(
  currentState: CombatAnimationState,
  nextState: CombatAnimationState,
  availableActions: Iterable<number>,
  idleAction: number,
  forceRestart = false
): CombatAnimationTransition {
  return {
    action: selectCombatAnimationAction(nextState, availableActions, idleAction),
    restart: forceRestart || currentState !== nextState
  };
}

/** CNS animation events must not replace the engine-owned hit/knockdown/recovery pose. */
export function shouldApplyCnsAnimation(state: CombatAnimationState): boolean {
  return state === "idle";
}
