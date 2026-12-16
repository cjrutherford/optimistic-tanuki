const instructions = {
  AGE_CHECK_REQUIRED: 'Enter your date of birth to continue.',
  AGE_ASSESSMENT_MISMATCH:
    'Check that your date of birth matches the one you entered before.',
  GUARDIAN_EMAIL_REQUIRED:
    'Enter a parent or guardian email address to request permission.',
  AGE_UNDER_13: 'Sign in is unavailable under age 13.',
  GUARDIAN_PERMISSION_REQUIRED: 'Guardian permission is no longer active.',
  EMAIL_VERIFICATION_REQUIRED:
    'Verify your email before signing in. Check your inbox or select Resend verification.',
  INVALID_CREDENTIALS: 'Invalid email or password. Please try again.',
};

export type LoginChallenge = keyof typeof instructions;

// Use the machine code for form controls and keep provider errors out of the UI.
export function loginFeedback(error: unknown): {
  code: LoginChallenge | null;
  message: string;
} {
  const response = error as {
    status?: number;
    error?: { code?: unknown; message?: unknown };
    message?: unknown;
  } | null;
  const detail = response?.error?.message ?? response?.message;
  const code =
    response?.error?.code ??
    (typeof detail === 'string'
      ? detail.replace(/^Login failed: /, '')
      : undefined);
  if (
    typeof code === 'string' &&
    Object.prototype.hasOwnProperty.call(instructions, code)
  ) {
    const challenge = code as LoginChallenge;
    return { code: challenge, message: instructions[challenge] };
  }
  if (response?.status === 401)
    return {
      code: 'INVALID_CREDENTIALS',
      message: instructions.INVALID_CREDENTIALS,
    };
  return {
    code: null,
    message: 'Sign-in could not be completed. Please try again.',
  };
}
