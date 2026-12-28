import type { AirBox } from "./air";

export type FighterPose = { x: number; y: number; facing: 1 | -1 };
export type CollisionFrame = { flipH: boolean; flipV: boolean; clsn1: AirBox[]; clsn2: AirBox[] };
export type Bounds = { left: number; right: number; top: number; bottom: number };

export function airBoxBounds(fighter: FighterPose, frame: Pick<CollisionFrame, "flipH" | "flipV">, box: AirBox): Bounds {
  const localLeft = frame.flipH ? -box.x2 : box.x1;
  const localRight = frame.flipH ? -box.x1 : box.x2;
  const facingLeft = fighter.facing > 0 ? localLeft : -localRight;
  const facingRight = fighter.facing > 0 ? localRight : -localLeft;
  const localTop = frame.flipV ? -box.y2 : box.y1;
  const localBottom = frame.flipV ? -box.y1 : box.y2;
  return {
    left: fighter.x + Math.min(facingLeft, facingRight),
    right: fighter.x + Math.max(facingLeft, facingRight),
    top: fighter.y + Math.min(localTop, localBottom),
    bottom: fighter.y + Math.max(localTop, localBottom)
  };
}

export function boundsOverlap(a: Bounds, b: Bounds): boolean {
  return a.right >= b.left && a.left <= b.right && a.bottom >= b.top && a.top <= b.bottom;
}

export function airAttackConnects(
  attacker: FighterPose,
  attackFrame: CollisionFrame,
  defender: FighterPose,
  defenseFrame?: CollisionFrame
): boolean {
  if (!attackFrame.clsn1.length) return false;
  const attackBoxes = attackFrame.clsn1.map(box => airBoxBounds(attacker, attackFrame, box));
  const defenseBoxes = defenseFrame?.clsn2.length
    ? defenseFrame.clsn2.map(box => airBoxBounds(defender, defenseFrame, box))
    : [{ left: defender.x - 20, right: defender.x + 20, top: defender.y - 100, bottom: defender.y }];
  return attackBoxes.some(attack => defenseBoxes.some(defense => boundsOverlap(attack, defense)));
}
