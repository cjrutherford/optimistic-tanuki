const SCALE = BigInt(100);
const ZERO = BigInt(0);

/** The persisted finance contract is decimal(15,2); never round extra precision. */
function cents(value: unknown): bigint {
  if (typeof value !== 'string' && typeof value !== 'number')
    throw new TypeError(
      'Expected a finite amount with at most two decimal places.'
    );
  const match = String(value)
    .trim()
    .match(/^([+-]?)(\d+)(?:\.(\d{1,2}))?$/);
  if (!match)
    throw new TypeError(
      'Expected a finite amount with at most two decimal places.'
    );
  const amount =
    BigInt(match[2]) * SCALE + BigInt((match[3] ?? '').padEnd(2, '0'));
  return match[1] === '-' ? -amount : amount;
}

/** Sum database decimal strings without binary drift; keep the existing numeric API. */
export function sumMoney(values: Iterable<unknown>): number {
  let total = ZERO;
  for (const value of values) total += cents(value);
  const magnitude = total < ZERO ? -total : total;
  const encoded = `${total < ZERO ? '-' : ''}${magnitude / SCALE}.${String(
    magnitude % SCALE
  ).padStart(2, '0')}`;
  const result = Number(encoded);
  try {
    if (cents(result) === total) return result;
  } catch {
    /* Reject totals that the existing numeric response cannot encode. */
  }
  throw new RangeError(
    'Money total cannot be represented exactly by the numeric response.'
  );
}

export function moneyAtLeastPercent(
  amount: unknown,
  limit: unknown,
  percent: number
): boolean {
  if (!Number.isSafeInteger(percent) || percent < 0)
    throw new RangeError('Expected a nonnegative whole percentage.');
  const denominator = cents(limit);
  return (
    denominator > ZERO && cents(amount) * SCALE >= denominator * BigInt(percent)
  );
}

export function moneyCents(value: unknown): number {
  const result = Number(cents(value));
  if (!Number.isSafeInteger(result))
    throw new RangeError('Unsafe money amount.');
  return result;
}

export function currencyCode(value: unknown): string | null {
  const code = typeof value === 'string' ? value.trim().toUpperCase() : '';
  return /^[A-Z]{3}$/.test(code) ? code : null;
}
