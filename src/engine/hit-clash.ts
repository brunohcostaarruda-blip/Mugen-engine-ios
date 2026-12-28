import type { HitDefData } from "./hitdef";
export type HitClashOutcome = "p1" | "p2" | "trade";
export function resolveHitClash(p1: HitDefData, p2: HitDefData): HitClashOutcome {
  if (p1.priority > p2.priority) return "p1";
  if (p1.priority < p2.priority) return "p2";
  if (p1.priorityType === "hit" && p2.priorityType === "miss") return "p1";
  if (p1.priorityType === "miss" && p2.priorityType === "hit") return "p2";
  return "trade";
}
