import type { DataSource } from 'typeorm';
import type { CommunityConfig } from '../config';
import type { CorroborationService } from './corroboration.service';
import { CopyrightService } from './copyright.service';
import type { OutcomeService } from './outcome.service';

interface NoticeRepositoryDouble {
  count: jest.Mock;
  findOne: jest.Mock;
}

const build = (repo: NoticeRepositoryDouble) => {
  const db = { getRepository: jest.fn(() => repo) };
  return new CopyrightService(
    db as unknown as DataSource,
    {} as CommunityConfig,
    {} as OutcomeService,
    {} as CorroborationService
  );
};

describe('CopyrightService.count', () => {
  it('counts notices in a state and reports when the oldest arrived', async () => {
    const repo: NoticeRepositoryDouble = {
      count: jest.fn().mockResolvedValue(130),
      findOne: jest
        .fn()
        .mockResolvedValue({ receivedAt: new Date('2026-06-01T00:00:00Z') }),
    };

    await expect(build(repo).count('received')).resolves.toEqual({
      total: 130,
      oldest: '2026-06-01T00:00:00.000Z',
    });
    expect(repo.count).toHaveBeenCalledWith({ where: { state: 'received' } });
    expect(repo.findOne).toHaveBeenCalledWith({
      where: { state: 'received' },
      order: { receivedAt: 'ASC' },
    });
  });

  it('does not look for an oldest notice when there are none', async () => {
    const repo: NoticeRepositoryDouble = {
      count: jest.fn().mockResolvedValue(0),
      findOne: jest.fn(),
    };

    await expect(build(repo).count()).resolves.toEqual({
      total: 0,
      oldest: null,
    });
    expect(repo.findOne).not.toHaveBeenCalled();
  });
});
