import { mkdtempSync, rmSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { OfficialDirectories } from '../src/directories.js';
import type { HttpClient, HttpResponse, LocalityConfig } from '../src/types.js';

test('retries an empty directory answer after one day instead of caching absence for thirty days', async () => {
  const root = mkdtempSync(join(tmpdir(), 'civic-directory-cache-'));
  let wikidataCalls = 0;
  const client: HttpClient = {
    async fetch(url) {
      const wikidata = url.includes('wikidata');
      if (wikidata) wikidataCalls++;
      return Object.assign(
        new Response(
          wikidata
            ? JSON.stringify({ results: { bindings: [] } })
            : 'Domain name,Domain type,Organization name,City,State\n'
        ),
        { finalUrl: url, redirectChain: [url] }
      ) as HttpResponse;
    },
  };
  const town = {
    slug: 'nashville-ga',
    name: 'Nashville',
    kind: 'town',
    state: 'GA',
    lat: 31.2,
    lon: -83.25,
  } as LocalityConfig;
  try {
    const directories = new OfficialDirectories(root, client);
    await directories.sitesFor([town]);
    await directories.sitesFor([town]);
    expect(wikidataCalls).toBe(1);
    const old = new Date(Date.now() - 2 * 86_400_000);
    utimesSync(join(root, 'wikidata-nashville-ga.json'), old, old);
    await directories.sitesFor([town]);
    expect(wikidataCalls).toBe(2);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
