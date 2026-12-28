import { hitAttributeMatches } from "./hit-attributes";

export type HitOverrideSlot = {
  slot: number;
  attr: string;
  stateNo: number;
  expiresAt: number;
};

/** Keeps the four independent CNS HitOverride slots for one fighter. */
export class HitOverrideSlots {
  private readonly entries = new Map<number, HitOverrideSlot>();

  register(entry: HitOverrideSlot): boolean {
    if (!Number.isInteger(entry.slot) || entry.slot < 0 || entry.slot > 3) return false;
    if (!entry.attr.trim() || !hitAttributeMatches(entry.attr, entry.attr) || !Number.isFinite(entry.stateNo) || !Number.isFinite(entry.expiresAt)) return false;
    this.entries.set(entry.slot, { ...entry, attr: entry.attr.trim() });
    return true;
  }

  find(attribute: string | undefined, frame: number): HitOverrideSlot | undefined {
    if (!attribute) return undefined;
    for (let slot = 0; slot < 4; slot++) {
      const entry = this.entries.get(slot);
      if (!entry) continue;
      if (frame > entry.expiresAt) {
        this.entries.delete(slot);
        continue;
      }
      if (hitAttributeMatches(entry.attr, attribute)) return { ...entry };
    }
    return undefined;
  }

  consume(slot: number): void {
    this.entries.delete(slot);
  }

  clear(): void {
    this.entries.clear();
  }

  snapshot(frame: number): HitOverrideSlot[] {
    for (const [slot, entry] of this.entries) {
      if (frame > entry.expiresAt) this.entries.delete(slot);
    }
    return [...this.entries.values()]
      .sort((a, b) => a.slot - b.slot)
      .map(entry => ({ ...entry }));
  }
}
