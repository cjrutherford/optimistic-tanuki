import type { Account } from '@optimistic-tanuki/finance-data-access';

export function accountMoney(
  accounts: Account[],
  id: string | undefined,
  value: unknown
): string {
  if (value == null || value === '' || !Number.isFinite(Number(value)))
    return '—';
  const currency = accounts
    .find((a) => a.id === id)
    ?.currency?.trim()
    .toUpperCase();
  if (!currency || !/^[A-Z]{3}$/.test(currency))
    return Number(value).toFixed(2) + ' (currency unknown)';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value));
}
