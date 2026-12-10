import { expect, test } from '@playwright/test';
import { registerAndSignIn } from './forge-account.fixture';

type SocketWindow = Window & { forgeTestSockets: WebSocket[] };

test('Forge direct messaging discovers a teammate and stores their conversation', async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(95_000);
  const suffix = Date.now();
  const password = 'Password123!';
  const sender = `Sender${suffix}`;
  const recipient = `Recipient${suffix}`;
  const recipientContext = await browser.newContext({ baseURL });

  try {
    await recipientContext.addInitScript(() => {
      const sockets: WebSocket[] = [];
      (window as SocketWindow).forgeTestSockets = sockets;
      const NativeWebSocket = window.WebSocket;
      window.WebSocket = class extends NativeWebSocket {
        constructor(url: string | URL, protocols?: string | string[]) {
          super(url, protocols);
          if (new URL(String(url)).pathname.startsWith('/socket.io'))
            sockets.push(this);
        }
      };
    });
    const recipientPage = await recipientContext.newPage();
    await registerAndSignIn(
      recipientPage,
      `forge-dm-recipient-${suffix}@example.test`,
      password,
      recipient
    );
    await registerAndSignIn(
      page,
      `forge-dm-sender-${suffix}@example.test`,
      password,
      sender
    );

    await page.goto('/messages/new');
    await page.getByPlaceholder('Search for people...').fill(recipient);
    await page.getByText(`Forge ${recipient}`, { exact: true }).click();
    await expect(page).toHaveURL(/\/messages\?conversation=/);
    await page
      .locator('.contact-name')
      .filter({ hasText: `Forge ${recipient}` })
      .click();

    const message = 'I finished the sketch and am ready for feedback.';
    const composer = page.getByPlaceholder('Type a message...');
    await composer.fill(message);
    await composer.press('Enter');
    await expect(
      page.locator('lib-chat-window').getByText(message, { exact: true })
    ).toBeVisible();

    await recipientPage.goto('/messages');
    await recipientPage
      .locator('.contact-name')
      .filter({ hasText: `Forge ${sender}` })
      .click();
    await expect(
      recipientPage
        .locator('lib-chat-window')
        .getByText(message, { exact: true })
    ).toBeVisible();
    await recipientContext.setOffline(true);
    await recipientPage.evaluate(() => {
      for (const socket of (window as SocketWindow).forgeTestSockets) {
        if (socket.readyState === WebSocket.OPEN)
          socket.close(4000, 'Offline test');
      }
    });
    const reconnecting = recipientPage.getByText('Reconnecting to messages…', {
      exact: true,
    });
    await expect(reconnecting).toBeVisible({ timeout: 40_000 });

    const offlineMessage = 'The second sketch is ready too.';
    await composer.fill(offlineMessage);
    await composer.press('Enter');
    await expect(
      page.locator('lib-chat-window').getByText(offlineMessage, { exact: true })
    ).toBeVisible();

    await recipientContext.setOffline(false);
    await expect(reconnecting).toHaveCount(0, { timeout: 20_000 });
    const received = recipientPage
      .locator('lib-chat-window')
      .getByText(offlineMessage, { exact: true });
    await expect(received).toBeVisible();
    await expect(received).toHaveCount(1);
  } finally {
    await recipientContext.close();
  }
});
