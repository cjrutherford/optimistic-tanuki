/**
 * Whole years of age on `dateOfBirth` (YYYY-MM-DD, UTC), or null when the value
 * is not a real, non-future calendar date.
 */
export function ageAtRegistration(dateOfBirth?: string): number | null {
  if (!dateOfBirth || !/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) return null;
  const dob = new Date(`${dateOfBirth}T00:00:00.000Z`);
  if (
    Number.isNaN(dob.getTime()) ||
    dob.toISOString().slice(0, 10) !== dateOfBirth
  ) {
    return null;
  }
  const now = new Date();
  if (
    dob.getTime() >
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  ) {
    return null;
  }
  let age = now.getUTCFullYear() - dob.getUTCFullYear();
  if (
    now.getUTCMonth() < dob.getUTCMonth() ||
    (now.getUTCMonth() === dob.getUTCMonth() &&
      now.getUTCDate() < dob.getUTCDate())
  )
    age -= 1;
  return age;
}
