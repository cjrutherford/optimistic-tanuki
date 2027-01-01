import type {
  MusicChannel,
  MusicChange,
  MusicState,
} from '@optimistic-tanuki/statocyst-contracts';
import { badRequest } from '../statocyst-errors';

const track = /^(j[a-f0-9]{16})?\.i[a-f0-9]{16}\.(m[a-f0-9]{16})?$/;
const channels = new Set([
  'favorites',
  'stations',
  'history',
  'resume',
  'recommendations',
  'radio',
]);

function valid(kind: MusicChannel, change: MusicChange) {
  if (
    !change ||
    typeof change.ref !== 'string' ||
    !Number.isSafeInteger(change.at) ||
    change.at < 1 ||
    change.at > Date.now() + 300000 ||
    !Number.isSafeInteger(change.value) ||
    change.value < 0
  )
    return false;
  if (kind === 'recommendations' || kind === 'radio')
    return change.ref === 'mode' && change.value <= 2;
  if (!track.test(change.ref)) return false;
  return (
    change.value <=
    (kind === 'resume' ? 86400000 : kind === 'history' ? 2147483647 : 1)
  );
}

// Only explicitly requested channels are returned. A zero membership value is a tombstone.
export function mergeMusic(previous: MusicState, changes: MusicState) {
  if (!changes || typeof changes !== 'object' || Array.isArray(changes))
    throw badRequest('Invalid music changes');
  const state = { ...previous };
  const response: MusicState = {};
  let dirty = false;
  for (const kind of Object.keys(changes) as MusicChannel[]) {
    const incoming = changes[kind];
    if (
      !channels.has(kind) ||
      !Array.isArray(incoming) ||
      incoming.length > 5000
    )
      throw badRequest('Invalid music channel');
    const key = (item: MusicChange) =>
      kind === 'resume' ? 'position' : item.ref;
    const rows = new Map((previous[kind] ?? []).map((row) => [key(row), row]));
    for (const item of incoming) {
      if (!valid(kind, item)) throw badRequest('Invalid music change');
      const last = rows.get(key(item));
      if (!last || last.at < item.at) {
        rows.set(key(item), { ref: item.ref, at: item.at, value: item.value });
        dirty = true;
      }
    }
    const sorted = [...rows.values()].sort((a, b) => b.at - a.at);
    if (sorted.length > 10000) throw badRequest('Too many saved songs');
    state[kind] = response[kind] =
      kind === 'history' ? sorted.slice(0, 200) : sorted;
  }
  return { state, response, dirty };
}
