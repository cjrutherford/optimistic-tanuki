import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import {
  type BlobStore,
  type ContentScanner,
} from '@optimistic-tanuki/civic-core';
import { VirusScanService } from '@optimistic-tanuki/storage';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PlatformModule } from './platform.module';
import { BLOB_STORE, TRIAL_CONTENT_SCANNER } from './tokens';

test('exports the platform scanner for trials and refuses infected durable writes', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'civic-scanner-composition-'));
  const scanner = {
    scanFile: jest.fn(async () => ({
      isClean: false,
      threats: ['Eicar'],
      scanner: 'test',
    })),
  };
  const module = await Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({
        isGlobal: true,
        ignoreEnvFile: true,
        load: [() => ({ blobDirectory: directory })],
      }),
      PlatformModule,
    ],
  })
    .overrideProvider(VirusScanService)
    .useValue(scanner)
    .compile();
  try {
    const bytes = new Uint8Array([1, 2, 3]);
    expect(
      await module
        .get<ContentScanner>(TRIAL_CONTENT_SCANNER)
        .scan(bytes, 'test.pdf')
    ).toMatchObject({ clean: false, threats: ['Eicar'] });
    await expect(
      module.get<BlobStore>(BLOB_STORE).put(bytes, 'application/pdf')
    ).rejects.toMatchObject({ code: 'infected' });
    expect(scanner.scanFile).toHaveBeenCalledTimes(2);
  } finally {
    await module.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
