/** Fixed marker for the pre-mutation check. Never retain a remote error or grant. */
export class DeletionEnvironmentError extends Error {
  constructor() {
    super('DELETION_ENVIRONMENT_UNVERIFIED');
  }
}
