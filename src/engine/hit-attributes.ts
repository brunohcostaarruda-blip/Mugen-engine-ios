export type HitAttributeFilter = { value: string; expiresAt: number };
function tokens(value: string): string[] | undefined {
  const parts = value.toUpperCase().split(",").map(part => part.trim());
  // Empty comma-separated fields are malformed; do not silently normalize them.
  if (parts.some(part => part.length === 0)) return undefined;
  return parts;
}
type ParsedHitAttribute = { state: string; attacks: string[] };
function attributeParts(attribute: string): ParsedHitAttribute | undefined {
  const parts = tokens(attribute);
  if (!parts || parts.length < 2) return undefined;
  const state = parts[0];
  const attacks = parts.slice(1);
  // MUGEN attack attributes are two-character pairs: N/S/H + A/T/P.
  if (!/^[SCA]+$/.test(state) || attacks.some(part => !/^[NSH][ATP]$/.test(part))) return undefined;
  return { state, attacks };
}
export function hitAttributeMatches(filter: string, attribute: string): boolean {
  const allowed = attributeParts(filter);
  const incoming = attributeParts(attribute);
  if (!allowed || !incoming) return false;
  const stateMatch = [...incoming.state].some(value => allowed.state.includes(value));
  const attackMatch = incoming.attacks.some(value => allowed.attacks.includes(value));
  return stateMatch && attackMatch;
}
/** Applies the supported state/attack-class subset of CNS HitBy and NotHitBy. */
export function isHitAllowed(attribute: string | undefined, hitBy?: HitAttributeFilter, notHitBy?: HitAttributeFilter, frame = 0): boolean {
  if (!attribute) return true;
  const activeHitBy = hitBy && frame <= hitBy.expiresAt ? hitBy : undefined;
  const activeNotHitBy = notHitBy && frame <= notHitBy.expiresAt ? notHitBy : undefined;
  if (activeHitBy && !hitAttributeMatches(activeHitBy.value, attribute)) return false;
  if (activeNotHitBy && hitAttributeMatches(activeNotHitBy.value, attribute)) return false;
  return true;
}
