import loadConfig from './config';

describe('loadConfig', () => {
  const originalEnv = process.env;

  afterEach(() => {
    process.env = originalEnv;
  });

  it('requires an explicit switch for model processing', () => {
    process.env = { ...originalEnv, OLLAMA_HOST: 'example.test' };
    delete process.env.LEAD_TRACKER_MODEL_ENABLED;
    expect(loadConfig().ollama.enabled).toBe(false);
    process.env.LEAD_TRACKER_MODEL_ENABLED = 'true';
    expect(loadConfig().ollama.enabled).toBe(true);
  });

  it('prefers POSTGRES_HOST over the asset default', () => {
    process.env = {
      ...originalEnv,
      POSTGRES_HOST: 'postgres',
    };

    const config = loadConfig();

    expect(config.database.host).toBe('postgres');
  });
});
