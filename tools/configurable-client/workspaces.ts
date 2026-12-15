import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { chromium } from '@playwright/test';
import { resolve } from 'node:path';
import { WorkspaceService } from '../../apps/workspace/src/app/services/workspace.service';
import { Workspace } from '../../apps/workspace/src/entities/workspace.entity';
import { DataSource } from 'typeorm';
import { Logger } from '@nestjs/common';
import source from '../../apps/app-configurator/src/app/staticDatabase';
import { ConfigurationsService } from '../../apps/app-configurator/src/app/configurations.service';
import { AppConfigurationEntity } from '../../apps/app-configurator/src/configurations/entities/app-configuration.entity';
import { AppInstanceEntity } from '../../apps/app-configurator/src/configurations/entities/app-instance.entity';
import { AppMembershipEntity } from '../../apps/app-configurator/src/configurations/entities/app-membership.entity';
import type {
  AppConfigRequestContext,
  CreateAppConfigDto,
} from '@optimistic-tanuki/app-config-models';

const owner = (): AppConfigRequestContext => ({
  ownerUserId: randomUUID(),
  ownerProfileId: randomUUID(),
  workspaceId: randomUUID(),
  appInstanceId: randomUUID(),
  membershipId: randomUUID(),
  appScope: 'configurable-client',
  membershipRole: 'owner',
  membershipStatus: 'active',
});
const page = (title: string) => ({
  layout: 'single-column' as const,
  sections: [
    { type: 'hero' as const, id: 'hero', visible: true, order: 0, title },
  ],
});
async function run() {
  const container = process.env['S01_CONTAINER'];
  assert(container && /^ot-s01-[a-f0-9]+$/.test(container));
  const address = execFileSync('docker', ['port', container, '5432'], {
    encoding: 'utf8',
  }).trim();
  assert.match(address, /^127\.0\.0\.1:\d+$/);
  const database = 'trial_' + randomUUID().replace(/-/g, '');
  execFileSync('docker', [
    'exec',
    container,
    'createdb',
    '-U',
    'postgres',
    database,
  ]);
  const workspaceDatabase = database + '_workspace';
  execFileSync('docker', [
    'exec',
    container,
    'createdb',
    '-U',
    'postgres',
    workspaceDatabase,
  ]);
  const db = new DataSource({
    ...source.options,
    host: '127.0.0.1',
    port: Number(address.split(':')[1]),
    username: 'postgres',
    password: '',
    database,
    migrations: ['apps/app-configurator/migrations/*.ts'],
  } as typeof source.options);
  const workspaceDb = new DataSource({
    ...db.options,
    database: workspaceDatabase,
    entities: [Workspace],
    migrations: ['apps/workspace/migrations/*.ts'],
  } as typeof source.options);
  await db.initialize();
  try {
    await db.runMigrations();
    await workspaceDb.initialize();
    await workspaceDb.runMigrations();
    const workspaces = new WorkspaceService(
      workspaceDb.getRepository(Workspace)
    );
    async function register(slug: string, displayName: string) {
      const identity = owner();
      const request = {
        ownerUserId: identity.ownerUserId,
        ownerProfileId: identity.ownerProfileId,
        appScope: identity.appScope,
        slug,
        displayName,
        kind: 'community' as const,
        source: { service: 'social' as const, sourceId: randomUUID() },
      };
      const { workspaceId } = await workspaces.register(request);
      await workspaces.activate({ ...request, workspaceId });
      return { ...identity, workspaceId };
    }
    const service = new ConfigurationsService(
      db.getRepository(AppConfigurationEntity),
      db.getRepository(AppInstanceEntity),
      db.getRepository(AppMembershipEntity),
      new Logger('S01')
    );
    const a = await register('orchard', 'Orchard Club'),
      b = await register('school', 'Night School');
    await assert.rejects(
      workspaces.resolveOwned({ ...b, workspaceId: a.workspaceId }),
      { status: 404 }
    );
    async function publish(
      context: AppConfigRequestContext,
      name: string,
      domain: string,
      title: string,
      mode: 'light' | 'dark'
    ) {
      const dto = {
        name,
        domain,
        theme: {
          mode,
          primaryColor: mode === 'light' ? '#184c38' : '#ba7211',
          customCss: mode === 'light' ? ':root { --orchard: 1; }' : '',
        },
        landingPage: page(title),
        routes: [],
        features: {},
        active: true,
        accessPolicy: 'public',
      } as CreateAppConfigDto;
      const draft = await service.createConfiguration(dto, context);
      await assert.rejects(service.resolvePublishedApp(draft.id), {
        status: 404,
      });
      return service.publishConfiguration(
        draft.id,
        { expectedRevision: draft.revision, releaseNotes: 'First edition' },
        context
      );
    }
    const first = await publish(
      a,
      'Orchard Club',
      'orchard.example',
      'Saturday garden exchange',
      'light'
    );
    const second = await publish(
      b,
      'Night School',
      'school.example',
      'Evening ceramics',
      'dark'
    );
    await assert.rejects(
      service.resolveContext({ ...b, workspaceId: a.workspaceId }),
      { status: 403 }
    );
    const orchard = await service.resolvePublishedApp(first.id),
      school = await service.resolvePublishedApp(second.id);
    assert.equal(
      (await service.getPublishedConfigurationByDomain('school.example')).id,
      second.id
    );
    for (const obj of [orchard, school])
      for (const field of [
        'ownerUserId',
        'ownerProfileId',
        'workspaceId',
        'release',
        'revision',
      ])
        assert(!(field in obj));
    await assert.rejects(service.getConfiguration(first.id, b), {
      status: 404,
    });
    await assert.rejects(
      service.updateConfiguration(
        first.id,
        { name: 'Wrong workspace', expectedRevision: first.revision },
        b
      ),
      { status: 404 }
    );
    await assert.rejects(
      service.rollbackConfiguration(
        first.id,
        {
          version: 1,
          expectedRevision: first.revision,
          releaseNotes: 'Wrong workspace',
        },
        b
      ),
      { status: 404 }
    );
    const edited = await service.updateConfiguration(
      first.id,
      {
        landingPage: page('Sunday garden exchange'),
        expectedRevision: first.revision,
      },
      a
    );
    assert.deepEqual(
      (await service.resolvePublishedApp(first.id)).landingPage,
      orchard.landingPage
    );
    await assert.rejects(
      service.publishConfiguration(
        first.id,
        { expectedRevision: first.revision, releaseNotes: 'Stale edit' },
        a
      ),
      { status: 409 }
    );
    const v2 = await service.publishConfiguration(
      first.id,
      { expectedRevision: edited.revision, releaseNotes: 'New day' },
      a
    );
    const sunday = await service.resolvePublishedApp(first.id);
    assert.equal(sunday.publishedVersion, 2);
    const v3 = await service.rollbackConfiguration(
      first.id,
      {
        expectedRevision: v2.revision,
        version: 1,
        releaseNotes: 'Restore Saturday',
      },
      a
    );
    const restored = await service.resolvePublishedApp(first.id);
    assert.equal(restored.publishedVersion, 3);
    assert.deepEqual(restored.landingPage, orchard.landingPage);
    assert.deepEqual(await service.resolvePublishedApp(second.id), school);
    console.log(
      'Verified two publications, read/edit/rollback isolation, draft and stale revision protection, v2 and v3 rollback'
    );
    await assert.rejects(
      service.publishConfiguration(
        first.id,
        { expectedRevision: v3.revision, releaseNotes: 'Wrong owner' },
        b
      ),
      { status: 404 }
    );
    const foreign = {
      ...page('Foreign reference'),
      sections: [
        {
          ...page('Foreign reference').sections[0],
          backgroundImage: '/api/asset/' + randomUUID(),
        },
      ],
    };
    const unsafe = await service.updateConfiguration(
      first.id,
      { expectedRevision: v3.revision, landingPage: foreign },
      a
    );
    await assert.rejects(
      service.publishConfiguration(
        first.id,
        { expectedRevision: unsafe.revision, releaseNotes: 'Unsafe media' },
        a
      ),
      { status: 403 }
    );
    assert.deepEqual(
      await service.resolvePublishedApp(first.id).then((s) => s.landingPage),
      orchard.landingPage
    );
    const browser = await chromium.launch({
      channel: 'chrome',
      headless: true,
    });
    try {
      const tab = await browser.newPage();
      tab.setDefaultTimeout(5500);
      const root = resolve('dist/apps/configurable-client/browser');
      const base = 'http://127.0.0.1:48019';
      const [owned] = await workspaces.listOwned(a);
      assert.equal(owned.workspaceId, a.workspaceId);
      const context = await service.resolveContext(a);
      const workspace = { ...owned, ...context, configurationId: first.id };
      // Browser session and HTTP transport are fixtures. All configuration
      // operations below use the real service and its migrated PostgreSQL store.
      let managedRequests = 0;
      tab.on('request', (request) => {
        if (new URL(request.url()).pathname.startsWith('/api/asset/'))
          managedRequests++;
      });
      await tab.route('**/*', async (route) => {
        const request = route.request(),
          url = new URL(request.url()),
          path = url.pathname;
        if (url.origin !== base) return route.abort();
        if (request.isNavigationRequest())
          return route.fulfill({ path: root + '/index.csr.html' });
        if (!path.startsWith('/api/')) {
          const file = resolve(root, '.' + path);
          if (!file.startsWith(root + '/')) return route.abort();
          return route.fulfill({ path: file }).catch(() => route.abort());
        }
        try {
          if (path === '/api/authentication/session')
            return route.fulfill({
              json: {
                data: { userId: a.ownerUserId, profileId: a.ownerProfileId },
              },
            });
          if (path === '/api/workspaces')
            return route.fulfill({ json: [workspace] });
          if (path.startsWith('/api/app-config/apps/'))
            return await route.fulfill({
              json: await service.resolvePublishedApp(path.split('/').pop()!),
            });
          if (
            path.startsWith('/api/app-config/' + first.id) &&
            url.searchParams.get('workspaceSlug') === 'orchard'
          ) {
            const body = request.postDataJSON();
            const json = path.endsWith('/publish')
              ? await service.publishConfiguration(first.id, body, a)
              : path.endsWith('/rollback')
              ? await service.rollbackConfiguration(first.id, body, a)
              : request.method() === 'PUT'
              ? await service.updateConfiguration(first.id, body, a)
              : await service.getConfiguration(first.id, a);
            return route.fulfill({ json });
          }
          return route.fulfill({ status: 404, json: {} });
        } catch (e) {
          const err = e as { status?: number; message: string };
          if (err.status !== 404) console.error(path, err.message);
          return route.fulfill({
            status: err.status || 500,
            json: { message: err.message },
          });
        }
      });
      const visible = (name: string) =>
        tab.getByText(name, { exact: true }).first().waitFor();
      const publicUrl = base + '/config/' + first.id;
      const dashboard = base + '/owner/workspace/orchard';
      try {
        await tab.goto(dashboard + '/config/' + first.id);
        await tab.locator('.editor-form').waitFor();
        await tab.locator('.save-button').click();
        await tab
          .getByText(/Managed assets cannot be verified/)
          .first()
          .waitFor();
        assert.equal(managedRequests, 0);
        console.log(
          'Verified blocked draft preview, save and publication without a managed asset request'
        );
        await service.updateConfiguration(
          first.id,
          {
            expectedRevision: unsafe.revision,
            landingPage: page('Saturday garden exchange'),
          },
          a
        );
        await tab.goto(publicUrl);
        await visible('Saturday garden exchange');
        await tab.reload();
        await visible('Saturday garden exchange');
        await tab.setViewportSize({ width: 390, height: 844 });
        const switchTo = async (id: string) =>
          tab.evaluate((id) => {
            history.pushState({}, '', '/config/' + id);
            dispatchEvent(new PopStateEvent('popstate'));
          }, id);
        assert.equal(
          await tab.evaluate(() =>
            getComputedStyle(document.documentElement)
              .getPropertyValue('--orchard')
              .trim()
          ),
          '1'
        );
        await switchTo(second.id);
        await visible('Evening ceramics');
        assert.equal(
          await tab.getByText('Saturday garden exchange').count(),
          0
        );
        assert.equal(
          await tab.evaluate(() =>
            getComputedStyle(document.documentElement)
              .getPropertyValue('--orchard')
              .trim()
          ),
          ''
        );
        assert(
          await tab.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth + 1
          )
        );
        await tab.reload();
        await visible('Evening ceramics');
        await switchTo(randomUUID());
        await tab.locator('[data-resolution-outcome="unknown"]').waitFor();
        assert.equal(await tab.getByText('Evening ceramics').count(), 0);
        console.log(
          'Verified browser reloads, mobile layout, same-tab theme switch and missing configuration'
        );
        await tab.setViewportSize({ width: 1440, height: 980 });
        await tab.goto(dashboard + '/config/' + first.id);
        await tab.locator('.editor-form').waitFor();
        const title = await tab
          .locator('input')
          .evaluateAll(
            (els) =>
              els.find(
                (e) =>
                  e instanceof HTMLInputElement &&
                  e.value === 'Saturday garden exchange'
              )?.id
          );
        assert(title);
        await tab.locator('#' + title).fill('Friday garden exchange');
        await visible('Unsaved local changes');
        await tab.locator('.back-link').click();
        await tab.locator('[data-action="stay-unsaved-navigation"]').click();
        assert.equal(
          await tab.locator('#' + title).inputValue(),
          'Friday garden exchange'
        );
        await tab.locator('.save-button').click();
        await visible('All changes saved');
        await tab.reload();
        await tab.locator('.editor-form').waitFor();
        assert(
          await tab
            .locator('input')
            .evaluateAll((els) =>
              els.some(
                (e) =>
                  e instanceof HTMLInputElement &&
                  e.value === 'Friday garden exchange'
              )
            )
        );
        assert.deepEqual(
          (await service.resolvePublishedApp(first.id)).landingPage,
          orchard.landingPage
        );
        await tab.goto(dashboard);
        const action = (key: string) =>
          tab.locator('[data-action="' + key + '"]').click();
        await action('publish');
        await action('confirm-publish');
        await visible('Published version 4');
        await tab.goto(publicUrl);
        await visible('Friday garden exchange');
        await tab.goto(dashboard);
        await tab.locator('[data-action="rollback"][data-version="1"]').click();
        await action('confirm-rollback');
        await visible('Published version 5');
        await tab.goto(publicUrl);
        await visible('Saturday garden exchange');
        assert.deepEqual(await service.resolvePublishedApp(second.id), school);
        console.log(
          'Verified owner edit/save, draft reload, v4 publish, v5 rollback and independent workspace'
        );
      } catch (error) {
        console.log((await tab.locator('body').innerText()).slice(0, 570));
        throw error;
      }
    } finally {
      await browser.close();
    }
  } finally {
    if (workspaceDb.isInitialized) await workspaceDb.destroy();
    await db.destroy();
  }
}
run().catch((error) => {
  console.error(
    error.message.slice(0, 320),
    error.stack?.split('\n').slice(1, 4)
  );
  process.exitCode = 1;
});
