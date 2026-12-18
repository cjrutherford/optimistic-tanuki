import { mergeSync, SyncState } from './tuner-sync';

describe('mergeSync', () => {
  const op = (
    opId: string,
    kind: string,
    itemKey: string,
    editedAt: number,
    value: any
  ) => ({ opId, kind, itemKey, editedAt, value });
  it('deduplicates replay and applies latest edits including tombstones with deterministic ties', () => {
    const state: SyncState = {};
    const request = {
      cursor: '',
      operations: [
        op('o1', 'favorite', 'c', 4, { active: true }),
        op('o2', 'favorite', 'c', 5, { active: false }),
        op('o3', 'favorite', 'c', 5, { active: true }),
      ],
    };
    expect(
      mergeSync(state, 'server', request, 10).changes[0].value.active
    ).toBe(true);
    expect(mergeSync(state, 'server', request, 10).acknowledged).toEqual([
      'o1',
      'o2',
      'o3',
    ]);
  });
  it('preserves history events and pages safely', () => {
    const state: SyncState = {};
    const ops = Array.from({ length: 102 }, (_, i) =>
      op(`h${i}`, 'history', `item${i}`, i, { title: 'show', at: i })
    );
    const first = mergeSync(
      state,
      's',
      { cursor: '', operations: ops.slice(0, 100) },
      200
    );
    const second = mergeSync(
      state,
      's',
      { cursor: first.cursor, operations: ops.slice(100) },
      200
    );
    expect(first.changes).toHaveLength(100);
    expect(second.changes).toHaveLength(2);
    expect(() =>
      mergeSync(state, 's', { cursor: '999', operations: [] }, 200)
    ).toThrow();
  });
  it('rejects oversized batches and malformed progress choices', () => {
    expect(() =>
      mergeSync({}, 's', { cursor: '', operations: Array(101).fill({}) }, 1)
    ).toThrow();
    expect(() =>
      mergeSync(
        {},
        's',
        {
          cursor: '',
          operations: [
            op('x', 'progress', 'p', 1, {
              title: 'x',
              seconds: 1,
              resolves: [2],
            }),
          ],
        },
        2
      )
    ).toThrow();
  });
});
it('keeps offline branches across servers and resolves only selected revisions', () => {
  const state: SyncState = {};
  const write = (server: string, id: string, resolves?: string[]) =>
    mergeSync(
      state,
      server,
      {
        cursor: '',
        operations: [
          {
            opId: id,
            kind: 'progress',
            itemKey: 'episode',
            editedAt: 1,
            value: { title: 'Show', seconds: 10, resolves },
          },
        ],
      },
      5
    ).changes[0];
  write('a', '1');
  const b = write('b', '2');
  expect(b.value.choices).toHaveLength(2);
  write('c', '3');
  expect(
    write(
      'a',
      '4',
      b.value.choices.map((c: any) => c.revision)
    ).value.choices.map((c: any) => c.server)
  ).toEqual(['c', 'a']);
  expect(write('a', '5', ['c:3', 'a:4']).value.choices).toBeUndefined();
});
it('returns an updated existing item after another server has paged past it', () => {
  const state: SyncState = {};
  const write = (
    server: string,
    cursor: string,
    editedAt: number,
    active: boolean
  ) =>
    mergeSync(
      state,
      server,
      {
        cursor,
        operations: [
          {
            kind: 'favorite',
            itemKey: 'c',
            editedAt,
            value: { active },
            opId: String(editedAt),
          },
        ],
      },
      10
    );
  const first = write('a', '', 1, true);
  const second = write('b', first.cursor, 5, false);
  expect(second.changes[0].value.active).toBe(false);
  expect(write('a', second.cursor, 3, true).changes[0].value.active).toBe(
    false
  );
});
