export type FighterAIInput = {
  move: -1 | 0 | 1;
  jump: boolean;
  guard: boolean;
  attack?: "x" | "y" | "a" | "b";
};

export type FighterAIState = {
  distance: number;
  selfHealth: number;
  opponentHealth: number;
  opponentAttacking: boolean;
  selfBusy: boolean;
  frame: number;
  difficulty?: number;
  verticalDistance?: number;
  selfAirborne?: boolean;
  opponentAirborne?: boolean;
  opponentRecovering?: boolean;
};

const ATTACKS = ["x", "y", "a", "b"] as const;

/** Deterministic frame-based policy shared by CPU and Watch Mode. */
export function decideFighterAI(state: FighterAIState): FighterAIInput {
  const distance = Math.max(0, state.distance);
  const selfHealth = Math.max(0, Math.min(100, state.selfHealth));
  const opponentHealth = Math.max(0, Math.min(100, state.opponentHealth));
  const difficulty = Math.max(1, Math.min(8, Math.round(state.difficulty ?? 5)));
  const lowHealth = selfHealth <= 25;
  const opponentNearlyDefeated = opponentHealth <= 20;
  const frame = Math.max(0, Math.floor(state.frame));
  const verticalDistance = Math.max(0, state.verticalDistance ?? 0);
  const sameHeight = verticalDistance < 72;
  const threatened = state.opponentAttacking && distance < 145 && sameHeight;

  if (state.selfBusy) return { move: 0, jump: false, guard: false };

  // If the opponent is airborne, close the vertical gap before spending an
  // attack. The engine supplies only a simple height estimate, not full physics.
  if (state.opponentAirborne && !state.selfAirborne && distance < 190) {
    const antiAirInterval = Math.max(34, 100 - difficulty * 7);
    if (frame % antiAirInterval === 0) return { move: distance > 92 ? 1 : 0, jump: true, guard: false };
  }

  // Defend during most of the reaction cycle. At critical health, keep
  // guarding longer, but leave a short opening so the CPU cannot turtle forever.
  const reactionInterval = 13 - difficulty;
  const guardCycle = frame % (reactionInterval + (lowHealth ? 3 : 0));
  const shouldGuard = lowHealth
    ? guardCycle < reactionInterval
    : guardCycle !== reactionInterval - 1;
  if (threatened && shouldGuard) {
    return { move: distance < 58 ? -1 : 0, jump: false, guard: true };
  }

  // Close distance, but don't run blindly into point-blank range.
  if (distance > 115 || !sameHeight) {
    const jumpInterval = Math.max(55, 210 - difficulty * 17);
    return {
      move: 1,
      jump: !state.selfAirborne && distance > 180 && frame > 0 && frame % jumpInterval === 0,
      guard: false
    };
  }

  if (state.opponentRecovering && distance < 135 && frame % 3 === 0) {
    return { move: distance < 65 ? -1 : 0, jump: false, guard: false, attack: frame % 2 === 0 ? "a" : "b" };
  }

  if (distance < 48 && frame % 4 === 0) {
    return { move: -1, jump: false, guard: false };
  }

  const baseInterval = lowHealth ? 82 : opponentNearlyDefeated ? 43 : 66;
  const attackInterval = Math.max(10, baseInterval - difficulty * (opponentNearlyDefeated ? 3 : 7));
  if (sameHeight && !state.opponentAirborne && distance <= 105 && frame % attackInterval === 0) {
    // Prefer stronger buttons when a finishing opportunity is near.
    const slot = Math.floor(frame / 31) % ATTACKS.length;
    const attack = opponentNearlyDefeated ? (slot % 2 === 0 ? "a" : "b") : ATTACKS[slot];
    return { move: 0, jump: false, guard: false, attack };
  }

  return { move: distance > 78 ? 1 : 0, jump: false, guard: false };
}
