// Run with ts-node and the learning-service tsconfig after building learning.
const { chromium } = require('@playwright/test');
const { coursePreview } = require('./course-preview.cjs');
const assert = require('node:assert/strict');
const { builtInProgramTracks } = require('@optimistic-tanuki/learning-domain');
const tracks = process.argv.includes('--local-practice')
  ? builtInProgramTracks.filter((track) =>
      track.offerings.some((o) => o.outcomeTags.includes('local-practice'))
    )
  : builtInProgramTracks;
assert(tracks.length);
const app = coursePreview(tracks);
const server = app.listen(0, '127.0.0.1');
async function check(browser, track, width) {
  const origin = 'http://127.0.0.1:' + server.address().port;
  const page = await browser.newPage({
    viewport: { width, height: 850 },
    serviceWorkers: 'block',
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.setDefaultTimeout(9000);
  try {
    for (const offering of track.offerings) {
      const route = offering.modules.flatMap((module) =>
        module.lessons.map((lesson) => ({
          lesson,
          url:
            origin +
            '/module/' +
            track.id +
            '/' +
            module.id +
            '/' +
            lesson.id +
            '?offeringId=' +
            offering.id,
        }))
      );
      let checks = 0,
        activities = 0,
        code = 0;
      for (const [index, { lesson, url }] of route.entries()) {
        if (!index) await page.goto(url, { waitUntil: 'domcontentloaded' });
        else await page.locator('nav.lesson-nav a[rel=next]').click();
        await page.waitForFunction(
          (title) =>
            document.querySelector('learning-lesson h1')?.textContent.trim() ===
            title,
          lesson.title
        );
        assert.equal(page.url(), url);
        const state = await page.evaluate(() => {
          const select = (s) => document.querySelector(s);
          const nav = select('nav.lesson-nav');
          return {
            prev: nav?.querySelector('[rel=prev]')?.href,
            next: nav?.querySelector('[rel=next]')?.href,
            last: nav?.querySelector('a:last-child')?.pathname,
            prose: select('otlearn-lesson-prose')?.innerText.trim().length,
            exercise: !!select('section.exercise'),
            exercises: document.querySelectorAll('section.exercise').length,
            editors: document.querySelectorAll(
              'section.exercise learning-code-editor'
            ).length,
            project:
              select('otlearn-activity-answer .kind')?.textContent.trim() ===
              'Independent project',
            projectInstructions: select('otlearn-activity-answer .hint')
              ?.textContent,
            hasAnswer: !!select(
              'otlearn-activity-answer textarea, otlearn-activity-answer input'
            ),
            position: select('learning-lesson header small')
              ?.textContent.replace(/\s+/g, ' ')
              .trim(),
            activity: !!select('otlearn-activity-answer'),
            practice: !!select('aside[aria-label="Practice exercises"]'),
            overflow: document.documentElement.scrollWidth - innerWidth,
          };
        });
        assert.equal(state.prev, route[index - 1]?.url, url);
        assert.equal(state.next, route[index + 1]?.url, url);
        if (index === route.length - 1)
          assert.equal(state.last, '/course/' + offering.id);
        assert(state.prose > 100, url);
        assert.equal(
          state.position,
          'Lesson ' + (index + 1) + ' of ' + route.length,
          url
        );
        if (index === 0 && track.supportedLanguageIds?.length) {
          const prose = page.locator('otlearn-lesson-prose');
          const text = await prose.innerText();
          assert(text.includes('Why learn ' + track.displayName + '?'), url);
          assert(text.includes('How this program runs'), url);
          assert(text.includes('Read the syntax'), url);
          assert((await prose.locator('table tbody tr').count()) >= 3, url);
          const prediction = prose
            .locator('summary')
            .filter({ hasText: 'Check the reasoning' });
          await prediction.press('Enter');
          assert(await prediction.evaluate((el) => el.parentElement.open), url);
        }
        assert.equal(state.editors, state.exercises, url);
        if (state.project)
          assert.match(
            state.projectInstructions,
            /does not collect or grade/,
            url
          );
        else if (state.activity) assert(state.hasAnswer, url);
        assert.equal(state.exercise, state.practice, url);
        assert(state.overflow <= 1, url + ' overflows by ' + state.overflow);
        if (state.exercise) code++;
        else if (state.activity) {
          activities++;
          if (offering.outcomeTags.includes('local-practice')) {
            const prose = page.locator('otlearn-lesson-prose');
            if (lesson.title.startsWith('Independent project')) {
              const reference = prose
                .locator('summary')
                .filter({ hasText: 'Show a reference implementation' });
              await reference.press('Enter');
              assert(
                await reference.evaluate((el) => el.parentElement.open),
                url
              );
            }
            assert.equal(await prose.locator('pre').count(), 2, url);
            const summary = prose
              .locator('details summary')
              .filter({ hasText: 'Compare your result' });
            await summary.press('Enter');
            assert(await summary.evaluate((el) => el.parentElement.open), url);
            assert.equal(
              await page.locator('otlearn-activity-answer input').count(),
              3,
              url
            );
          }
        } else {
          const summary = page
            .locator('otlearn-lesson-prose details summary')
            .filter({ hasText: 'Compare your answer' });
          await summary.focus();
          await summary.press('Enter');
          assert(
            await summary.evaluate(
              (el) =>
                el.parentElement.open && el.parentElement.innerText.length > 40
            ),
            url
          );
          checks++;
        }
      }
      console.log(width, track.id, route.length, { checks, activities, code });
    }
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}
async function main() {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    for (const width of [390, 1280]) {
      for (let i = 0; i < tracks.length; i += 2) {
        const results = await Promise.allSettled(
          tracks.slice(i, i + 2).map((track) => check(browser, track, width))
        );
        for (const result of results)
          if (result.status === 'rejected') {
            console.error(result.reason.stack.slice(0, 550));
            process.exitCode = 1;
          }
      }
    }
  } finally {
    await browser.close();
  }
}
main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => server.close());
