import AxeBuilder from '@axe-core/playwright';
import { expect, test, type APIResponse } from '@playwright/test';
import { registerAndSignIn } from './forge-account.fixture';

async function expectApiSuccess(response: APIResponse) {
  const error = !response.ok() ? await response.json().catch(() => null) : null;
  expect(
    response.ok(),
    `HTTP ${response.status()}: ${error?.message ?? response.statusText()}`
  ).toBe(true);
}

test.describe('Forge project CRUD', () => {
  test('an authenticated planner creates, reads, updates, and deletes a project', async ({
    page,
    context,
    browser,
  }) => {
    // This journey covers projects, tasks, notes, risks, reminders and sharing.
    // Leave room for the complete flow on a two-core CI runner.
    test.setTimeout(90_000);
    const proveLiveAssistant = process.env['FORGE_LIVE_ASSISTANT'] === 'true';
    const proveModelOutage =
      process.env['FORGE_LIVE_ASSISTANT_OUTAGE'] === 'true';
    const proveLiveDrafts =
      process.env['FORGE_LIVE_ASSISTANT_DRAFTS'] === 'true';
    const proveDraftTimeout =
      process.env['FORGE_LIVE_ASSISTANT_DRAFT_TIMEOUT'] === 'true';
    const proveLiveReminder = process.env['FORGE_LIVE_REMINDER'] === 'true';
    const mailbox = process.env['FORGE_TEST_MAILBOX'];
    const screenshotDir = process.env['FORGE_SCREENSHOT_DIR'];
    if (
      proveLiveAssistant ||
      proveModelOutage ||
      proveLiveDrafts ||
      proveDraftTimeout ||
      proveLiveReminder
    )
      test.setTimeout(230_000);
    const suffix = `${Date.now()}-${test.info().parallelIndex}`;
    const email = `forge-project-${suffix}@example.test`;
    const password = 'Password123!';
    const projectName = `Launch plan ${suffix}`;
    const updatedProjectName = `Launch plan revised ${suffix}`;
    const description = proveLiveDrafts
      ? 'Launch a simple app. Run a usability session before launch. The session needs recruiting participants and preparing a feedback form.'
      : 'A project created by the authenticated Forge planner.';
    const updatedDescription =
      'The planner updated this project through Forge.';

    await registerAndSignIn(page, email, password);

    const forgeOrigin = new URL(page.url()).origin;
    const sessionCookie = (await context.cookies(forgeOrigin)).find(
      (cookie) => cookie.name === 'ot_session'
    );
    expect(sessionCookie).toEqual(
      expect.objectContaining({
        domain: new URL(forgeOrigin).hostname,
        httpOnly: true,
        path: '/',
      })
    );

    await page.goto('/projects?tab=active');
    await expect(page).toHaveURL(/\/projects\?tab=active$/);
    await expect(page.getByRole('main')).toBeVisible();
    await page.reload();
    await expect(page).toHaveURL(/\/projects\?tab=active$/);
    await expect(page.getByRole('main')).toBeVisible();
    const createProject = page
      .getByRole('button', { name: /^(Create|Create New Project)$/ })
      .first();
    await expect(createProject).toBeVisible();
    const noProjectRegion = page.locator('.no-project-content');
    if (await noProjectRegion.isVisible()) {
      await expect(
        noProjectRegion.getByRole('heading', { name: 'No Project Selected' })
      ).toBeVisible();
      await expect(
        noProjectRegion.getByText(
          'Please select or create a project to view details.',
          { exact: true }
        )
      ).toBeVisible();
    }
    await createProject.click();
    await page
      .locator('lib-text-input[formControlName="projectName"] input')
      .fill(projectName);
    await page
      .locator('lib-text-area[formControlName="projectDescription"] textarea')
      .fill(description);
    await page.getByRole('button', { name: 'Submit' }).click();
    await expect(page).toHaveURL(/[?&]project=[^&]+/);
    await page.reload();
    await expect(
      page.getByRole('heading', { name: `Project Overview: ${projectName}` })
    ).toBeVisible();

    const projectId = new URL(page.url()).searchParams.get('project');
    const headers = { Origin: forgeOrigin, 'x-ot-appscope': 'forgeofwill' };
    await page.getByRole('button', { name: /Unresolved Tasks/ }).click();
    await page.getByRole('button', { name: /Add Task/ }).click();
    const newTask = page.getByRole('alertdialog', { name: 'Add Task' });
    await newTask
      .getByRole('textbox', { name: 'Title' })
      .fill('Sketch the first screen');
    await newTask
      .getByRole('textbox', { name: 'Description' })
      .fill('Draw the first screen on paper in ten minutes.');
    const savedTask = page.waitForResponse(
      (response) =>
        response.url().endsWith('/api/project-planning/tasks') &&
        response.request().method() === 'POST'
    );
    await newTask.getByRole('button', { name: 'Save', exact: true }).click();
    const taskResponse = await savedTask;
    expect(taskResponse.ok(), await taskResponse.text()).toBeTruthy();
    const task = await taskResponse.json();
    await page.goto(`/projects?project=${projectId}&task=${task.id}`);
    await expect(page.getByRole('heading', { name: task.title })).toBeVisible();
    await page.getByLabel('Task status').selectOption('IN_PROGRESS');
    await expect(page.getByText('Task updated successfully')).toBeVisible();
    await page.reload();
    await expect(page.getByLabel('Task status')).toHaveValue('IN_PROGRESS');
    if (screenshotDir) {
      await page
        .locator('otui-card')
        .filter({
          has: page.getByRole('heading', { name: task.title, exact: true }),
        })
        .last()
        .screenshot({ path: `${screenshotDir}/task-and-reminder.png` });
    }
    await page.goto(`/projects?project=${projectId}&task=${projectId}`);
    await expect(
      page.getByText('Task unavailable', { exact: true })
    ).toBeVisible();
    const returnToProject = page.getByRole('button', {
      name: 'Return to project overview',
    });
    await returnToProject.focus();
    await page.keyboard.press('Enter');
    await expect(page).not.toHaveURL(/[?&]task=/);
    await expect(page.getByText('Pick up where you left off')).toBeVisible();
    await page.getByRole('link', { name: task.title, exact: true }).click();
    await expect(page.getByLabel('Task status')).toHaveValue('IN_PROGRESS');

    await page.goBack();
    await expect(page.getByText('Pick up where you left off')).toBeVisible();
    await page.goForward();
    await expect(
      page.getByRole('heading', { name: task.title, exact: true })
    ).toBeVisible();
    await expect(page.getByLabel('Task status')).toHaveValue('IN_PROGRESS');

    await page.route('**/ai-act/stream', (route) => route.abort(), {
      times: 1,
    });
    const coaching = page.getByRole('button', {
      name: 'Break this down with the assistant',
    });
    await coaching.click();
    const assistant = page.getByRole('dialog', { name: 'Assistant' });
    await expect(
      assistant.getByText('The assistant could not be reached.')
    ).toBeVisible();
    await assistant.press('Escape');
    await expect(assistant).toBeHidden();
    await expect(coaching).toBeEnabled();
    await expect(page.getByLabel('Task status')).toHaveValue('IN_PROGRESS');

    if (proveLiveAssistant || proveModelOutage) {
      const response = page.waitForResponse(
        (entry) => entry.url().endsWith('/ai-act/stream'),
        { timeout: 100_000 }
      );
      await page
        .getByRole('button', { name: 'Break this down with the assistant' })
        .click();
      await expect(
        page.getByRole('dialog', { name: 'Assistant' })
      ).toBeVisible();
      const stream = await response;
      expect(stream.ok(), `Assistant stream HTTP ${stream.status()}`).toBe(
        true
      );
      const events = (await stream.text())
        .trim()
        .split('\n')
        .map((line) => JSON.parse(line));
      const completed = events.find((event) => event.type === 'done');
      if (proveModelOutage) {
        const fallback = `What is one small part of “${task.title}” you could start in ten minutes?`;
        expect(completed?.result?.said).toBe(fallback);
        expect(completed?.result?.used).toEqual([]);
        expect(completed?.result?.awaitingApproval).toBe(false);
        await expect(
          assistant.getByText(fallback, { exact: true })
        ).toBeVisible();
      } else {
        expect(
          events.some((event) => event.type === 'text' && event.chunk)
        ).toBe(true);
        expect(completed?.result?.unavailable).toBeFalsy();
        expect(completed?.result?.model).toBe('llama3.2:3b');
        expect(completed?.result?.used).toEqual([]);
        expect(completed?.result?.said).toMatch(/sketch|screen|paper/i);
      }
      await assistant.press('Escape');
      await expect(page.getByLabel('Task status')).toHaveValue('IN_PROGRESS');
    }

    if (proveLiveDrafts || proveDraftTimeout) {
      const review = page.locator('lib-ai-change-review');
      const generationStarted = Date.now();
      const requestedDrafts = page.waitForResponse(
        (response) => response.url().endsWith('/ai-proposals'),
        { timeout: 90_000 }
      );
      await review.getByRole('button', { name: 'Ask for suggestions' }).click();
      const response = await requestedDrafts;
      expect(response.ok()).toBe(true);
      const result = await response.json();
      if (proveDraftTimeout) {
        expect(result.changes).toEqual([]);
        expect(result.unavailable).toBe(
          'Suggestions could not be generated just now.'
        );
        await expect(
          page.getByText(result.unavailable, { exact: true })
        ).toBeVisible();
        await expect(
          review.getByRole('button', { name: 'Ask for suggestions' })
        ).toBeEnabled();
      } else {
        expect(result.unavailable).toBeFalsy();
        expect(result.changes?.length).toBeGreaterThan(1);
        const generatedTask = result.changes.find(
          (change: { operation: string }) => change.operation === 'task.create'
        );
        expect(generatedTask).toBeDefined();
        const card = review.locator('article').filter({
          hasText: generatedTask.payload.title,
        });
        await expect(
          card
            .locator('dd')
            .getByText(generatedTask.payload.title, { exact: true })
        ).toBeVisible();
        await card.getByRole('button', { name: 'Approve and do it' }).click();
        await expect(card).toHaveCount(0);
        const repeat = await page.request.patch(
          `/api/project-planning/projects/ai-changes/${generatedTask.id}`,
          { headers, data: { status: 'APPROVED' } }
        );
        expect(repeat.status()).toBe(409);
        const persisted = await page.request.get(
          `/api/project-planning/projects/${projectId}`,
          { headers }
        );
        await expectApiSuccess(persisted);
        const generatedTasks = (await persisted.json()).tasks.filter(
          (entry: { title: string }) =>
            entry.title === generatedTask.payload.title
        );
        expect(generatedTasks).toHaveLength(1);
        const { projectId: _projectId, ...expectedTask } =
          generatedTask.payload;
        expect(generatedTasks[0]).toMatchObject(expectedTask);
        await review
          .getByRole('button', { name: 'Reject', exact: true })
          .first()
          .click();
        await expect(review.getByText('Not done yet')).toHaveCount(
          result.changes.length - 2
        );
        await test.info().attach('live-proposal-result', {
          contentType: 'application/json',
          body: JSON.stringify({
            projectTitle: projectName,
            taskTitle: generatedTask.payload.title,
            elapsedMs: Date.now() - generationStarted,
            proposals: result.changes.length,
            exactTaskSavedOnce: true,
          }),
        });
      }
      await expect(page.getByLabel('Task status')).toHaveValue('IN_PROGRESS');
    }

    await page.getByLabel('Remind me at (local time)').fill('2030-05-03T10:00');
    await page.getByRole('button', { name: 'Email me a reminder' }).click();
    await expect(
      page
        .locator('app-task-reminder')
        .getByText('Email scheduled for', { exact: false })
    ).toBeVisible();
    await page.reload();
    await expect(
      page.getByRole('button', { name: 'Reschedule email' })
    ).toBeVisible();
    await page.getByLabel('Remind me at (local time)').fill('2030-05-04T10:00');
    await page.getByRole('button', { name: 'Reschedule email' }).click();
    await expect(
      page.getByText(/Email scheduled for May 4, 2030/)
    ).toBeVisible();
    await page.getByRole('button', { name: 'Cancel reminder' }).click();
    await expect(
      page.getByRole('button', { name: 'Cancel reminder' })
    ).toHaveCount(0);

    if (proveLiveReminder) {
      const reminderUrl = `/api/project-planning/tasks/${task.id}/reminder`;
      const pending = await page.request.post(reminderUrl, {
        headers,
        data: { remindAt: new Date(Date.now() + 7_000).toISOString() },
      });
      await expectApiSuccess(pending);
      expect((await pending.json()).id).toBeTruthy();
      await expect
        .poll(
          async () => {
            const response = await page.request.get(reminderUrl, { headers });
            await expectApiSuccess(response);
            const body = await response.text();
            return body ? JSON.parse(body) : null;
          },
          { timeout: 50_000, intervals: [2_000] }
        )
        .toBeNull();

      if (mailbox) {
        const search = new URL('/api/v1/search', mailbox);
        search.searchParams.set('query', `to:${email}`);
        const results = await page.request.get(search.toString());
        await expectApiSuccess(results);
        const { messages } = await results.json();
        const reminders = messages.filter(
          ({ Subject }: { Subject: string }) =>
            Subject === 'Your Forge of Will task reminder'
        );
        expect(reminders).toHaveLength(1);
        const message = await page.request.get(
          new URL(`/api/v1/message/${reminders[0].ID}`, mailbox).toString()
        );
        await expectApiSuccess(message);
        expect((await message.json()).Text).toContain(
          `/projects?project=${projectId}&task=${task.id}`
        );
      }
    }

    await page.setViewportSize({ width: 375, height: 667 });
    await expect(page.getByLabel('Task status')).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth
        )
      )
      .toBe(true);
    const taskControls = await new AxeBuilder({ page })
      .include('app-projects lib-select')
      .include('app-task-reminder')
      .analyze();
    expect(
      taskControls.violations.map(({ id, nodes }) => ({
        id,
        controls: nodes.map(({ target }) => target),
      }))
    ).toEqual([]);
    await page.setViewportSize({ width: 1280, height: 720 });

    await page.getByRole('button', { name: /Unresolved Tasks/ }).click();
    await expect(
      page.locator('lib-ag-tasks-table').getByText(task.title, { exact: true })
    ).toBeVisible();
    await page.getByRole('button', { name: 'Kanban View' }).click();
    await expect(
      page.locator('lib-task-kanban').getByRole('heading', { name: task.title })
    ).toBeVisible();
    await page.getByRole('button', { name: 'Calendar View' }).click();
    await expect(
      page.locator('lib-task-calendar').getByText(task.title, { exact: true })
    ).toBeVisible();
    await page.locator('otui-button.close-button button').click();

    const timer = page.locator('lib-task-time-panel article').filter({
      has: page.getByText(task.title, { exact: true }),
    });
    await timer.getByRole('button', { name: 'Start Timer' }).click();
    await expect(
      timer.getByRole('button', { name: 'Stop Timer' })
    ).toBeVisible();
    await page.reload();
    await timer.getByRole('button', { name: 'Stop Timer' }).click();
    await expect(
      timer.getByRole('button', { name: 'Start Timer' })
    ).toBeVisible();
    const entries = await page.request.post(
      '/api/project-planning/task-time-entries/query',
      {
        headers,
        data: { taskId: task.id },
      }
    );
    await expectApiSuccess(entries);
    expect(await entries.json()).toEqual([
      expect.objectContaining({
        task: expect.objectContaining({ id: task.id }),
        startTime: expect.any(String),
        endTime: expect.any(String),
      }),
    ]);

    const riskDescription = 'The paper prototype may be hard to read.';
    await page.getByRole('button', { name: /Unresolved Risks/ }).click();
    await page.getByRole('button', { name: /Add Risk/ }).click();
    const riskDialog = page.getByRole('alertdialog', { name: 'Add Risk' });
    await riskDialog
      .getByRole('textbox', { name: 'Description' })
      .fill(riskDescription);
    await riskDialog
      .locator('lib-select[formControlName="impact"] select')
      .selectOption('MEDIUM');
    await riskDialog
      .locator('lib-select[formControlName="likelihood"] select')
      .selectOption('LIKELY');
    if (screenshotDir) {
      await riskDialog.screenshot({ path: `${screenshotDir}/add-risk.png` });
    }
    await riskDialog.getByRole('button', { name: 'Submit' }).click();
    await expect(page.getByText('Risk created successfully')).toBeVisible();
    await page.locator('otui-button.close-button button').click();

    const changeDescription = 'Add a keyboard review to the launch plan.';
    await page.getByRole('button', { name: /Pending Changes/ }).click();
    await page.getByRole('button', { name: /Add Change/ }).click();
    const changeDialog = page.getByRole('alertdialog', { name: 'Add Change' });
    await changeDialog
      .getByRole('textbox', { name: 'Change Description' })
      .fill(changeDescription);
    await changeDialog.locator('input[type="date"]').fill('2026-12-31');
    await changeDialog.getByRole('button', { name: 'Submit' }).click();
    await expect(page.getByText('Change created successfully')).toBeVisible();
    await page.locator('otui-button.close-button button').click();

    const journalEntry = 'Reviewed the sketch and picked the next step.';
    await page.getByRole('button', { name: /Add Journal Entry/ }).click();
    const journalDialog = page.getByRole('alertdialog', {
      name: 'Add Journal Entry',
    });
    await journalDialog
      .getByRole('textbox', { name: 'Journal Entry' })
      .fill(journalEntry);
    await journalDialog.getByRole('button', { name: 'Submit' }).click();
    await expect(
      page.getByText('Journal entry created successfully')
    ).toBeVisible();

    const savedProjectResponse = await page.request.get(
      `/api/project-planning/projects/${projectId}`,
      { headers }
    );
    await expectApiSuccess(savedProjectResponse);
    expect(await savedProjectResponse.json()).toMatchObject({
      risks: [expect.objectContaining({ description: riskDescription })],
      changes: [expect.objectContaining({ changeDescription })],
      journalEntries: [expect.objectContaining({ content: journalEntry })],
    });

    const proposals = `/api/project-planning/projects/${projectId}/ai-changes`;
    const approvedDraft = 'Sketch the first screen on paper.';
    const rejectedDraft = 'Redesign every screen this week.';
    const proposeNote = async (content: string) => {
      const response = await page.request.post(proposals, {
        headers,
        data: {
          operation: 'taskNote.create',
          payload: { taskId: task.id, content },
          reason: 'Try a concrete next step.',
        },
      });
      await expectApiSuccess(response);
      return response.json();
    };
    const approved = await proposeNote(approvedDraft);
    await proposeNote(rejectedDraft);
    await page.reload();
    const review = page.locator('lib-ai-change-review');
    const approveCard = review
      .locator('article')
      .filter({ hasText: approvedDraft });
    const rejectCard = review
      .locator('article')
      .filter({ hasText: rejectedDraft });
    await expect(
      approveCard.locator('dd').getByText(approvedDraft, { exact: true })
    ).toBeVisible();
    await expect(
      approveCard.locator('dd').getByText(task.title, { exact: true })
    ).toBeVisible();
    if (screenshotDir) {
      await review.screenshot({ path: `${screenshotDir}/approval-review.png` });
    }
    await approveCard
      .getByRole('button', { name: 'Approve and do it' })
      .click();
    await expect(approveCard).toHaveCount(0);
    await rejectCard
      .getByRole('button', { name: 'Reject', exact: true })
      .click();
    await expect(rejectCard).toHaveCount(0);
    const repeatedReview = await page.request.patch(
      `/api/project-planning/projects/ai-changes/${approved.id}`,
      { headers, data: { status: 'APPROVED' } }
    );
    expect(repeatedReview.status()).toBe(409);
    const concurrentDraft = 'Check that the sketch is readable.';
    const concurrent = await proposeNote(concurrentDraft);
    const decisions = await Promise.all(
      Array.from({ length: 2 }, () =>
        page.request.patch(
          `/api/project-planning/projects/ai-changes/${concurrent.id}`,
          {
            headers,
            data: { status: 'APPROVED' },
          }
        )
      )
    );
    expect(decisions.filter((response) => response.ok())).toHaveLength(1);
    expect(
      decisions.filter((response) => response.status() === 409)
    ).toHaveLength(1);

    const rollbackDraft = 'Keep the decision and task note in sync.';
    const proveApprovalRollback =
      process.env['FORGE_TEST_APPROVAL_ROLLBACK'] === 'true';
    if (proveApprovalRollback) {
      const proposal = await proposeNote(rollbackDraft);
      const decisions = `/api/project-planning/projects/ai-changes/${proposal.id}`;
      const interrupted = await page.request.patch(decisions, {
        headers,
        data: {
          status: 'APPROVED',
          reviewNote: 'Forge test transaction rollback',
        },
      });
      expect(interrupted.ok()).toBe(false);
      const proposalsAfterFailure = await page.request.get(proposals, {
        headers,
      });
      await expectApiSuccess(proposalsAfterFailure);
      expect(await proposalsAfterFailure.json()).toContainEqual(
        expect.objectContaining({
          id: proposal.id,
          status: 'PENDING',
          applied: false,
        })
      );
      const notesAfterFailure = await page.request.post(
        '/api/project-planning/task-notes/query',
        {
          headers,
          data: { taskId: task.id },
        }
      );
      await expectApiSuccess(notesAfterFailure);
      expect(await notesAfterFailure.json()).not.toContainEqual(
        expect.objectContaining({ content: rollbackDraft })
      );
      await expectApiSuccess(
        await page.request.patch(decisions, {
          headers,
          data: { status: 'APPROVED' },
        })
      );
    }

    const notes = await page.request.post(
      '/api/project-planning/task-notes/query',
      {
        headers,
        data: { taskId: task.id },
      }
    );
    await expectApiSuccess(notes);
    const savedNotes: { content: string }[] = await notes.json();
    expect(
      savedNotes.filter((note) => note.content === approvedDraft)
    ).toHaveLength(1);
    expect(
      savedNotes.filter((note) => note.content === concurrentDraft)
    ).toHaveLength(1);
    if (proveApprovalRollback) {
      expect(
        savedNotes.filter((note) => note.content === rollbackDraft)
      ).toHaveLength(1);
    }
    expect(savedNotes.some((note) => note.content === rejectedDraft)).toBe(
      false
    );

    const memberContext = await browser.newContext({ baseURL: forgeOrigin });
    try {
      const memberEmail = `forge-member-${suffix}@example.test`;
      const memberPage = await memberContext.newPage();
      await registerAndSignIn(memberPage, memberEmail, password, 'Teammate');
      const resource = `/api/project-planning/projects/${projectId}`;
      expect((await memberPage.request.get(resource, { headers })).ok()).toBe(
        false
      );

      const invitation = await page.request.post(`${resource}/invites`, {
        headers,
        data: { email: memberEmail },
      });
      await expectApiSuccess(invitation);
      await memberPage.goto('/invitations');
      await memberPage.getByRole('button', { name: 'Accept' }).click();
      await expect(memberPage).toHaveURL(
        new RegExp(`[?&]project=${projectId}`)
      );
      const conversation = await memberPage.request.get(
        `${resource}/conversation`,
        { headers }
      );
      await expectApiSuccess(conversation);
      const { id: conversationId } = await conversation.json();
      const chatRoutes = [
        `/api/chat/conversations/id/${conversationId}`,
        `/api/chat/messages/${conversationId}`,
      ];
      for (const route of chatRoutes) {
        await expectApiSuccess(
          await memberPage.request.get(route, { headers })
        );
      }

      const taskUrl = `/projects?project=${projectId}&task=${task.id}`;
      await page.goto(taskUrl);
      const ownerAssignee = page.getByLabel('Assignee', { exact: true });
      await ownerAssignee.selectOption({ label: 'Forge Teammate' });
      await expect(page.getByText('Task updated successfully')).toBeVisible();

      await memberPage.goto(taskUrl);
      await expect(
        memberPage
          .getByLabel('Assignee', { exact: true })
          .locator('option:checked')
      ).toHaveText('Forge Teammate');
      await memberPage.getByLabel('Task status').selectOption('DONE');
      await expect(
        memberPage.getByText('Task updated successfully')
      ).toBeVisible();
      await memberPage.reload();
      await expect(memberPage.getByLabel('Task status')).toHaveValue('DONE');
      await page.reload();
      await expect(page.getByLabel('Task status')).toHaveValue('DONE');
      await expect(ownerAssignee.locator('option:checked')).toHaveText(
        'Forge Teammate'
      );
      await ownerAssignee.selectOption({ label: 'Unassigned' });
      await expect(page.getByText('Task updated successfully')).toBeVisible();
      await memberPage.reload();
      await expect(
        memberPage.getByLabel('Assignee', { exact: true })
      ).toHaveValue('');

      const message = `I can review the sketch ${suffix}`;
      const composer = memberPage.locator('lib-project-conversation');
      await composer.getByPlaceholder('Type a message...').fill(message);
      await composer.locator('.send-button button').click();
      await expect(composer.getByText(message, { exact: true })).toBeVisible();
      await page.reload();
      await expect(
        page
          .locator('lib-project-conversation')
          .getByText(message, { exact: true })
      ).toBeVisible();

      const successor = page.getByLabel('Project successor');
      await successor.selectOption({ label: 'Forge Teammate' });
      await page.getByRole('button', { name: 'Transfer ownership' }).click();
      await expect(
        page.getByText('Project ownership transferred.')
      ).toBeVisible();
      await memberPage.reload();
      const handoff = memberPage.getByLabel('Project successor');
      await handoff.selectOption({ label: 'Forge Planner' });
      const formerOwnerDelete = await page.request.delete(resource, {
        headers,
      });
      expect(formerOwnerDelete.status()).toBe(403);
      await memberPage
        .getByRole('button', { name: 'Transfer ownership' })
        .click();
      await expect(
        memberPage.getByText('Project ownership transferred.')
      ).toBeVisible();
      await page.reload();

      const ownerConversation = page.locator('lib-project-conversation');
      const beforeRemoval = 'Can you add the sketch notes here?';
      await ownerConversation
        .getByPlaceholder('Type a message...')
        .fill(beforeRemoval);
      await ownerConversation.locator('.send-button button').click();
      await expect(
        composer.getByText(beforeRemoval, { exact: true })
      ).toBeVisible();

      const joinedProject = await (
        await memberPage.request.get(resource, { headers })
      ).json();
      expect(joinedProject.members).toHaveLength(1);
      const memberId = joinedProject.members[0];
      const removed = await page.request.delete(
        `${resource}/members/${memberId}`,
        { headers }
      );
      await expectApiSuccess(removed);
      expect((await memberPage.request.get(resource, { headers })).ok()).toBe(
        false
      );
      expect(
        (
          await memberPage.request.get(`${resource}/conversation`, { headers })
        ).ok()
      ).toBe(false);
      for (const route of chatRoutes) {
        const denied = await memberPage.request.get(route, { headers });
        expect([403, 404]).toContain(denied.status());
      }

      const afterRemoval = 'I will share the next draft in this project.';
      await ownerConversation
        .getByPlaceholder('Type a message...')
        .fill(afterRemoval);
      await ownerConversation.locator('.send-button button').click();
      await expect(
        ownerConversation.getByText(afterRemoval, { exact: true })
      ).toBeVisible();
      await expect(
        composer.getByText(afterRemoval, { exact: true }).waitFor({
          state: 'visible',
          timeout: 2_000,
        })
      ).rejects.toThrow(/Timeout/);
    } finally {
      await memberContext.close();
    }

    await page
      .locator('lib-project-selector')
      .getByRole('button', { name: 'Edit', exact: true })
      .click();
    await page
      .locator('lib-text-input[formControlName="projectName"] input')
      .fill(updatedProjectName);
    await page
      .locator('lib-text-area[formControlName="projectDescription"] textarea')
      .fill(updatedDescription);
    await page.getByRole('button', { name: 'Submit' }).click();

    await expect(
      page.getByRole('heading', {
        name: `Project Overview: ${updatedProjectName}`,
      })
    ).toBeVisible();

    await page.reload();
    await expect(
      page.getByRole('heading', {
        name: `Project Overview: ${updatedProjectName}`,
      })
    ).toBeVisible();
    await page
      .locator('lib-project-selector')
      .getByRole('button', { name: 'Edit', exact: true })
      .click();
    const editDialog = page.getByRole('alertdialog', {
      name: 'Edit Project',
    });
    await expect(editDialog).toBeVisible();
    await expect(
      editDialog.locator(
        'lib-text-area[formControlName="projectDescription"] textarea'
      )
    ).toHaveValue(updatedDescription);
    await page.keyboard.press('Escape');
    await expect(editDialog).toBeHidden();

    await page
      .locator('lib-project-selector')
      .getByRole('button', { name: 'Delete', exact: true })
      .click();
    const dialog = page.getByRole('alertdialog', { name: 'Delete Project?' });
    await expect(dialog).toContainText(updatedProjectName);
    await dialog.getByRole('button', { name: 'Delete Project' }).click();

    await expect(page.locator('body')).not.toContainText(updatedProjectName);

    await page.reload();

    await expect(page.getByRole('main')).toBeVisible();
    await expect(page.locator('body')).not.toContainText(updatedProjectName);

    await context.addCookies([
      {
        name: 'ot_session',
        value: 'forged-session-token',
        url: forgeOrigin,
        httpOnly: true,
      },
    ]);
    await page.goto('/projects?tab=active');
    await expect(page).toHaveURL(
      /\/login\?returnUrl=%2Fprojects%3Ftab%3Dactive$/
    );
  });
});
