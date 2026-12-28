export type AttackButton = "x" | "y" | "a" | "b";
export type AvailableAttack = { action: number; hasHitbox: boolean };

const GROUND_ACTIONS: Record<AttackButton, number> = { x: 200, y: 210, a: 230, b: 240 };
const AIR_ACTIONS: Record<AttackButton, number> = { x: 600, y: 610, a: 630, b: 640 };

export function chooseAttackAction(
  available: AvailableAttack[],
  button: AttackButton,
  airborne: boolean,
  idleAction: number
): number {
  const preferred = (airborne ? AIR_ACTIONS : GROUND_ACTIONS)[button];
  const usable = available.filter(item =>
    item.action !== idleAction && item.hasHitbox && (item.action < 5000 || item.action >= 6000));
  if (usable.some(item => item.action === preferred)) return preferred;

  const matchingMotion = usable.filter(item => airborne
    ? item.action >= 600 && item.action < 700
    : item.action < 5000 && (item.action < 600 || item.action >= 700));
  const candidates = (matchingMotion.length ? matchingMotion : usable)
    .map(item => item.action)
    .sort((a, b) => a - b);
  if (!candidates.length) return -1;
  const slot = ({ x: 0, y: 1, a: 2, b: 3 } as const)[button];
  return candidates[Math.min(slot, candidates.length - 1)];
}
