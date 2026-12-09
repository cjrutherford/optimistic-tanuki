import { expect, test } from '@playwright/test';
import { registerAndSignIn } from './forge-account.fixture';

// Attribute an isolated review server's nonstandard port to the Forge app.
test.use({
  extraHTTPHeaders: {
    'x-ot-app-id': 'forgeofwill',
    'x-ot-appscope': 'forgeofwill',
  },
});

test('a personal coach receives a reviewed specialist finding and remembers only with consent', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await registerAndSignIn(
    page,
    `forge-coach-${Date.now()}@example.test`,
    'Password123!'
  );
  const requests: {
    instruction: string;
    history: unknown[];
    personaId: string;
  }[] = [];
  // Deterministic stream proves UI orchestration, not model quality.
  await page.route('**/ai-act/stream', async (route) => {
    requests.push(route.request().postDataJSON());
    await route.fulfill({
      contentType: 'application/x-ndjson',
      body:
        JSON.stringify({
          type: 'done',
          result: {
            said: '**Keep a watering can** beside the containers.\n\n- Check the soil\n\n```html\n<button>Watered</button>\n```\n\n[Guide](https://example.com/guide)\n\n[unsafe](javascript:alert%281%29)\n\n<img src=x onerror="alert(1)">',
            used: [],
            awaitingApproval: false,
          },
        }) + '\n',
    });
  });
  const bubble = page.locator('lib-ai-assistant-bubble');
  await bubble.locator('button.handle').click();
  await bubble
    .getByRole('button', { name: 'Choose your main coach', exact: true })
    .click();
  const menu = page.locator('lib-persona-selection-menu');
  await expect(menu.locator('.persona-item').nth(1)).toBeVisible();
  const coachName = await menu.locator('.persona-item h3').first().innerText();
  await menu.locator('.persona-item').first().click();
  await expect(
    bubble.getByText(`Your main coach: ${coachName}`, { exact: true })
  ).toBeVisible();
  await bubble
    .getByRole('button', { name: 'Consult a specialist', exact: true })
    .click();
  const specialistName = await menu
    .locator('.persona-item h3')
    .nth(1)
    .innerText();
  await menu.locator('.persona-item').nth(1).click();
  expect(requests).toHaveLength(0);
  await bubble
    .getByLabel('Context to share')
    .fill('Review the watering risk for the first container.');
  await bubble
    .getByRole('button', { name: 'Start consultation', exact: true })
    .click();
  await expect(bubble.locator('.assistant-markdown strong')).toHaveText(
    'Keep a watering can'
  );
  await expect(bubble.locator('.assistant-markdown li')).toHaveText(
    'Check the soil'
  );
  await expect(bubble.locator('.assistant-markdown pre code')).toContainText(
    '<button>Watered</button>'
  );
  await expect(bubble.locator('.assistant-markdown a')).toHaveAttribute(
    'href',
    'https://example.com/guide'
  );
  await expect(bubble.locator('.assistant-markdown img')).toHaveCount(0);
  await expect(bubble.locator('.assistant-markdown button')).toHaveCount(0);
  await expect(
    bubble.getByText(`Specialist consultation: ${specialistName}`, {
      exact: true,
    })
  ).toBeVisible();
  expect(requests).toHaveLength(1);
  expect(requests[0].history).toEqual([]);
  expect(requests[0].instruction).toContain('Review the watering risk');
  await page.screenshot({
    path: test.info().outputPath('specialist-consultation.png'),
  });
  await bubble
    .getByRole('button', { name: `Return to ${coachName}`, exact: true })
    .click();
  await bubble
    .getByLabel('Context to share')
    .fill('Keep the watering can nearby.');
  await bubble
    .getByRole('button', { name: 'Share finding and return', exact: true })
    .click();
  await expect(
    bubble.getByText(`Your main coach: ${coachName}`, { exact: true })
  ).toBeVisible();
  await expect(
    bubble.getByText(
      `Finding shared from ${specialistName}: Keep the watering can nearby.`,
      { exact: true }
    )
  ).toBeVisible();
  await bubble
    .getByText('Private coaching and memory', { exact: true })
    .click();
  await bubble
    .getByRole('button', {
      name: 'Remember coaching on this browser',
      exact: true,
    })
    .click();
  await page.reload();
  await bubble.locator('button.handle').click();
  await expect(
    bubble.getByText(`Your main coach: ${coachName}`, { exact: true })
  ).toBeVisible();
  await expect(
    bubble.getByText(
      `Finding shared from ${specialistName}: Keep the watering can nearby.`,
      { exact: true }
    )
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: test.info().outputPath('main-coach-mobile.png'),
  });
  await bubble
    .getByText('Private coaching and memory', { exact: true })
    .click();
  await bubble
    .getByRole('button', {
      name: 'Stop remembering and erase saved coaching',
      exact: true,
    })
    .click();
  await page.reload();
  await bubble.locator('button.handle').click();
  await expect(
    bubble.getByRole('button', { name: 'Choose your main coach', exact: true })
  ).toBeVisible();
});
