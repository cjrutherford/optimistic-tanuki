export const StatocystCommands = {
  GET_OR_CREATE_ACCOUNT: 'STATOCYST_GET_OR_CREATE_ACCOUNT',
  REGISTER_DEVICE: 'STATOCYST_REGISTER_DEVICE',
  LIST_DEVICES: 'STATOCYST_LIST_DEVICES',
  REVOKE_DEVICE: 'STATOCYST_REVOKE_DEVICE',
  LIST_LIBRARIES: 'STATOCYST_LIST_LIBRARIES',
  UPSERT_LIBRARY: 'STATOCYST_UPSERT_LIBRARY',
  DELETE_LIBRARY: 'STATOCYST_DELETE_LIBRARY',
};

/** The one app scope every Statocyst route and permission lives in. */
export const STATOCYST_APP_SCOPE = 'statocyst';

/** Largest serialized `settings` document a library may carry. */
export const STATOCYST_SETTINGS_MAX_BYTES = 16 * 1024;
