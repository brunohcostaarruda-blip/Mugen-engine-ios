export type FighterPosition = { x: number; y: number; facing: 1 | -1 };
export type OpponentDistance = { x: number; y: number };

/** MUGEN-style opponent distance in the fighter's facing-relative coordinate space. */
export function opponentDistance(self: FighterPosition, opponent: Pick<FighterPosition, "x" | "y">): OpponentDistance {
  return {
    x: (opponent.x - self.x) * self.facing,
    y: opponent.y - self.y
  };
}
