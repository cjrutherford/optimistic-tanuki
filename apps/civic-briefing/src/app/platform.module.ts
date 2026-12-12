import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  createLocalBlobStore,
  createScanningBlobStore,
  DOCUMENT_MAX_BYTES,
  OutboundPolicy,
  type ContentScanner,
} from '@optimistic-tanuki/civic-core';
import {
  VIRUS_SCAN_OPTIONS,
  VirusScanService,
} from '@optimistic-tanuki/storage';
import { BLOB_STORE, HTTP_CLIENT, TRIAL_CONTENT_SCANNER } from './tokens';

/**
 * Collaborators every stage needs and no stage should construct: the outbound
 * HTTP policy and the blob store. Global because they are infrastructure, and
 * replaceable because a replay run injects a recorded client instead.
 */
@Global()
@Module({
  providers: [
    { provide: HTTP_CLIENT, useFactory: () => new OutboundPolicy() },
    // The scanner's general limit is sized for uploads (25 MiB); Daylight
    // scans every document it accepts, so the two limits must agree.
    {
      provide: VIRUS_SCAN_OPTIONS,
      useValue: { maxScanBytes: DOCUMENT_MAX_BYTES },
    },
    VirusScanService,
    {
      provide: TRIAL_CONTENT_SCANNER,
      useFactory: (scanner: VirusScanService): ContentScanner => ({
        scan: async (content, name) => {
          const result = await scanner.scanFile(
            Buffer.from(content.buffer, content.byteOffset, content.byteLength),
            name
          );
          return {
            clean: result.isClean,
            threats: result.threats ?? [],
            scanner: result.scanner,
          };
        },
      }),
      inject: [VirusScanService],
    },
    {
      // Every fetched document is virus-scanned before it is stored (D22).
      // The platform scanner fails closed: without CLAMAV_HOST, or with the
      // daemon down, downloads fail (retryably) rather than pass unscanned.
      provide: BLOB_STORE,
      useFactory: (config: ConfigService, scanner: ContentScanner) =>
        createScanningBlobStore(
          createLocalBlobStore(config.getOrThrow<string>('blobDirectory')),
          scanner
        ),
      inject: [ConfigService, TRIAL_CONTENT_SCANNER],
    },
  ],
  exports: [HTTP_CLIENT, BLOB_STORE, TRIAL_CONTENT_SCANNER],
})
export class PlatformModule {}
