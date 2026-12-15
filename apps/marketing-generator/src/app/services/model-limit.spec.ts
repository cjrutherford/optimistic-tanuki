import { ModelLimit } from './model-limit';
it('bounds concurrent and total model work across a rolling minute', () => {
  const limit = new ModelLimit();
  const first = limit.acquire(0)!;
  expect(limit.acquire(1)).toBeUndefined();
  expect(limit.acquire(2)).toBeUndefined();
  first();

  for (let i = 1; i < 6; i++) limit.acquire(i)!();
  expect(limit.acquire(59999)).toBeUndefined();
  expect(limit.acquire(60000)).toBeDefined();
});
