import { auditLayout } from './audit-layout';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { expect, Page, test } from '@playwright/test';

/**
 * End-to-end checks that need the real docker stack, not the bare dev server.
 *
 * Everything here touches the gateway: the anonymous redirect resolves auth
 * state through `/api`, and the onboarding, topics, and application flows all
 * require a signed-in profile.
 *
 * The signed-in tests register their own throwaway account rather than reusing
 * a developer's login. That keeps the suite runnable on any stack without
 * out-of-band setup, keeps real credentials out of the repo, and stops one
 * test's leftover data from steering another's assertions. Run with:
 *
 *   PW_CHANNEL=chrome BASE_URL=http://localhost:8095 \
 *     pnpm exec playwright test --config=apps/leads-app-e2e/playwright.config.ts \
 *     --project=chromium stack-flows
 */

/** Mirrors `http.interceptor.ts` — the gateway scopes sessions per app. */
const LEADS_HEADERS = {
  Origin: new URL(process.env['BASE_URL'] || 'http://localhost:4200').origin,
  'X-ot-appscope': 'leads-app',
  'X-ot-session-mode': 'cookie',
};

const TEST_PASSWORD = 'E2ePassw0rd!test';

test.describe('leads-app against the docker stack', () => {
  test('anonymous visitors get the landing page with a route to sign in', async ({
    page,
  }) => {
    // `/` serves the marketing landing page, not a redirect — app.routes.ts
    // maps '' to LandingComponent. An older test asserted a /login redirect that
    // the app no longer performs.
    await page.goto('/');
    await expect(
      page.getByRole('heading', { name: 'Opportunities worth pursuing.' })
    ).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole('link', { name: 'Login' })).toBeVisible();
  });

  test('the gateway is reachable from the app origin', async ({ request }) => {
    // A same-origin /api call proves the app and gateway are wired together,
    // which is the thing a dev-server-only run cannot demonstrate.
    const response = await request.get('/api/oauth/config');
    expect([200, 401, 404]).toContain(response.status());
  });

  test('a failed sign-in reports the failure instead of doing nothing', async ({
    page,
  }) => {
    await page.goto('/login');
    await page
      .getByRole('textbox', { name: 'Email' })
      .fill('nobody@example.invalid');
    await page.getByPlaceholder('Password').fill('definitely-wrong');
    await page.getByRole('button', { name: /login/i }).click();

    // Before workstream A this silently did nothing at all.
    await expect(page.getByRole('alert')).toBeVisible({ timeout: 15000 });
  });

  test.describe('signed in', () => {
    async function registerUser(page: Page) {
      const email = `leadse2e_${Date.now()}-${Math.random()
        .toString(36)
        .slice(2)}@example.test`;

      // `page.request` shares the page's cookie jar, so the session cookie the
      // gateway sets on login is the one the app then sends. Going through the
      // API rather than the login form keeps these tests focused on the pages
      // under test; the form itself is covered by the failed-sign-in test above.
      const register = await page.request.post('/api/authentication/register', {
        headers: LEADS_HEADERS,
        data: {
          fn: 'Leads',
          ln: 'Tester',
          email,
          password: TEST_PASSWORD,
          confirm: TEST_PASSWORD,
          bio: 'E2E test user',
        },
      });
      expect(register.status(), 'Registration failed').toBe(201);

      const login = await page.request.post('/api/authentication/login', {
        headers: LEADS_HEADERS,
        data: { email, password: TEST_PASSWORD },
      });
      expect(login.status(), 'Login failed').toBe(201);
      return email;
    }

    test('completes the live resume interview and confirms proposed topics', async ({
      page,
    }) => {
      test.skip(
        process.env['OC_LIVE_INTERVIEW'] !== 'true',
        'Requires a disposable stack with a local model'
      );
      test.setTimeout(1200000);
      await registerUser(page);
      await page.goto('/onboarding');
      const responseFor = (suffix: string) =>
        page.waitForResponse(
          (response) =>
            response.url().endsWith('/api/leads/onboarding/' + suffix),
          { timeout: 300000 }
        );
      const parsed = responseFor('resume/parse');
      await page.locator('#resume-upload').setInputFiles({
        name: 'sample.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from(
          'Sam Example\nSoftware Engineer\nExperience\nSoftware Engineer at Example Studio, 2020 - 2025\nBuilt accessible TypeScript and Angular applications for software teams. Tested services using Jest and PostgreSQL.\nSkills: TypeScript, Angular, PostgreSQL, Jest'
        ),
      });
      const resume = await parsed;
      expect(resume.ok()).toBe(true);
      expect(JSON.stringify(await resume.json())).toMatch(/TypeScript/i);
      await page
        .getByRole('button', { name: /write it as a paragraph/i })
        .click();
      await page
        .locator('#mad-lib')
        .fill(
          'I am a software engineer who helps small software companies build accessible TypeScript applications with Angular and PostgreSQL. I have five years of experience. I seek remote engineering jobs in the US and communicate directly by email.'
        );
      const intro = responseFor('mad-lib/analyze');
      await page.getByRole('button', { name: 'Continue', exact: true }).click();
      expect((await intro).ok()).toBe(true);
      const card = page.locator('.question-card');
      await expect(page.locator('#serviceOffer')).toBeVisible();
      for (let i = 0; i < 24; i++) {
        const submit = page.getByRole('button', {
          name: 'Continue to DISC',
          exact: true,
        });
        if (await submit.isVisible()) break;
        const next = page.getByRole('button', { name: 'Next', exact: true });
        if (await next.isDisabled()) {
          const field = card.locator('input,textarea,select').first();
          if (await card.locator('.option-btn').count())
            await card.locator('.option-btn').first().click();
          else if (await card.locator('select').count())
            await field.selectOption({ index: 1 });
          else {
            const location =
              (await field.getAttribute('id')) === 'localSearchLocation';
            await field.fill(
              location ? '30303' : 'TypeScript development for software teams'
            );
            if (location || (await card.locator('.chips-input').count()))
              await field.press('Enter');
          }
        }
        await next.click({ timeout: 5000 });
      }
      const analysis = responseFor('analyze');
      let turn = responseFor('disc/advance');
      await page
        .getByRole('button', { name: 'Continue to DISC', exact: true })
        .click();
      const answers = [
        'I took responsibility for a deadline by prioritizing fixes and delivering the first milestone.',
        'I explained a prototype to the team and invited feedback before proposing the change.',
        'I kept a steady schedule and supported a teammate through a difficult transition.',
        'I checked the requirements, tested the database changes and documented the results.',
      ];
      for (let i = 0; i < 12; i++) {
        const result = await turn;
        expect(result.ok()).toBe(true);
        if ((await result.json()).complete) break;
        await page.locator('#disc-answer').fill(answers[i % answers.length]);
        turn = responseFor('disc/advance');
        await page
          .getByRole('button', { name: 'Continue DISC', exact: true })
          .click();
      }
      const proposed = await analysis;
      expect(proposed.ok()).toBe(true);
      expect((await proposed.json()).topics.length).toBeGreaterThan(0);
      const confirmed = responseFor('confirm');
      await page
        .getByRole('button', { name: /confirm & create topics/i })
        .click();
      expect((await (await confirmed).json()).topics.length).toBeGreaterThan(0);
      await expect(page).toHaveURL(/\/topics$/);
    });

    test('exports and erases only the active opportunity profile interview history', async ({
      page,
      browser,
      baseURL,
    }) => {
      test.setTimeout(300000);
      const headers = LEADS_HEADERS;
      const exportPath = '/api/leads/personal-data/export';
      const retention = '/api/leads/personal-data/retention';
      const read = async (client: Page) => {
        const response = await client.request.get(exportPath, { headers });
        expect(response.status()).toBe(200);
        expect(response.headers()['cache-control']).toContain('no-store');
        return response.json();
      };
      const interview = async (client: Page, skill: string) => {
        const response = await client.request.post(
          '/api/leads/onboarding/confirm',
          {
            headers,
            data: {
              topics: [],
              profile: {
                serviceOffer: 'Engineer',
                skills: [skill],
                resumeDerivedSkills: [skill],
                resumeParseSummary: 'Experienced in ' + skill,
                certifications: [],
                industries: [],
                problemsSolved: [],
                outcomes: [],
                leadSignalTypes: [],
              },
              discTranscript: [{ role: 'user', text: skill }],
            },
          }
        );
        expect(response.status()).toBe(201);
      };
      await registerUser(page);
      const other = await browser.newPage({ baseURL });
      try {
        await registerUser(other);
        await interview(other, 'Python');
        await interview(page, 'Go');
        await interview(page, 'TypeScript');
        const created = await page.request.post('/api/leads', {
          headers,
          data: {
            name: 'TypeScript Engineer',
            source: 'other',
            company: 'Example Studio',
            notes: 'Saved note',
          },
        });
        expect(created.status()).toBe(201);
        const { id } = await created.json();
        for (let version = 1; version <= 2; version++) {
          const draft = await page.request.post(
            '/api/leads/' + id + '/application/generate',
            { headers, data: {} }
          );
          expect(draft.status()).toBe(201);
          expect((await draft.json()).version).toBe(version);
        }
        const denied = await page.request.post(retention, {
          headers,
          data: { action: 'erase' },
        });
        expect(denied.status()).toBe(400);
        await page.goto('/settings');
        const download = page.waitForEvent('download', { timeout: 10000 });
        await page
          .getByRole('button', { name: 'Download my data' })
          .click({ timeout: 10000 });
        const file = await download;
        const archive = JSON.parse(
          await readFile((await file.path())!, 'utf8')
        );
        await file.delete();
        expect(archive.interviews).toHaveLength(2);
        expect(archive.applications).toHaveLength(2);
        expect(
          archive.interviews.map(
            (row: { profile: { skills: string[] } }) => row.profile.skills[0]
          )
        ).toEqual(['TypeScript', 'Go']);
        const trim = page.getByRole('button', {
          name: 'Remove older versions',
          exact: true,
        });
        await trim.click();
        await page
          .getByRole('button', { name: 'Cancel', exact: true })
          .click({ timeout: 5000 });
        expect((await read(page)).interviews).toHaveLength(2);
        const remove = async (name: string) => {
          await page.getByRole('button', { name, exact: true }).click();
          const saved = page.waitForResponse(
            (response) => response.url().endsWith(retention),
            { timeout: 10000 }
          );
          await page
            .getByRole('button', { name: 'Confirm removal' })
            .click({ timeout: 5000 });
          expect((await saved).status()).toBe(200);
          return read(page);
        };
        const latest = await remove('Remove older versions');
        expect(latest.interviews).toHaveLength(1);
        expect(latest.interviews[0].profile.skills).toEqual(['TypeScript']);
        expect(
          latest.applications.map((draft: { version: number }) => draft.version)
        ).toEqual([2]);
        const cleared = await remove('Erase interviews and documents');
        expect(cleared).toMatchObject({
          interviews: [],
          applications: [],
          qualifications: [],
        });
        expect(cleared.leads[0].notes).toBe('Saved note');
        const replay = await page.request.post(retention, {
          headers,
          data: {
            action: 'erase',
            confirm: true,
            profileId: (await read(other)).interviews[0].profileId,
          },
        });
        expect(await replay.json()).toEqual({
          interviews: 0,
          applications: 0,
          qualifications: 0,
        });
        expect((await read(other)).interviews[0].profile.skills).toEqual([
          'Python',
        ]);
      } finally {
        await other.close();
      }
    });

    test('live Jobicy discovery preserves edits, application exports and profile isolation', async ({
      page,
      context,
      browser,
      baseURL,
    }) => {
      test.skip(
        process.env['OC_LIVE_DISCOVERY'] !== 'true',
        'Requires a disposable stack and Jobicy access'
      );
      test.setTimeout(600000);
      const email = await registerUser(page);
      const headers = LEADS_HEADERS;
      await page.goto('/onboarding');
      await expect(
        page.getByRole('heading', { name: 'Finish your onboarding interview' })
      ).toBeVisible();
      const feed = await fetch(
        'https://jobicy.com/api/v2/remote-jobs?count=100',
        { signal: AbortSignal.timeout(15000) }
      );
      expect(feed.ok).toBe(true);
      const job = (await feed.json()).jobs.find(
        (entry: { jobTitle: string; url: string }) =>
          entry.jobTitle?.length > 16 &&
          entry.url?.startsWith('https://jobicy.com/')
      );
      expect(job).toBeTruthy();
      const discover = async (client: Page) => {
        const confirm = await client.request.post(
          '/api/leads/onboarding/confirm',
          {
            headers,
            data: {
              profile: {
                professionalTitle: 'Software Engineer',
                serviceOffer: 'Software engineering',
                yearsExperience: '5',
                skills: ['TypeScript'],
                resumeDerivedSkills: ['TypeScript'],
                resumeDerivedExperience: ['Built TypeScript applications'],
                certifications: [],
                idealCustomer: 'Engineering teams',
                companySizeTarget: [],
                industries: ['Software'],
                problemsSolved: [],
                outcomes: [],
                budgetRange: [],
                geographicFocus: 'Remote',
                salesApproach: 'Direct',
                outreachMethod: [],
                communicationStyle: 'Direct',
                leadSignalTypes: [],
                excludedCompanies: [],
                excludedIndustries: [],
                currentStep: 4,
              },
              topics: [
                {
                  name: job.jobTitle,
                  keywords: [job.jobTitle],
                  sources: ['jobicy'],
                  discoveryIntent: 'job-openings',
                  enabled: true,
                },
              ],
            },
          }
        );
        expect(confirm.status()).toBe(201);
        const topicId = (await confirm.json()).topics[0].id;
        const read = async () => {
          const result = await client.request.get('/api/leads?source=jobicy', {
            headers,
          });
          expect(result.status()).toBe(200);
          return (await result.json()).filter(
            (entry: { originalPostingUrl: string }) =>
              entry.originalPostingUrl === job.url
          );
        };
        const wait = async () => {
          await expect
            .poll(
              async () => {
                const status = await client.request.get(
                  `/api/leads/topics/${topicId}/discovery-status`,
                  { headers }
                );
                return (await status.json()).status;
              },
              { timeout: 30000, intervals: [500, 1000, 2000] }
            )
            .toBe('completed');
        };
        await wait();
        const matches = await read();
        expect(matches).toHaveLength(1);
        return { lead: matches[0], read, wait, topicId };
      };
      const first = await discover(page);
      expect(first.lead.source).toBe('jobicy');
      const path = '/api/leads/' + first.lead.id;
      const notes = 'Private shortlist note';
      await page.goto('/leads');
      const row = page
        .getByRole('button')
        .filter({
          has: page.locator('.lead-name').filter({ hasText: job.jobTitle }),
        })
        .first();
      await row.getByTitle('Edit').click({ timeout: 10000 });
      await page.locator('#lead-notes').fill(notes);
      await page.locator('#lead-status').selectOption('qualified');
      const saved = page.waitForResponse(
        (response) =>
          new URL(response.url()).pathname === path &&
          ['PATCH', 'PUT'].includes(response.request().method()),
        { timeout: 10000 }
      );
      await page.getByRole('button', { name: 'Save Changes' }).click();
      expect((await saved).status()).toBe(200);
      const retry = await page.request.post(
        '/api/leads/topics/' + first.topicId + '/discover',
        { headers }
      );
      expect(retry.status()).toBe(200);
      await first.wait();
      expect(await first.read()).toEqual([
        expect.objectContaining({
          id: first.lead.id,
          notes,
          status: 'qualified',
        }),
      ]);
      const generated = await page.request.post(
        path + '/application/generate',
        { headers, data: {} }
      );
      expect(generated.status()).toBe(201);
      const draft = await generated.json();
      expect(draft.leadId).toBe(first.lead.id);
      if (process.env['OC_REQUIRE_MODEL'] === 'true')
        expect(draft.modelGenerated).toBe(true);
      const other = await browser.newPage({ baseURL });
      try {
        await registerUser(other);
        for (const suffix of [
          '',
          '/application/export?kind=resume&format=docx',
        ]) {
          const denied = await other.request.get(path + suffix, { headers });
          expect([403, 404]).toContain(denied.status());
        }
        const second = await discover(other);
        expect(second.lead.id).not.toBe(first.lead.id);
        expect(second.lead.notes).not.toContain(notes);
      } finally {
        await other.close();
      }
      await page.goto('about:blank');
      const logout = await page.request.post('/api/authentication/logout', {
        headers,
        data: {},
      });
      expect(logout.ok()).toBe(true);
      await context.clearCookies();
      expect((await page.request.get(path, { headers })).status()).toBe(401);
      const login = await page.request.post('/api/authentication/login', {
        headers,
        data: { email, password: TEST_PASSWORD },
      });
      expect(login.status()).toBe(201);
      expect(await first.read()).toEqual([
        expect.objectContaining({ id: first.lead.id, notes }),
      ]);
      await page.goto('/leads');
      await page
        .locator('.lead-name')
        .filter({ hasText: job.jobTitle })
        .first()
        .click({ timeout: 10000 });
      const modal = page.locator('app-lead-detail-modal');
      await expect(modal.getByRole('link', { name: job.url })).toBeVisible();
      for (const [label, entry] of [
        ['Resume (.docx)', 'word/document.xml'],
        ['Resume (.odt)', 'content.xml'],
        ['Cover letter (.docx)', 'word/document.xml'],
        ['Cover letter (.odt)', 'content.xml'],
      ]) {
        const download = page.waitForEvent('download', { timeout: 10000 });
        await modal.getByText(label, { exact: true }).click();
        const file = await download;
        const xml = execFileSync('unzip', ['-p', (await file.path())!, entry], {
          encoding: 'utf8',
        });
        expect(xml).toContain(
          entry === 'content.xml' ? '<office:body>' : '<w:body>'
        );
        if (label.startsWith('Resume')) expect(xml).toContain('TypeScript');
        else
          expect(
            draft.coverLetter.opening || draft.coverLetter.body.join(' ')
          ).toBeTruthy();
        expect(xml).not.toMatch(
          /\b[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}\b/i
        );
        await file.delete();
      }
      const removed = await page.request.delete(path, { headers });
      expect(removed.status()).toBe(200);
      const history = await page.request.get(path + '/application/history', {
        headers,
      });
      expect(await history.json()).toEqual([]);
      const downloadAfterDelete = await page.request.get(
        path + '/application/export?kind=resume&format=docx',
        { headers }
      );
      expect(downloadAfterDelete.status()).toBe(404);
    });

    /**
     * `/topics` is gated on having finished onboarding, and the gate is
     * satisfied by owning at least one topic. Creating one through the API is
     * enough — driving the whole interview would make these tests depend on a
     * running model for something they do not actually assert.
     */
    const seedTopic = async (page: Page) => {
      await registerUser(page);
      const response = await page.request.post('/api/leads/topics', {
        headers: LEADS_HEADERS,
        data: {
          name: 'E2E seed topic',
          keywords: ['angular'],
          enabled: false,
        },
      });
      expect(
        response.status(),
        `Topic seeding failed: ${await response.text()}`
      ).toBe(201);
    };

    test('release layout for signed-in screens', async ({ page }) => {
      test.setTimeout(120000);
      await seedTopic(page);
      for (const route of ['/topics', '/settings', '/leads'])
        await auditLayout(page, route);
    });
    test('release layout for onboarding', async ({ page }) => {
      test.setTimeout(90000);
      await registerUser(page);
      await auditLayout(page, '/onboarding');
    });

    test('the topics page offers only usable sources', async ({ page }) => {
      await seedTopic(page);
      await page.goto('/topics');
      await page.getByRole('button', { name: /add topic/i }).click();

      const sources = page.locator('.source-selector').first();
      await expect(sources).toBeVisible({ timeout: 15000 });

      // Retired sources must not be offerable for a new topic.
      for (const retired of [
        'Indeed',
        'Clutch',
        'JustRemote',
        'The Muse',
        'OpenStreetMap',
      ]) {
        await expect(sources.getByText(retired, { exact: true })).toHaveCount(
          0
        );
      }
      // Replacements from workstream D should be.
      for (const active of ['Arbeitnow', 'Remotive', 'Jobicy']) {
        await expect(sources.getByText(active, { exact: true })).toHaveCount(1);
      }
    });

    test('dream companies are presented separately from broad sources', async ({
      page,
    }) => {
      await seedTopic(page);
      await page.goto('/topics');
      await page.getByRole('button', { name: /add topic/i }).click();

      const panel = page.locator('.aspirational-group');
      await expect(panel).toBeVisible({ timeout: 15000 });
      await expect(panel).toContainText('Long shots');
      await expect(panel.getByText(/Greenhouse/)).toBeVisible();
    });

    test('the intro step is a fill-in composer, not a bare textarea', async ({
      page,
    }) => {
      await registerUser(page);
      await page.goto('/onboarding');

      // The resume upload is step 1 now, so the intro sits behind it. Skipping
      // has to remain a real way through for anyone without a resume.
      await page.getByRole('button', { name: /skip for now/i }).click();

      const composer = page.locator('app-mad-lib-composer');
      // The scaffold must stay visible rather than living in a placeholder.
      await expect(composer).toBeVisible({ timeout: 20000 });
      await expect(composer).toContainText('I am a');
      await expect(
        page.getByRole('button', { name: /write it as a paragraph/i })
      ).toBeVisible();
    });
  });
});
