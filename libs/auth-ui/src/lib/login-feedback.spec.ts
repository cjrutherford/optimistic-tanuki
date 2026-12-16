import { loginFeedback } from './login-feedback';

describe('loginFeedback', () => {
  it('uses a challenge code independently of the human-readable message', () => {
    expect(
      loginFeedback({
        status: 422,
        error: { code: 'AGE_CHECK_REQUIRED', message: 'Other copy' },
      })
    ).toEqual({
      code: 'AGE_CHECK_REQUIRED',
      message: 'Enter your date of birth to continue.',
    });
  });

  it('keeps a generic invalid credentials error when a proxy supplies HTML', () => {
    expect(
      loginFeedback({ status: 401, error: '<html>Unauthorized</html>' }).code
    ).toBe('INVALID_CREDENTIALS');
  });

  it('never displays an unknown service error or interprets it as an age check', () => {
    expect(
      loginFeedback({
        status: 500,
        error: { code: 'constructor', message: 'provider failure' },
      })
    ).toEqual({
      code: null,
      message: 'Sign-in could not be completed. Please try again.',
    });
  });
});
