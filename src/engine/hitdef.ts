export type HitDefData = {
  damage: number;
  guardDamage: number;
  pauseTime: number;
  guardPauseTime: number;
  groundVelocity: [number, number];
  airVelocity: [number, number];
  guardVelocity: [number, number];
  groundHitTime: number;
  guardHitTime: number;
  airHitTime: number;
  fall: boolean;
  fallRecover: boolean;
  hitFlag: string;
  guardFlag: string;
  priority: number;
  priorityType: "hit" | "miss";
};
function numberList(value: string | undefined, fallback: [number, number]): [number, number] {
  if (value === undefined) return fallback;
  const parts = value.split(",");
  if (parts.length !== 2 || parts.some(part => part.trim() === "")) return fallback;
  const values = parts.map(part => Number(part.trim()));
  return values.every(Number.isFinite) ? [values[0], values[1]] : fallback;
}
function scalar(value: string | undefined, fallback: number): number {
  if (value === undefined) return fallback;
  const parsed = Number(value.trim());
  return Number.isFinite(parsed) ? parsed : fallback;
}
function flags(value: string | undefined, fallback: string, allowed: string): string {
  if (value === undefined) return fallback;
  const normalized = value.replace(/\s+/g, "").toUpperCase();
  if (!normalized || [...normalized].some(flag => !allowed.includes(flag))) return fallback;
  return [...new Set(normalized)].join("");
}
/** Normalizes HitDef values used by the engine. Flag semantics are a documented subset. */
export function parseHitDef(fields: Record<string, string>): HitDefData {
  const damage = numberList(fields.damage, [8, 8]);
  const pause = numberList(fields.pausetime, [0, 0]);
  const priorityValue = scalar(fields.priority?.split(",")[0], 4);
  return {
    damage: Math.max(0, damage[0]), guardDamage: Math.max(0, damage[1]),
    pauseTime: Math.max(0, pause[0]), guardPauseTime: Math.max(0, pause[1]),
    groundVelocity: numberList(fields["ground.velocity"], [3.2, 0]),
    airVelocity: numberList(fields["air.velocity"], [1.5, -4]),
    guardVelocity: numberList(fields["guard.velocity"], [1.2, 0]),
    groundHitTime: Math.max(1, scalar(fields["ground.hittime"], 14)),
    guardHitTime: Math.max(1, scalar(fields["guard.hittime"], 8)),
    airHitTime: Math.max(1, scalar(fields["air.hittime"], 20)),
    fall: /^\s*1\s*$/.test(fields.fall ?? "0"),
    fallRecover: /^\s*1\s*$/.test(fields["fall.recover"] ?? "0"),
    hitFlag: flags(fields.hitflag, "MAF", "MCAFD"),
    guardFlag: flags(fields.guardflag, "MA", "MCA"),
    priority: Math.floor(Math.max(0, Math.min(7, priorityValue))),
    priorityType: (fields.priority?.split(",")[1]?.trim().toLowerCase() === "miss" ? "miss" : "hit")
  };
}
export type DefenderPosture = "standing" | "crouching" | "air" | "falling" | "down";
export function hitFlagAllows(hitFlag: string, posture: DefenderPosture): boolean {
  const required = posture === "standing" ? "M" : posture === "crouching" ? "C" : posture === "air" ? "A" : posture === "falling" ? "F" : "D";
  return hitFlag.includes(required);
}
export function guardFlagAllows(guardFlag: string, posture: DefenderPosture): boolean {
  const required = posture === "standing" ? "M" : posture === "crouching" ? "C" : posture === "air" ? "A" : "";
  return required !== "" && guardFlag.includes(required);
}
export function compareHitPriorities(attacker: Pick<HitDefData, "priority" | "priorityType">, defender: Pick<HitDefData, "priority" | "priorityType">): "attacker" | "defender" | "trade" {
  if (attacker.priority > defender.priority) return "attacker";
  if (attacker.priority < defender.priority) return "defender";
  if (attacker.priorityType === "miss" && defender.priorityType === "miss") return "trade";
  if (attacker.priorityType === "hit" && defender.priorityType === "miss") return "attacker";
  if (attacker.priorityType === "miss" && defender.priorityType === "hit") return "defender";
  return "trade";
}
