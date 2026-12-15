import { randomBytes } from 'node:crypto';
import { DataSource } from 'typeorm';
import { reviewProductLabels } from '../../libs/app-registry-backend/src/lib/product-identity';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import db from '../../apps/app-configurator/src/app/staticDatabase';
import { RegistryService } from '../../apps/app-configurator/src/registry/registry.service';
import { TypeOrmRegistryStore } from '../../apps/app-configurator/src/registry/typeorm-registry.store';
import { DEFAULT_NAVIGATION_LINKS } from '../../libs/app-registry-backend/src/lib/default-links';
import registry from '../../libs/app-registry-backend/src/lib/default-registry.json';

async function run() {
  assert(
    process.env.POSTGRES_HOST === '127.0.0.1' &&
      process.env.POSTGRES_DB === 'p00_registry'
  );
  assert.equal(
    execFileSync('docker', ['port', 'p00-db', '5432'], {
      encoding: 'utf8',
    }).trim(),
    '127.0.0.1:' + process.env.POSTGRES_PORT
  );
  const database = 'review_' + randomBytes(6).toString('hex');
  execFileSync('docker', [
    'exec',
    'p00-db',
    'createdb',
    '-U',
    'postgres',
    database,
  ]);
  const trial = new DataSource({
    ...db.options,
    database,
    migrations: ['apps/app-configurator/migrations/*.ts'],
  } as typeof db.options);
  await trial.initialize();
  try {
    await trial.runMigrations();
    const connect = () => new RegistryService(new TypeOrmRegistryStore(trial));
    const source = {
      registry: structuredClone(
        registry
      ) as import('@optimistic-tanuki/app-registry-backend').AppRegistry,
      links: structuredClone(DEFAULT_NAVIGATION_LINKS),
    };
    const legacy = structuredClone(source);
    const apps = legacy.registry.apps;
    const find = (id: string) => apps.find((app) => app.appId === id)!;
    find('business-site').name = 'Business Shell';
    find('video-platform').name = 'Video Platform';
    apps.push(
      { ...find('video-platform'), appId: 'video-client' },
      { ...find('opportunity-compass'), appId: 'leads-app' }
    );
    Object.assign(find('marketing-generator'), {
      name: 'Tenant Creative',
      uiBaseUrl: 'https://tenant.example',
    });
    const link = {
      ...legacy.links[0],
      targetAppId: 'business-site',
      path: '/schedule',
      label: 'Signal Foundry',
      linkId: 'review',
    };
    legacy.links.push(link, {
      ...link,
      linkId: 'custom',
      label: 'Schedule a call',
    });
    const service = connect();
    await trial.query(
      "INSERT INTO registry_entry(kind,key,definition) VALUES ('app','partial','{}')"
    );
    await assert.rejects(service.seed({ source }), /require review/);
    assert.equal(
      (await trial.query('SELECT key FROM registry_entry'))[0].key,
      'partial'
    );
    await trial.query("DELETE FROM registry_entry WHERE key='partial'");
    assert.equal((await service.seed({ source: legacy })).seeded, true);
    const restarted = connect();
    assert.equal((await restarted.seed({ source })).seeded, false);
    const original = (await restarted.get())!;
    assert.deepEqual(original.registry.apps, apps);
    assert.deepEqual(original.links, legacy.links);
    const draft = structuredClone(original);
    const changes = reviewProductLabels(draft.registry.apps, draft.links);
    assert.deepEqual(changes.map((c) => c.key).sort(), [
      'business-site',
      'review',
      'video-client',
      'video-platform',
    ]);
    for (const c of changes) {
      if (c.kind === 'app')
        draft.registry.apps.find((a) => a.appId === c.key)!.name = c.after;
      else draft.links.find((l) => l.linkId === c.key)!.label = c.after;
    }
    const actor = 'fixture';
    const saved = await restarted.saveDraft({
      registry: draft.registry,
      links: draft.links,
      actor,
      reason: 'Review fixture labels',
    });
    assert.equal(saved.release.status, 'changes-pending');
    const published = await restarted.publish({
      actor,
      releaseNotes: 'Reviewed fixture labels',
      source,
    });
    assert.equal(published.release.publishedVersion, 2);
    const stored = (await connect().get())!;
    assert.deepEqual(stored.registry.apps, draft.registry.apps);
    assert.deepEqual(stored.links, draft.links);
    assert.equal(
      reviewProductLabels(stored.registry.apps, stored.links).length,
      0
    );
    const restored = await restarted.rollback({ actor, version: 1, source });
    assert.equal(restored.release.publishedVersion, 3);
    assert.deepEqual(restored.registry.apps, apps);
    assert.deepEqual(restored.links, legacy.links);
    assert.deepEqual((await restarted.auditList()).map((a) => a.event).sort(), [
      'apps.updated',
      'links.updated',
      'publish',
      'rollback',
      'seed',
    ]);
    console.log(
      'Verified partial-data protection, seed, restart, four reviewed labels, publication, readback, rollback and audit'
    );
  } finally {
    await trial.destroy();
  }
}
run().catch((e) => {
  console.error(
    e.message.slice(0, 500),
    e.stack
      ?.split('\n')
      .filter((s: string) => s.includes('identity-trial.ts'))
      .slice(-1)
  );
  process.exitCode = 1;
});
