import { isRollingSessionApp } from './session-policy';

describe('isRollingSessionApp', () => {
  it('is true for the rolling apps, including statocyst', () => {
    for (const id of ['client-interface', 'local-hub', 'statocyst']) {
      expect(isRollingSessionApp(id)).toBe(true);
    }
  });
  it('is false for any other app', () => {
    for (const id of ['owner-console', 'finance', '', undefined, null]) {
      expect(isRollingSessionApp(id)).toBe(false);
    }
  });
});
