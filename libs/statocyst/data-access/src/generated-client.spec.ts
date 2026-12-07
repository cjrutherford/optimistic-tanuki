import { OptomisitcTanukiAPIService } from './generated/statocyst';

/**
 * Guards against tag-filter regressions silently dropping operations from the
 * generated client. Lives outside src/generated/ because orval `clean:true`
 * wipes that directory on every run.
 */
const METHODS = [
  'statocystControllerDeleteLibrary',
  'statocystControllerListDevices',
  'statocystControllerListLibraries',
  'statocystControllerRegisterDevice',
  'statocystControllerRevokeDevice',
  'statocystControllerSession',
  'statocystControllerUpsertLibrary',
];

describe('generated statocyst client', () => {
  it.each(METHODS)('exposes %s', (method) => {
    expect(typeof OptomisitcTanukiAPIService.prototype[method as never]).toBe(
      'function'
    );
  });
});
