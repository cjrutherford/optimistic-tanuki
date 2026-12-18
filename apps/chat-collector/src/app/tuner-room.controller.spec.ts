import { step } from './tuner-room.controller';

describe('channel history and admission', () => {
  const start = Date.UTC(2026, 11, 18, 12);
  const s: any = { ownerId: 'host', moderators: ['mod'] };
  const limits = { until: {}, audit: [] };
  const run = (
    room: any,
    action: string,
    id: string,
    at: number,
    extra: any = {},
    hidden: string[] = []
  ) =>
    step(
      room,
      {
        action,
        actor: { id, name: id, hidden },
        connection: id,
        account: id,
        payload: { session: id, exp: at / 1000 + 30, ...extra },
      } as any,
      s,
      limits,
      at
    );
  const program = {
    start: '20261218120000 +0000',
    stop: '20261218120100 +0000',
  };
  const next = { start: program.stop, stop: '20261218120200 +0000' };
  it('preserves an existing floor and inserts one divider while a new arrival only sees the current program', () => {
    const room = { members: {}, messages: [] };
    run(room, 'join', 'a', start + 40000, program);
    run(room, 'send', 'a', start + 42000, { text: 'old' });
    run(room, 'renew', 'a', start + 61000, next);
    run(room, 'renew', 'a', start + 62000, next);
    run(room, 'send', 'a', start + 63000, { text: 'new' });
    expect(
      run(room, 'snapshot', 'a', start + 64000).messages?.map((m) => m.text)
    ).toEqual(['old', 'New program', 'new']);
    expect(
      run(room, 'join', 'b', start + 65000, next).messages?.map((m) => m.text)
    ).toEqual(['New program', 'new']);
    expect(
      run(room, 'snapshot', 'b', start + 66000, {}, ['a']).members
    ).toEqual([{ id: 'b', name: 'b' }]);
    expect(run(room, 'snapshot', 'a', start + 94000).closed).toBe(true);
    run(room, 'join', 'c', start + 60000 + 7 * 86400000);
    expect(room.messages).toHaveLength(2);
  });
  it('limits fallback history, rechecks moderators and times out expired members', () => {
    const room: any = { members: {}, messages: [] };
    run(room, 'join', 'a', start);
    run(room, 'send', 'a', start, { text: 'old' });
    expect(run(room, 'join', 'mod', start + 901000).messages).toEqual([]);
    run(room, 'join', 'a', start + 901000);
    run(room, 'send', 'a', start + 902000, { text: 'visible' });
    const id = room.messages[1].id;
    expect(run(room, 'remove', 'a', start + 903000, { id }).ok).toBe(false);
    expect(run(room, 'report', 'a', start + 903000, { id }).evidence.text).toBe(
      'visible'
    );
    expect(run(room, 'remove', 'mod', start + 903000, { id }).ok).toBe(true);
    expect(run(room, 'ban', 'mod', start + 903000, { id: 'a' }).sanction).toBe(
      'a'
    );
    s.moderators = [];
    expect(run(room, 'ban', 'mod', start + 903000, { id: 'a' }).ok).toBe(false);
    run(room, 'join', 'c', start + 7 * 86400000);
    expect(room.messages).toEqual([]);
  });
});
