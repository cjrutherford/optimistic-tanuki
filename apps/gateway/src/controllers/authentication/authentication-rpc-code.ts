export function authenticationRpcCode(error: unknown): string | null {
  const expectedCodes = new Set([
    'AGE_CHECK_REQUIRED',
    'AGE_ASSESSMENT_MISMATCH',
    'AGE_UNDER_13',
    'GUARDIAN_EMAIL_REQUIRED',
    'EMAIL_VERIFICATION_REQUIRED',
    'User not found',
    'Invalid password',
    'A valid date of birth is required',
    'GUARDIAN_TOKEN_INVALID',
    'GUARDIAN_ATTESTATION_REQUIRED',
    'GUARDIAN_ADULT_REQUIRED',
    'GUARDIAN_TOKEN_USED',
    'GUARDIAN_PERMISSION_REQUIRED',
    'GUARDIAN_CONTROL_ACCESS_DENIED',
  ]);
  const pending: unknown[] = [error];
  const visited = new Set<object>();

  while (pending.length) {
    const value = pending.shift();
    if (typeof value === 'string' && expectedCodes.has(value)) return value;
    if (!value || typeof value !== 'object' || visited.has(value)) continue;
    visited.add(value);
    const record = value as Record<string, unknown>;
    if (typeof record.code === 'string' && expectedCodes.has(record.code)) {
      return record.code;
    }
    pending.push(record.error, record.message, record.response);
  }

  return null;
}
