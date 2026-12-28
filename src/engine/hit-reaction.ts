import type { HitDefData } from "./hitdef";

export type HitReactionState = "hitstun" | "knockdown";
export interface HitReactionInput { guarded: boolean; airborne: boolean; }
export interface HitReactionResult {
  state: HitReactionState;
  hitstunFrames: number;
  horizontalVelocity: number;
  verticalVelocity: number;
  startsFall: boolean;
  canAirRecover: boolean;
}

/** Resolves the shared HitDef reaction values for either fighter. */
export function resolveHitReaction(hit: HitDefData, input: HitReactionInput): HitReactionResult {
  const startsFall = !input.guarded && hit.fall;
  const usesAirVelocity = !input.guarded && (input.airborne || hit.fall);
  return {
    state: startsFall ? "knockdown" : "hitstun",
    hitstunFrames: input.guarded ? hit.guardHitTime : input.airborne ? hit.airHitTime : hit.groundHitTime,
    horizontalVelocity: input.guarded ? hit.guardVelocity[0] : usesAirVelocity ? hit.airVelocity[0] : hit.groundVelocity[0],
    verticalVelocity: input.guarded ? hit.guardVelocity[1] : startsFall ? hit.airVelocity[1] : input.airborne ? hit.airVelocity[1] : hit.groundVelocity[1],
    startsFall,
    canAirRecover: startsFall && hit.fallRecover
  };
}