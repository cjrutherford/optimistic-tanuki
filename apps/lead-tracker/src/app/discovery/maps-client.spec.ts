import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { MapsClient } from './maps-client';

describe('MapsClient', () => {
  afterEach(() => jest.restoreAllMocks());
  it.each([undefined, 0, -1, 1.5, 'bad'])(
    'blocks a missing or invalid daily cap %p',
    async (limit) => {
      const query = jest.fn();
      const request = jest.spyOn(global, 'fetch');
      const client = new MapsClient(
        { query } as unknown as DataSource,
        new ConfigService({ LEAD_MAPS_DAILY_REQUEST_LIMIT: limit })
      );
      await expect(client.request('https://example.test', {})).rejects.toThrow(
        'disabled'
      );
      expect(query).not.toHaveBeenCalled();
      expect(request).not.toHaveBeenCalled();
    }
  );
  it('warns at thresholds and blocks when exhausted or storage is offline', async () => {
    const query = jest
      .fn()
      .mockResolvedValueOnce([{ requests: 8 }])
      .mockResolvedValueOnce([{ requests: 10 }])
      .mockResolvedValueOnce([])
      .mockRejectedValueOnce(new Error('offline'));
    const request = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue({} as Response);
    const client = new MapsClient(
      { query } as unknown as DataSource,
      new ConfigService({ LEAD_MAPS_DAILY_REQUEST_LIMIT: 10 })
    );
    const warn = jest.spyOn(client['logger'], 'warn');
    for (let i = 0; i < 2; i++)
      await client.request('https://example.test', {});
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('threshold=80'));
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('threshold=100'));
    await expect(client.request('https://example.test', {})).rejects.toThrow(
      'exhausted'
    );
    await expect(client.request('https://example.test', {})).rejects.toThrow(
      'unavailable'
    );
    expect(request).toHaveBeenCalledTimes(2);
  });
});
