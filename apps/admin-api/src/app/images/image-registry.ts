/** Where published images live unless IMAGE_REGISTRY says otherwise. */
export const DEFAULT_IMAGE_REGISTRY = 'ghcr.io/cjrutherford';

/**
 * The registry host reported for deployed images.
 *
 * IMAGE_REGISTRY is the same `host/owner` prefix the Compose files use, so a
 * rollback to a pre-GHCR tag (`IMAGE_REGISTRY=docker.io/cjrutherford`) is
 * reported accurately here too.
 */
export function imageRegistryHost(
  env: NodeJS.ProcessEnv = process.env
): string {
  const prefix = env['IMAGE_REGISTRY']?.trim() || DEFAULT_IMAGE_REGISTRY;
  return prefix.split('/')[0];
}
