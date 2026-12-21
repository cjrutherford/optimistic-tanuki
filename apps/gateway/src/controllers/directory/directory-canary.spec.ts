import { directoryReadSecret } from './directory-canary';
import { NotFoundException, ServiceUnavailableException } from '@nestjs/common';

describe('directory canary', () => {
  const env = process.env;
  const town = 'c5767a86-c836-42c0-9f52-ddb054baf63b';
  beforeEach(() => {
    process.env = {
      ...env,
      DIRECTORY_LOCAL_EVALUATION: 'false',
      DIRECTORY_CANARY_TOWNS: 'tifton-ga=' + town,
      DIRECTORY_CANARY_SECRET: 'x'.repeat(32),
    };
  });
  afterEach(() => {
    process.env = env;
  });
  it('only authorizes the selected town and receipt lookups', () => {
    expect(directoryReadSecret(town)).toEqual('x'.repeat(32));
    expect(directoryReadSecret()).toEqual('x'.repeat(32));
    expect(() =>
      directoryReadSecret('b7f29db7-43ce-40bf-b8e1-576207deea76')
    ).toThrow(NotFoundException);
  });
  it('honors additions and withdrawals when the deployment roster changes', () => {
    const last = '00000000-0000-4000-8000-000000000003';
    const original = process.env.DIRECTORY_CANARY_TOWNS;
    process.env.DIRECTORY_CANARY_TOWNS =
      original + ',second=b7f29db7-43ce-40bf-b8e1-576207deea76,third=' + last;
    expect(directoryReadSecret(last)).toBe('x'.repeat(32));
    process.env.DIRECTORY_CANARY_TOWNS = original;
    expect(() => directoryReadSecret(last)).toThrow(NotFoundException);
  });
  it('rejects mixed modes and malformed scopes', () => {
    process.env.DIRECTORY_LOCAL_EVALUATION = 'true';
    expect(() => directoryReadSecret(town)).toThrow(
      ServiceUnavailableException
    );
    process.env.DIRECTORY_CANARY_TOWNS = '*';
    expect(() => directoryReadSecret(town)).toThrow(
      'Invalid directory canary scope'
    );
  });
});
