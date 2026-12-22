/**
 * Three-way merge for household snapshots.
 *
 * `base` is the snapshot both sides last agreed on (saved after each successful sync), `local` is
 * this device's data and `remote` is what the cloud has now. Changes made on only one side always
 * survive, so two family members logging food at the same time no longer wipe each other out.
 *
 * Rules
 * - Lists of records with an `id` are merged record by record: additions from both sides are kept,
 *   a record deleted on one side is dropped unless the other side changed it, and records present
 *   on both sides are merged field by field.
 * - For any other value: if only one side changed it, that side wins. If both changed it, the
 *   local value wins, because it is the edit the person syncing just made.
 * - With no base (first sync after joining), the remote value wins conflicts, so joining adopts
 *   the household's data while still keeping records only this device has.
 */

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
type JsonObject = { [key: string]: Json };
type Identified = JsonObject & { id: string };

const MISSING = Symbol('missing');
type Maybe<T> = T | typeof MISSING;

function isObject(v: unknown): v is JsonObject {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isIdList(v: unknown): v is Identified[] {
  return Array.isArray(v) && v.every((item) => isObject(item) && typeof item.id === 'string');
}

export function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, i) => deepEqual(item, b[i]));
  }
  if (isObject(a) && isObject(b)) {
    const ka = Object.keys(a).filter((k) => a[k] !== undefined);
    const kb = Object.keys(b).filter((k) => b[k] !== undefined);
    return ka.length === kb.length && ka.every((k) => deepEqual(a[k], b[k]));
  }
  return false;
}

function mergeValue(base: Maybe<Json>, local: Maybe<Json>, remote: Maybe<Json>): Maybe<Json> {
  const hasBase = base !== MISSING;
  if (deepEqual(local, remote)) return local;
  if (hasBase && deepEqual(local, base)) return remote; // only remote changed
  if (hasBase && deepEqual(remote, base)) return local; // only local changed

  // Both changed (or no base): look inside if we can.
  if (local !== MISSING && remote !== MISSING) {
    if (isIdList(local) && isIdList(remote) && (!hasBase || isIdList(base) || base === null)) {
      return mergeIdLists(hasBase && isIdList(base) ? base : hasBase ? [] : null, local, remote);
    }
    if (isObject(local) && isObject(remote)) {
      return mergeObjects(hasBase && isObject(base) ? base : hasBase ? {} : null, local, remote);
    }
  }
  if (!hasBase) return remote !== MISSING ? remote : local;
  return local !== MISSING ? local : remote;
}

function mergeObjects(base: JsonObject | null, local: JsonObject, remote: JsonObject): JsonObject {
  const out: JsonObject = {};
  const keys = new Set([...Object.keys(remote), ...Object.keys(local)]);
  for (const key of keys) {
    const b: Maybe<Json> = base === null ? MISSING : key in base ? base[key] : MISSING;
    const l: Maybe<Json> = key in local && local[key] !== undefined ? local[key] : MISSING;
    const r: Maybe<Json> = key in remote && remote[key] !== undefined ? remote[key] : MISSING;
    const merged = base === null && l === MISSING ? r : base === null && r === MISSING ? l : mergeValue(b, l, r);
    if (merged !== MISSING) out[key] = merged;
  }
  return out;
}

function dateKey(item: Identified): string | null {
  const v = item.date ?? item.timestamp;
  return typeof v === 'string' ? v : null;
}

function mergeIdLists(base: Identified[] | null, local: Identified[], remote: Identified[]): Identified[] {
  const byId = (list: Identified[]) => new Map(list.map((item) => [item.id, item]));
  const b = base ? byId(base) : null;
  const l = byId(local);
  const r = byId(remote);

  // Keep local order, then add remote-only records in remote order.
  const order = [...local.map((i) => i.id), ...remote.map((i) => i.id).filter((id) => !l.has(id))];
  const out: Identified[] = [];
  for (const id of order) {
    const bi: Maybe<Json> = b === null ? MISSING : b.get(id) ?? MISSING;
    const li: Maybe<Json> = l.get(id) ?? MISSING;
    const ri: Maybe<Json> = r.get(id) ?? MISSING;

    if (li === MISSING || ri === MISSING) {
      const present = (li === MISSING ? ri : li) as Identified;
      if (bi === MISSING) {
        out.push(present); // added on one side
      } else if (!deepEqual(present, bi)) {
        out.push(present); // deleted on one side but edited on the other: keep the edit
      }
      // else: deleted on one side, untouched on the other → stays deleted
      continue;
    }
    const merged = b === null ? mergeObjects(null, li as JsonObject, ri as JsonObject) : mergeValue(bi, li, ri);
    if (merged !== MISSING) out.push(merged as Identified);
  }

  // Logs are kept in date order; keep whichever direction the local list used.
  if (out.length > 1 && out.every((item) => dateKey(item) !== null)) {
    const localDates = local.map(dateKey).filter((d): d is string => d !== null);
    const descending = localDates.length > 1 && localDates[0] > localDates[localDates.length - 1];
    out.sort((x, y) => {
      const cmp = (dateKey(x) as string).localeCompare(dateKey(y) as string);
      return descending ? -cmp : cmp;
    });
  }
  return out;
}

/** Merges three snapshots of the same shape. Pass `null` as base when there is no common ancestor. */
export function mergeSnapshots<T extends object>(base: T | null, local: T, remote: T): T {
  return mergeObjects(
    base as unknown as JsonObject | null,
    local as unknown as JsonObject,
    remote as unknown as JsonObject
  ) as unknown as T;
}
