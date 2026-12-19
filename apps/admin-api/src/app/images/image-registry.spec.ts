import { DEFAULT_IMAGE_REGISTRY, imageRegistryHost } from './image-registry';

describe('imageRegistryHost', () => {
  it('defaults to GHCR', () => {
    expect(DEFAULT_IMAGE_REGISTRY).toBe('ghcr.io/cjrutherford');
    expect(imageRegistryHost({})).toBe('ghcr.io');
  });

  it('follows IMAGE_REGISTRY so a Docker Hub rollback is reported accurately', () => {
    expect(
      imageRegistryHost({ IMAGE_REGISTRY: 'docker.io/cjrutherford' })
    ).toBe('docker.io');
  });

  it('ignores a blank override', () => {
    expect(imageRegistryHost({ IMAGE_REGISTRY: '  ' })).toBe('ghcr.io');
  });
});
