import {
  STATOCYST_PRIMARY_COLOR,
  renderOAuthClientTheme,
  resolveOAuthClientTheme,
} from './oauth-client-theme';

describe('oauth-client-theme', () => {
  it('gives statocyst its own brand, personality and primary', () => {
    expect(resolveOAuthClientTheme('statocyst')).toEqual({
      brand: 'Statocyst',
      personalityId: 'electric',
      primaryColor: STATOCYST_PRIMARY_COLOR,
    });
  });

  it('names Wild Accord on its sign-in page', () => {
    expect(renderOAuthClientTheme('wild-accord').brand).toBe('Wild Accord');
  });

  it('falls back to Optimistic Tanuki for unknown or missing clients', () => {
    for (const id of [undefined, 'nope', '__proto__', 'constructor']) {
      expect(resolveOAuthClientTheme(id).brand).toBe('Optimistic Tanuki');
    }
  });

  it('renders different stylesheets per client', () => {
    expect(renderOAuthClientTheme('statocyst').css).not.toEqual(
      renderOAuthClientTheme('other').css
    );
  });
});
