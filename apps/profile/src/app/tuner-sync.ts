export type SyncKind = 'favorite' | 'reminder' | 'history' | 'progress';
export interface SyncState {
  items?: Record<string, Item>;
  ops?: Record<string, true>;
  cursor?: number;
}
interface Item {
  sequence: number;
  server: string;
  kind: SyncKind;
  itemKey: string;
  editedAt: number;
  value: Record<string, any>;
  revision: string;
}
const PAGE_SIZE = 100;
const MAX_OPS = 100;
const MAX_STR = 512;
const ID = /^[\w.-]{1,128}$/;
const key = (kind: string, item: string) => `${kind}\0${item}`;
function validValue(kind: SyncKind, value: any): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  if (kind === 'favorite') return typeof value.active === 'boolean';
  if (kind === 'reminder')
    return (
      typeof value.title === 'string' &&
      value.title.length <= 300 &&
      typeof value.active === 'boolean' &&
      Number.isSafeInteger(value.at)
    );
  if (kind === 'history')
    return (
      typeof value.title === 'string' &&
      value.title.length <= 300 &&
      Number.isSafeInteger(value.at)
    );
  return (
    typeof value.title === 'string' &&
    value.title.length <= 300 &&
    Number.isFinite(value.seconds) &&
    value.seconds >= 0 &&
    (!value.resolves ||
      (Array.isArray(value.resolves) &&
        value.resolves.length <= 100 &&
        value.resolves.every(
          (x: any) => typeof x === 'string' && x.length <= MAX_STR
        )))
  );
}
function newer(a: Item, b: Item): boolean {
  return (
    a.editedAt > b.editedAt ||
    (a.editedAt === b.editedAt && a.revision > b.revision)
  );
}
export function mergeSync(
  state: SyncState,
  serverId: string,
  input: any,
  now: number
): { cursor: string; acknowledged: string[]; changes: any[] } {
  if (
    !ID.test(serverId) ||
    !Number.isSafeInteger(now) ||
    !input ||
    typeof input !== 'object' ||
    !Array.isArray(input.operations) ||
    input.operations.length > MAX_OPS ||
    typeof input.cursor !== 'string' ||
    input.cursor.length > 256
  )
    throw new Error('Invalid sync request');
  state.items ??= {};
  state.ops ??= {};
  state.cursor ??= 0;
  if (!/^\d*$/.test(input.cursor) || Number(input.cursor) > state.cursor)
    throw Error('Invalid sync cursor');
  const acknowledged = new Set<string>();
  for (const op of input.operations) {
    if (
      !op ||
      (op.baseRevision !== undefined &&
        (typeof op.baseRevision !== 'string' ||
          op.baseRevision.length > MAX_STR)) ||
      typeof op.opId !== 'string' ||
      !ID.test(op.opId) ||
      !['favorite', 'reminder', 'history', 'progress'].includes(op.kind) ||
      typeof op.itemKey !== 'string' ||
      !op.itemKey ||
      op.itemKey.length > MAX_STR ||
      !Number.isSafeInteger(op.editedAt) ||
      op.editedAt < 0 ||
      op.editedAt > now + 300000 ||
      !validValue(op.kind, op.value) ||
      JSON.stringify(op.value).length > 16384
    )
      throw Error('Invalid sync operation');
    const id = serverId + ':' + op.opId;
    acknowledged.add(op.opId);
    if (state.ops[id]) continue;
    state.ops[id] = true;
    const { title, active, seconds, at, resolves } = op.value;
    const value =
      op.kind === 'progress'
        ? { title, seconds }
        : op.kind === 'history'
        ? { title, at }
        : op.kind === 'reminder'
        ? { title, active, at }
        : { active };
    const item: Item = {
      kind: op.kind,
      itemKey: op.itemKey,
      editedAt: op.editedAt,
      value,
      server: serverId,
      revision: id,
      sequence: 0,
    };
    const k = key(item.kind, item.kind === 'history' ? op.opId : item.itemKey);
    const prev = state.items[k];
    if (prev && op.kind === 'history') continue;
    if (prev && op.kind === 'progress') {
      if (prev.server === serverId && !newer(item, prev) && !resolves?.length) {
        prev.sequence = ++state.cursor;
        continue;
      }
      const branches: any[] = prev.value.choices ?? [position(prev)];
      const keep = branches.filter(
        (b) =>
          b.server !== serverId &&
          !(
            resolves?.includes(b.revision) ||
            (!prev.value.choices && b.revision === op.baseRevision)
          )
      );
      if (keep.length) {
        const choices = [...keep, position(item)];
        if (choices.length > 100) throw Error('Too many positions');
        item.value.choices = choices;
      }
    }
    // Re-send the winning edit for a stale writer even when its cursor is current.
    const winning =
      prev && item.kind !== 'progress' && !newer(item, prev) ? prev : item;
    winning.sequence = ++state.cursor;
    state.items[k] = winning;
  }
  const page = Object.values(state.items)
    .filter((row) => row.sequence > Number(input.cursor))
    .sort((a, b) => a.sequence - b.sequence)
    .slice(0, PAGE_SIZE);
  return {
    cursor: String(page.length ? page[page.length - 1].sequence : state.cursor),
    acknowledged: [...acknowledged],
    changes: page.map(({ kind, itemKey, editedAt, value, revision }) => ({
      kind,
      itemKey,
      editedAt,
      value,
      revision,
    })),
  };
}
function position(item: Item) {
  return {
    revision: item.revision,
    server: item.server,
    seconds: item.value.seconds,
    editedAt: item.editedAt,
  };
}
