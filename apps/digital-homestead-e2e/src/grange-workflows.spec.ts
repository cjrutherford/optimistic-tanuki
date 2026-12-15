import { expect, test, Page } from '@playwright/test';

async function session(page: Page, permissions: string[] | null) {
  await page.route('**/api/authentication/session', (r) =>
    r.fulfill({
      json: { data: permissions ? { userId: 'u', profileId: 'owner' } : null },
    })
  );
  await page.route('**/api/permissions/user-roles/**', (r) =>
    r.fulfill({
      json: [
        {
          role: {
            name: 'member',
            permissions: permissions?.map((name) => ({ name })),
          },
        },
      ],
    })
  );
}
test('Grange editor keeps an image in the draft through publication', async ({
  page,
}) => {
  await session(page, [
    'blog.post.create',
    'blog.post.update',
    'blog.post.delete',
  ]);
  let draft: Record<string, unknown> | undefined;
  let uploads = 0;
  await page.route('**/api/asset**', (route) => {
    uploads++;
    return route.abort();
  });
  await page.route('**/api/blog-components/**', (r) => r.fulfill({ json: [] }));
  await page.route('**/api/blog-posts**', (r) => {
    const url = new URL(r.request().url());
    expect(r.request().headers()['x-ot-appscope']).toBe('digital-homestead');
    expect(url.searchParams.get('workspaceSlug')).toBe('digital-grange');
    const method = r.request().method();
    if (url.pathname.endsWith('/find')) return r.fulfill({ json: [] });
    if (url.pathname.includes('/drafts/'))
      return r.fulfill({ json: draft ? [draft] : [] });
    if (url.pathname.endsWith('/publish')) draft = { ...draft, isDraft: false };
    else if (method !== 'GET')
      draft = {
        ...draft,
        ...r.request().postDataJSON(),
        id: 'grange-test',
        createdAt: '2026-12-12',
        updatedAt: '2026-12-12',
      };
    return r.fulfill({ json: draft ?? {} });
  });
  await page.goto('/blog');
  await page.locator('.sidebar-header button').click();
  await page.locator('.view-actions button:has-text("Edit Post")').click();
  await page.locator('lib-text-input#title input').fill('My first backup');
  const body = page.locator('tiptap-editor .ProseMirror');
  await body.fill('Store a second copy on a different device.');
  await page.locator('input#imageInput').setInputFiles({
    name: 'pixel.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      'base64'
    ),
  });
  await expect(body.locator('img')).toHaveAttribute(
    'src',
    /^data:image\/webp;base64,/
  );
  await page
    .locator('.editor-actions button:has-text("Save as Draft")')
    .click();
  await expect(page.locator('.view-actions')).toBeVisible();
  expect(draft?.isDraft).toBe(true);
  expect(draft?.content).toContain('data:image/webp;base64,');
  await page.getByRole('button', { name: 'Publish Now' }).click();
  await expect(page.locator('.draft-banner')).toHaveCount(0);
  expect(draft?.isDraft).toBe(false);
  expect(uploads).toBe(0);
  await expect(page.locator('dh-blog-viewer img')).toBeVisible();
});
for (const role of ['guest', 'member', 'moderator']) {
  test('Grange forum permissions for ' + role, async ({ page }) => {
    await session(
      page,
      role === 'guest'
        ? null
        : [
            'forum.post.create',
            'forum.thread.create',
            ...(role === 'moderator' ? ['forum.moderate'] : []),
          ]
    );
    let submitted = false,
      reviewed = false;
    await page.route('**/api/forum/**', (r) => {
      const req = r.request();
      expect(req.headers()['x-ot-appscope']).toBe('digital-homestead');
      const path = new URL(req.url()).pathname;
      if (path.endsWith('/report')) {
        expect(req.postDataJSON()).toMatchObject({
          contentType: 'thread',
          contentId: 't',
          reason: 'spam',
        });
        submitted = true;
      }
      if (path.endsWith('/reports/one')) {
        expect(req.postDataJSON().status).toBe('reviewed');
        reviewed = true;
      }
      const json = path.endsWith('/thread/t')
        ? { id: 't', topicId: 'a', title: 'Offline copies', profileId: 'p' }
        : path.endsWith('/reports')
        ? [
            {
              id: 'one',
              contentType: 'thread',
              contentId: 't',
              reason: 'spam',
              status: 'pending',
            },
          ]
        : [];
      return r.fulfill({ json });
    });
    await page.goto('/forum/thread/t');
    await expect(
      page.locator('h2', { hasText: 'Offline copies' })
    ).toBeVisible();
    const report = page.getByRole('button', { name: 'Report thread' });
    await expect(report).toHaveCount(role === 'guest' ? 0 : 1);
    await expect(
      page.getByRole('button', { name: 'New Post', exact: true })
    ).toHaveCount(role === 'guest' ? 0 : 1);
    const queue = page.getByRole('button', { name: 'Review reports' });
    await expect(queue).toHaveCount(role === 'moderator' ? 1 : 0);
    if (role === 'member') {
      await report.click();
      await page.getByRole('button', { name: 'Send report' }).click();
      await expect(
        page.getByText('Report sent for moderator review.')
      ).toBeVisible();
      expect(submitted).toBe(true);
    }
    if (role === 'moderator') {
      await queue.click();
      await page.getByRole('button', { name: 'Mark reviewed' }).click();
      await expect(page.getByText('No reports awaiting review.')).toBeVisible();
      expect(reviewed).toBe(true);
    }
  });
}

test('Grange mobile visitor can reach the exercise and retry an inquiry', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await session(page, null);
  const keys: string[] = [];
  await page.route('**/api/contact', (route) => {
    const req = route.request();
    keys.push(req.headers()['idempotency-key']);
    expect(req.postDataJSON()).toMatchObject({
      appScope: 'digital-homestead',
      sourceLabel: 'Digital Grange',
      message: 'Can I restore a local copy?',
    });
    return route.fulfill(
      keys.length === 1
        ? { status: 503, json: {} }
        : { json: { leadId: 'accepted' } }
    );
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Try a backup exercise' }).click();
  await expect(page).toHaveURL(/#resources$/);
  const form = page.locator('dh-contact');
  const fields = form.locator('lib-text-input input');
  await fields.first().fill('Test visitor');
  await fields.last().fill('visitor@example.test');
  await form.locator('textarea').fill('Can I restore a local copy?');
  const send = form.getByRole('button', { name: 'Send Message' });
  await send.press('Enter');
  await expect(form.getByRole('status')).toContainText('Retry');
  await expect(form.locator('textarea')).toHaveValue(
    'Can I restore a local copy?'
  );
  await send.press('Enter');
  await expect(form.getByRole('status')).toContainText('queued');
  expect(keys[0]).toMatch(/^[a-f0-9]{32}$/);
  expect(keys[1]).toBe(keys[0]);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth)
  ).toBeLessThanOrEqual(360);
});

test('Grange publishing setup is explicit and reloads a missing workspace', async ({
  page,
}) => {
  await session(page, ['blog.post.create', 'blog.post.read']);
  let initialized = false;
  await page.route('**/api/blog-posts**', (route) =>
    route.fulfill(initialized ? { json: [] } : { status: 404, json: {} })
  );
  await page.route('**/api/workspaces/digital-grange/provision', (route) => {
    expect(route.request().method()).toBe('POST');
    expect(route.request().headers()['x-ot-appscope']).toBe(
      'digital-homestead'
    );
    expect(route.request().postDataJSON()).toEqual({});
    initialized = true;
    return route.fulfill({ json: { slug: 'digital-grange' } });
  });
  await page.goto('/blog');
  const setup = page.getByRole('button', { name: 'Set up publishing' });
  await expect(setup).toBeVisible();
  expect(initialized).toBe(false);
  await setup.click();
  await expect(
    page.getByRole('button', { name: 'New Post', exact: true })
  ).toBeVisible();
  expect(initialized).toBe(true);
});
