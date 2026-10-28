import { expect, test, type Page } from '@playwright/test';

const APP_ORIGIN = `http://127.0.0.1:${process.env.PLAYWRIGHT_PORT ?? 4179}`;
const APP_PATH = '/askolo-design-system/';

type NetworkAudit = {
  externalRequests: string[];
  nonReadRequests: string[];
};

type AuditCheckpoint = {
  externalRequests: number;
  nonReadRequests: number;
};

const previewTest = test.extend<{ networkAudit: NetworkAudit }>({
  networkAudit: async ({ page }, use) => {
    const audit: NetworkAudit = {
      externalRequests: [],
      nonReadRequests: [],
    };

    await page.route('**/*', async (route) => {
      const request = route.request();
      const url = new URL(request.url());

      if (url.origin !== APP_ORIGIN) {
        audit.externalRequests.push(`${request.method()} ${url.origin}${url.pathname}`);
        await route.abort();
        return;
      }

      if (request.method() !== 'GET' && request.method() !== 'HEAD') {
        audit.nonReadRequests.push(`${request.method()} ${url.pathname}`);
      }

      await route.continue();
    });

    await use(audit);
  },
});

async function openPattern(page: Page, id: string, heading: string) {
  await page.goto(`${APP_PATH}#page=${id}`);
  await expect(
    page.getByRole('heading', { name: heading, exact: true }),
  ).toBeVisible();
  await page.waitForLoadState('networkidle');
}

function checkpoint(audit: NetworkAudit): AuditCheckpoint {
  return {
    externalRequests: audit.externalRequests.length,
    nonReadRequests: audit.nonReadRequests.length,
  };
}

function expectNoExternalSideEffects(
  audit: NetworkAudit,
  beforeInteractions: AuditCheckpoint,
) {
  expect(audit.externalRequests.slice(beforeInteractions.externalRequests)).toEqual([]);
  expect(audit.nonReadRequests.slice(beforeInteractions.nonReadRequests)).toEqual([]);
}

previewTest('registers and loads the ReUI button example in its category', async ({
  page,
}) => {
  await openPattern(page, 'c-button-14', 'Button with an icon on the left');

  await expect(page.getByRole('main').getByText('Actions', { exact: true })).toBeVisible();
  await expect(
    page
      .getByRole('navigation', { name: 'Design system navigation' })
      .getByRole('button', { name: 'Button with an icon on the left' }),
  ).toHaveAttribute('aria-current', 'true');
});

previewTest('renders the Askolo Tunnel motion preview with pause controls', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await openPattern(page, 'askolo-tunnel', 'Askolo Tunnel');

  const navigation = page.getByRole('navigation', {
    name: 'Design system navigation',
  });
  await expect(
    navigation.getByRole('button', { name: 'Askolo Tunnel' }),
  ).toHaveAttribute('aria-current', 'true');

  const canvas = page.locator('canvas.askolo-tunnel-concept');
  await expect(canvas).toBeVisible();
  await expect
    .poll(() => canvas.evaluate((element: HTMLCanvasElement) => element.width))
    .toBeGreaterThan(0);

  for (const width of [390, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(canvas).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      ),
    ).toBe(false);
  }

  const pauseButton = page.getByRole('button', { name: 'Pause animation' });
  await expect(pauseButton).toHaveAttribute('aria-pressed', 'false');
  await pauseButton.focus();
  await page.keyboard.press('Enter');

  const resumeButton = page.getByRole('button', { name: 'Resume animation' });
  await expect(resumeButton).toHaveAttribute('aria-pressed', 'true');
  await resumeButton.focus();
  await page.keyboard.press('Space');
  await expect(pauseButton).toHaveAttribute('aria-pressed', 'false');
});

previewTest('respects reduced-motion preference in the Askolo Tunnel preview', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openPattern(page, 'askolo-tunnel', 'Askolo Tunnel');

  await expect(
    page.getByRole('button', { name: 'Motion reduced by system' }),
  ).toBeDisabled();
  await expect(page.getByRole('status')).toHaveText(
    'Your system reduced-motion preference is enabled, so the animation stays still.',
  );
});

previewTest(
  'registers migrated ReUI examples in their sections and renders each family',
  async ({ page }) => {
    await openPattern(page, 'reui-base-components', 'Base components');

    const navigation = page.getByRole('navigation', {
      name: 'Design system navigation',
    });
    const sectionCounts = [
      ['Actions', 20],
      ['Forms & inputs', 23],
      ['Overlays', 18],
      ['Menus & navigation', 12],
      ['Data display', 23],
      ['Feedback', 12],
      ['Content', 12],
      ['Applied examples', 3],
    ] as const;

    for (const [section, count] of sectionCounts) {
      await expect(
        navigation.getByText(section, { exact: true }).locator('..').getByRole('button'),
      ).toHaveCount(count);
    }

    const examples = [
      {
        id: 'c-button-14',
        heading: 'Button with an icon on the left',
        section: 'Actions',
      },
      {
        id: 'reui-example-c-input-group-2',
        heading: 'Input group 2',
        section: 'Forms & inputs',
      },
      {
        id: 'reui-example-c-button-36',
        heading: 'Button 36',
        section: 'Actions',
      },
      {
        id: 'reui-example-c-alert-dialog-1',
        heading: 'Alert dialog 1',
        section: 'Overlays',
      },
      {
        id: 'reui-example-c-breadcrumb-2',
        heading: 'Breadcrumb 2',
        section: 'Menus & navigation',
      },
      {
        id: 'reui-example-c-avatar-6',
        heading: 'Avatar 6',
        section: 'Data display',
      },
      {
        id: 'reui-example-c-alert-3',
        heading: 'Alert 3',
        section: 'Feedback',
      },
      {
        id: 'reui-example-c-accordion-3',
        heading: 'Accordion 3',
        section: 'Content',
      },
      {
        id: 'reui-example-c-event-calendar-4',
        heading: 'Interactive project calendar',
        section: 'Applied examples',
      },
    ];

    for (const example of examples) {
      await openPattern(page, example.id, example.heading);
      await expect(
        page.getByRole('main').getByText(example.section, { exact: true }),
      ).toBeVisible();
      if (example.id === 'reui-example-c-button-36') {
        for (const brand of [
          'Google',
          'Facebook',
          'Twitter',
          'GitHub',
          'LinkedIn',
          'Instagram',
        ]) {
          await expect(page.getByRole('button', { name: brand })).toBeVisible();
        }
        for (const viewport of [
          { width: 390, height: 874 },
          { width: 768, height: 1024 },
          { width: 1440, height: 1000 },
        ]) {
          await page.setViewportSize(viewport);
          const pageWidth = await page.evaluate(() => ({
            clientWidth: document.documentElement.clientWidth,
            scrollWidth: document.documentElement.scrollWidth,
          }));
          expect(pageWidth.scrollWidth).toBeLessThanOrEqual(pageWidth.clientWidth);
        }
      }
    }
  },
);

previewTest('lists all 22 ReUI base components responsively in one category', async ({
  page,
}) => {
  await openPattern(page, 'reui-base-components', 'Base components');

  const navigation = page.getByRole('navigation', {
    name: 'Design system navigation',
  });
  await expect(navigation.locator(':scope > div > p').first()).toHaveText(
    'ReUI base',
  );
  await expect(
    page.getByRole('main').getByText('ReUI base', { exact: true }),
  ).toBeVisible();
  await expect(
    navigation.getByRole('button', { name: 'Base components' }),
  ).toHaveAttribute('aria-current', 'true');

  const componentTitles = page
    .getByRole('main')
    .locator('[data-slot="card-title"]');
  await expect(componentTitles).toHaveCount(22);
  const titles = await componentTitles.allTextContents();
  expect(new Set(titles).size).toBe(22);
  expect(titles).toEqual(
    expect.arrayContaining(['Alert', 'Kanban', 'Tree', 'Event calendar']),
  );

  const componentGrid = page.getByRole('main').locator('ul');
  for (const viewport of [
    { width: 402, height: 874, columns: 1 },
    { width: 768, height: 1024, columns: 2 },
    { width: 1440, height: 1000, columns: 3 },
  ]) {
    await page.setViewportSize(viewport);
    const pageSize = await page.evaluate(() => ({
      clientWidth: document.documentElement.clientWidth,
      scrollWidth: document.documentElement.scrollWidth,
    }));
    expect(pageSize.scrollWidth).toBeLessThanOrEqual(pageSize.clientWidth);
    const columnCount = await componentGrid.evaluate(
      (grid) => getComputedStyle(grid).gridTemplateColumns.split(' ').length,
    );
    expect(columnCount).toBe(viewport.columns);
  }
});

previewTest('validates event dates and times and redacts private availability', async ({
  page,
  networkAudit,
}) => {
  await openPattern(
    page,
    'content-scheduling',
    'Scheduling and privacy-safe availability',
  );
  const beforeInteractions = checkpoint(networkAudit);
  const reviewEvent = page.getByTestId('button-confirm-event');
  const eventDate = page.getByTestId('input-event-date');
  const startTime = page.getByTestId('input-event-start');
  const endTime = page.getByTestId('input-event-end');

  await expect(reviewEvent).toBeEnabled();
  await eventDate.fill('');
  await expect(reviewEvent).toBeDisabled();
  await eventDate.fill('2030-01-15');

  await startTime.fill('09:00');
  await endTime.fill('08:59');
  await expect(endTime).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByRole('alert')).toContainText(
    'Choose an end time after the start time.',
  );
  await expect(reviewEvent).toBeDisabled();

  await endTime.fill('10:00');
  await expect(endTime).toHaveAttribute('aria-invalid', 'false');
  await expect(reviewEvent).toBeEnabled();

  await page.getByTestId('select-event-repeat').click();
  await page.getByRole('option', { name: 'Every week' }).click();
  const repeatUntil = page.getByTestId('input-event-repeat-until');
  await repeatUntil.fill('2030-01-14');
  await expect(page.getByRole('alert')).toContainText(
    'The repeat end date must be on or after the event date.',
  );
  await expect(reviewEvent).toBeDisabled();

  await repeatUntil.fill('2030-01-16');
  await expect(reviewEvent).toBeEnabled();
  await reviewEvent.click();
  await expect(page.getByRole('alertdialog')).toContainText(
    'Confirm this sample event?',
  );
  await page.getByRole('button', { name: 'Keep editing' }).click();
  await expect(page.getByRole('status')).toContainText('Not saved yet.');

  await reviewEvent.click();
  await page.getByRole('button', { name: 'Confirm and save' }).click();
  await expect(page.getByRole('status')).toContainText(
    'Event saved in this example.',
  );

  const personalAvailability = page.getByTestId('availability-row-personal');
  const familyAvailability = page.getByTestId('availability-row-family');
  await expect(personalAvailability).toHaveText(
    /09:00–10:00\s*·\s*Personal\s*Busy/,
  );
  await expect(familyAvailability).toHaveText(
    /13:00–14:00\s*·\s*Family\s*Busy/,
  );
  await expect(personalAvailability).not.toContainText(/Focus block|Lunch|Dinner/);
  await expect(familyAvailability).not.toContainText(/Focus block|Lunch|Dinner/);

  expectNoExternalSideEffects(networkAudit, beforeInteractions);
});

previewTest('shows invitations as pending, keeps access view-only, and confirms revocation', async ({
  page,
  networkAudit,
}) => {
  await openPattern(page, 'content-spaces-sharing', 'Spaces and view-only sharing');
  const beforeInteractions = checkpoint(networkAudit);
  const email = 'pending-viewer@example.test';

  await page.getByTestId('input-invite-email').fill(email);
  await page.getByTestId('button-invite-member').click();
  const invitation = page.locator('[role="status"]').filter({ hasText: email });
  await expect(invitation).toContainText('Invitation pending');
  await expect(page.getByTestId('input-invite-email')).toHaveValue('');

  await expect(page.getByText('Recipients can view, never edit.')).toBeVisible();
  await expect(page.getByText('Per-view access · always view-only')).toBeVisible();
  const emailAccess = page.getByTestId('switch-access-email');
  await emailAccess.click();
  await expect(emailAccess).toBeChecked();

  const revokeButton = page.getByTestId('button-revoke-access');
  await revokeButton.click();
  const revokeDialog = page.getByRole('alertdialog');
  await expect(revokeDialog).toContainText('Revoke view access?');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(revokeButton).toBeEnabled();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);

  await revokeButton.click();
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: 'Revoke access' })
    .click();
  await expect(revokeButton).toHaveText('Access revoked');
  await expect(revokeButton).toBeDisabled();

  expectNoExternalSideEffects(networkAudit, beforeInteractions);
});

previewTest('keeps assistant recording, retry, email review, and sample send independent', async ({
  page,
  networkAudit,
}) => {
  await openPattern(
    page,
    'content-assistant',
    'Assistant conversation and review',
  );
  const beforeInteractions = checkpoint(networkAudit);

  const talkButton = page.getByTestId('button-tap-to-talk');
  const assistantInput = page.getByTestId('input-assistant-request');
  await talkButton.click();
  await expect(talkButton).toHaveAttribute('aria-pressed', 'true');
  await expect(talkButton).toContainText('Stop listening');
  await talkButton.click();
  await expect(talkButton).toHaveAttribute('aria-pressed', 'false');
  await expect(assistantInput).toHaveValue('');

  await assistantInput.fill('Cancel this sample request');
  await page.getByTestId('button-send-assistant').click();
  const cancelButton = page.getByTestId('button-cancel-assistant');
  await expect(cancelButton).toBeVisible();
  await cancelButton.click();
  await expect(page.getByText('Ready', { exact: true })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'I found a' })).toHaveCount(0);

  await assistantInput.fill('error');
  await page.getByTestId('button-send-assistant').click();
  await expect(page.getByRole('alert')).toContainText(
    'Sample request failed. Edit the request and try again.',
  );
  await assistantInput.fill('Find a focus block');
  await page.getByTestId('button-send-assistant').click();
  const assistantResponse = page
    .getByRole('status')
    .filter({ hasText: 'I found a 09:00–09:45 opening in Work.' });
  await expect(assistantResponse).toBeVisible();
  await expect(page.getByText('Ready for review', { exact: true })).toBeVisible();

  const reviewDraft = page.getByTestId('button-review-email');
  await expect(reviewDraft).toHaveText('Review draft');
  await expect(page.getByTestId('button-send-email')).toHaveCount(0);
  await reviewDraft.click();
  await expect(
    page
      .getByRole('status')
      .filter({ hasText: 'Draft reviewed. Sending still requires confirmation.' }),
  ).toBeVisible();
  await expect(assistantResponse).toBeVisible();

  await page.getByTestId('button-send-email').click();
  const sendDialog = page.getByRole('alertdialog');
  await expect(sendDialog).toContainText('Send this sample email?');
  await expect(sendDialog).toContainText('No email is sent externally.');
  await page.getByRole('button', { name: 'Keep draft' }).click();
  await expect(reviewDraft).toHaveText('Review draft');
  await expect(assistantResponse).toBeVisible();

  await page.getByTestId('button-send-email').click();
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: 'Confirm sample send' })
    .click();
  await expect(reviewDraft).toHaveText('Sample send complete');
  await expect(
    page
      .getByRole('status')
      .filter({ hasText: 'Sample send complete · no external email was sent.' }),
  ).toBeVisible();
  await expect(assistantResponse).toBeVisible();
  await expect(page.getByText('Ready for review', { exact: true })).toBeVisible();

  expectNoExternalSideEffects(networkAudit, beforeInteractions);
});

async function cardAtSlot(page: Page, slotId: string) {
  return page.getByTestId(`dashboard-slot-${slotId}`).getAttribute('data-card-id');
}

async function dragWithMouse(
  page: Page,
  cardId: string,
  targetSlotId: string,
  afterDrop?: () => Promise<void>,
) {
  const sourceBox = await page.getByTestId(`drag-handle-${cardId}`).boundingBox();
  const targetBox = await page.getByTestId(`dashboard-slot-${targetSlotId}`).boundingBox();
  expect(sourceBox).not.toBeNull();
  expect(targetBox).not.toBeNull();

  const sourceX = sourceBox!.x + sourceBox!.width / 2;
  const sourceY = sourceBox!.y + sourceBox!.height / 2;
  const targetX = targetBox!.x + targetBox!.width / 2;
  const targetY = targetBox!.y + targetBox!.height / 2;
  await page.mouse.move(sourceX, sourceY);
  await page.mouse.down();
  await page.mouse.move(
    sourceX + (targetX - sourceX) / 2,
    sourceY + (targetY - sourceY) / 2,
    { steps: 6 },
  );
  await page.mouse.move(targetX, targetY, { steps: 8 });
  await page.mouse.up();
  await afterDrop?.();
  await page.waitForTimeout(250);
}

async function expectAllDashboardCardsPresent(page: Page) {
  const slots = page.getByTestId('dashboard-grid').getByRole('listitem');
  await expect(slots).toHaveCount(6);
  const ids = await slots.evaluateAll((elements) =>
    elements.map((element) => element.getAttribute('data-card-id')),
  );
  expect(ids).toHaveLength(6);
  expect(new Set(ids).size).toBe(6);
  expect(ids).not.toContain(null);
}

previewTest('swaps cards by pointer while keeping card content and state with its identity', async ({
  page,
  networkAudit,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openPattern(
    page,
    'layout-drag-swap',
    'A dashboard that rearranges with you',
  );
  const beforeInteractions = checkpoint(networkAudit);

  await page.getByRole('button', { name: 'Mark reviewed' }).click();
  await expect(page.getByRole('button', { name: 'Reviewed' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByTestId('dashboard-card-today').evaluate((element) => {
    (window as Window & { trackedDashboardCard?: Element }).trackedDashboardCard =
      element;
  });
  const sourcePosition = await page
    .getByTestId('dashboard-slot-top-left')
    .boundingBox();
  const targetPosition = await page
    .getByTestId('dashboard-slot-bottom-left')
    .boundingBox();
  expect(sourcePosition).not.toBeNull();
  expect(targetPosition).not.toBeNull();
  let postDropCardPositions: number[] = [];

  await dragWithMouse(page, 'today', 'bottom-left', async () => {
    await page.waitForTimeout(250);
    postDropCardPositions = await page.evaluate(async () => {
      const positions: number[] = [];
      for (let frame = 0; frame < 10; frame += 1) {
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => resolve()),
        );
        const card = document.querySelector(
          '[data-testid="dashboard-card-today"]',
        );
        if (card) positions.push(card.getBoundingClientRect().y);
      }
      return positions;
    });
  });
  const midpointY = (sourcePosition!.y + targetPosition!.y) / 2;
  expect(postDropCardPositions).toHaveLength(10);
  expect(Math.min(...postDropCardPositions)).toBeGreaterThan(midpointY);
  const cardElementFollowedIdentity = await page.evaluate(() => {
    const trackedElement = (
      window as Window & { trackedDashboardCard?: Element }
    ).trackedDashboardCard;
    return (
      trackedElement ===
      document.querySelector('[data-testid="dashboard-card-today"]')
    );
  });
  expect(cardElementFollowedIdentity).toBe(true);
  await expect(page.getByTestId('dashboard-slot-bottom-left')).toHaveAttribute(
    'data-card-id',
    'today',
  );
  await expect(page.getByTestId('dashboard-slot-top-left')).toHaveAttribute(
    'data-card-id',
    'spaces',
  );
  await expect(page.getByTestId('dashboard-drag-status')).toContainText(
    'Today and Shared spaces swapped slots.',
  );
  await expect(page.getByTestId('dashboard-card-today')).toContainText(
    '3 plans',
  );

  await dragWithMouse(page, 'activity', 'bottom-left');
  await expect(page.getByTestId('dashboard-slot-bottom-left')).toHaveAttribute(
    'data-card-id',
    'activity',
  );
  await expect(page.getByTestId('dashboard-drag-status')).toContainText(
    'Recent activity and Today swapped slots.',
  );
  await expect(page.getByTestId('dashboard-card-activity')).toContainText(
    'Mina added a note to Family.',
  );
  await expect(page.getByRole('button', { name: 'Reviewed' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expectAllDashboardCardsPresent(page);
  await expect(page.getByTestId('dashboard-drag-status')).toContainText(
    'Recent activity and Today swapped slots.',
  );

  expectNoExternalSideEffects(networkAudit, beforeInteractions);
});

previewTest('keeps the drag preview moving outside the scrollable dashboard canvas', async ({
  page,
}) => {
  await openPattern(
    page,
    'layout-drag-swap',
    'A dashboard that rearranges with you',
  );
  const gridBox = await page.getByTestId('dashboard-grid').boundingBox();
  const sourceBox = await page
    .getByTestId('dashboard-slot-top-left')
    .boundingBox();
  const handleBox = await page.getByTestId('drag-handle-today').boundingBox();
  expect(gridBox).not.toBeNull();
  expect(sourceBox).not.toBeNull();
  expect(handleBox).not.toBeNull();

  const startX = handleBox!.x + handleBox!.width / 2;
  const startY = handleBox!.y + handleBox!.height / 2;
  const outsideX = Math.max(16, gridBox!.x - 72);
  const outsideY = startY + 48;
  const pointerOffsetX = startX - sourceBox!.x;

  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(outsideX, outsideY, { steps: 12 });

  const dragPreview = page.getByTestId('dashboard-drag-overlay');
  await expect(dragPreview).toBeVisible();
  const previewBox = await dragPreview.boundingBox();
  expect(previewBox).not.toBeNull();
  expect(previewBox!.x).toBeLessThan(gridBox!.x);
  expect(
    Math.abs(previewBox!.x + pointerOffsetX - outsideX),
  ).toBeLessThan(24);

  await page.mouse.up();
  await expect(page.getByTestId('dashboard-slot-top-left')).toHaveAttribute(
    'data-card-id',
    'today',
  );
  await expect(page.getByTestId('dashboard-drag-status')).toContainText(
    'Today stayed in its slot. No card was targeted.',
  );
  await expectAllDashboardCardsPresent(page);
});

previewTest('keeps each card size when swapping cards in the varied-size layout', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openPattern(
    page,
    'layout-drag-swap',
    'A dashboard that rearranges with you',
  );
  const sizeModeButton = page.getByTestId('toggle-varied-card-sizes');
  await sizeModeButton.click();
  await expect(sizeModeButton).toHaveAttribute('aria-pressed', 'true');

  const todaySlot = page.getByTestId('dashboard-slot-top-left');
  const goalsSlot = page.getByTestId('dashboard-slot-bottom-right');
  const todayBox = await todaySlot.boundingBox();
  const goalsBox = await goalsSlot.boundingBox();
  await expect(todaySlot).toHaveAttribute('data-card-width', '4');
  await expect(todaySlot).toHaveAttribute('data-card-height', '8');
  await expect(goalsSlot).toHaveAttribute('data-card-width', '12');
  await expect(goalsSlot).toHaveAttribute('data-card-height', '16');
  expect(todayBox).not.toBeNull();
  expect(goalsBox).not.toBeNull();
  expect(goalsBox!.width).toBeGreaterThan(todayBox!.width + 100);
  expect(goalsBox!.height).toBeGreaterThan(todayBox!.height + 100);

  const moveHandle = page.getByTestId('drag-handle-today');
  await moveHandle.focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(goalsSlot).toHaveAttribute('data-card-id', 'today');
  await expect(goalsSlot).toHaveAttribute('data-card-width', '4');
  await expect(goalsSlot).toHaveAttribute('data-card-height', '8');
  await expect(todaySlot).toHaveAttribute('data-card-id', 'goals');
  await expect(todaySlot).toHaveAttribute('data-card-width', '12');
  await expect(todaySlot).toHaveAttribute('data-card-height', '16');
  await expectAllDashboardCardsPresent(page);

  const movedTodayHandle = page.getByTestId('drag-handle-today');
  await movedTodayHandle.focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Enter');
  await expect(todaySlot).toHaveAttribute('data-card-id', 'today');
  await expect(todaySlot).toHaveAttribute('data-card-width', '4');
  await expect(todaySlot).toHaveAttribute('data-card-height', '8');
  await expectAllDashboardCardsPresent(page);
});

previewTest('clears the resize preview after a stationary pointer press', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openPattern(
    page,
    'layout-drag-swap',
    'A dashboard that rearranges with you',
  );

  const resizeHandle = page.getByTestId('resize-handle-today');
  const todaySlot = page.getByTestId('dashboard-slot-top-left');
  const handleBox = await resizeHandle.boundingBox();
  expect(handleBox).not.toBeNull();
  const x = handleBox!.x + handleBox!.width / 2;
  const y = handleBox!.y + handleBox!.height / 2;

  await page.mouse.move(x, y);
  await page.mouse.down();
  await expect(page.getByTestId('dashboard-resize-canvas')).toBeVisible();
  await expect(todaySlot).toHaveCSS('opacity', '0.5');
  await page.mouse.up();

  await expect(page.getByTestId('dashboard-resize-canvas')).toHaveCount(0);
  await expect(todaySlot).toHaveCSS('opacity', '1');
  await expect(resizeHandle).toHaveAttribute('aria-pressed', 'false');
});

previewTest('uses the ReUI sortable drag-handle button pattern', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openPattern(
    page,
    'layout-drag-swap',
    'A dashboard that rearranges with you',
  );

  const handle = page.getByTestId('drag-handle-today');
  const card = page.getByTestId('dashboard-card-today');
  await expect(handle).toHaveRole('button');
  await expect(handle).toHaveAttribute('data-slot', 'button');
  await expect(handle).toHaveAttribute('aria-label', 'Move Today');
  await expect(handle).toHaveCSS('cursor', 'grab');
  await expect(handle.locator('svg')).not.toHaveClass(/rotate-90/);

  const handleBox = await handle.boundingBox();
  const titleBox = await card.locator('[data-slot="card-title"]').boundingBox();
  expect(handleBox).not.toBeNull();
  expect(titleBox).not.toBeNull();
  expect(handleBox!.x + handleBox!.width).toBeLessThan(titleBox!.x);
});

previewTest(
  'keeps card titles and descriptions on separate rows at common widths',
  async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 874 });
    await openPattern(
      page,
      'layout-drag-swap',
      'A dashboard that rearranges with you',
    );

    const taskCard = page.getByTestId('dashboard-card-tasks');
    for (const width of [390, 768, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      const headerRows = await taskCard.evaluate((card) => {
        const title = card
          .querySelector('[data-slot="card-title"]')
          ?.getBoundingClientRect();
        const description = card
          .querySelector('[data-slot="card-description"]')
          ?.getBoundingClientRect();
        if (!title || !description) {
          throw new Error('Dashboard card title or description is missing');
        }
        return { titleBottom: title.bottom, descriptionTop: description.top };
      });

      expect(headerRows.titleBottom).toBeLessThanOrEqual(
        headerRows.descriptionTop,
      );
    }
  },
);

previewTest('resizes by fine pointer steps and bounces at the card width limit', async ({
  page,
  networkAudit,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openPattern(
    page,
    'layout-drag-swap',
    'A dashboard that rearranges with you',
  );
  const beforeInteractions = checkpoint(networkAudit);
  const todaySlot = page.getByTestId('dashboard-slot-top-left');
  const todayCard = page.getByTestId('dashboard-card-today');
  const resizeHandle = page.getByTestId('resize-handle-today');
  const dragHandle = page.getByTestId('drag-handle-today');
  const grid = page.getByTestId('dashboard-grid');
  const sourceBox = await todaySlot.boundingBox();
  const handleBox = await resizeHandle.boundingBox();
  const dragHandleBox = await dragHandle.boundingBox();
  const cardBox = await todayCard.boundingBox();
  expect(sourceBox).not.toBeNull();
  expect(handleBox).not.toBeNull();
  expect(dragHandleBox).not.toBeNull();
  expect(cardBox).not.toBeNull();
  expect(Math.abs(dragHandleBox!.y - cardBox!.y)).toBeLessThanOrEqual(2);
  expect(Math.abs(cardBox!.x - dragHandleBox!.x)).toBeLessThanOrEqual(2);
  await expect(dragHandle.locator('svg')).not.toHaveClass(/rotate-90/);
  expect(
    cardBox!.x + cardBox!.width - (handleBox!.x + handleBox!.width),
  ).toBeLessThanOrEqual(2);
  expect(
    cardBox!.y + cardBox!.height - (handleBox!.y + handleBox!.height),
  ).toBeLessThanOrEqual(2);
  await expect(page.getByTestId('size-preset-today')).toHaveCount(0);

  const resizeSteps = await grid.evaluate((element) => {
    const style = getComputedStyle(element);
    const gridWidth = element.getBoundingClientRect().width;
    const columnCount = style.gridTemplateColumns.trim().split(/\s+/).length;
    const columnGap = Number.parseFloat(style.columnGap);
    const rowGap = Number.parseFloat(style.rowGap);
    const rowSize = Number.parseFloat(style.gridAutoRows);
    const trackWidth =
      (gridWidth - (columnCount - 1) * columnGap) / columnCount;
      const tracksPerResizeStep = columnCount === 24 ? 2 : 1;
    return {
        width: tracksPerResizeStep * (trackWidth + columnGap) + 4,
      height: rowSize + rowGap + 4,
    };
  });

  const startX = handleBox!.x + handleBox!.width / 2;
  const startY = handleBox!.y + handleBox!.height / 2;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(
    startX + resizeSteps.width,
    startY + resizeSteps.height,
    { steps: 10 },
  );
  await expect(page.getByTestId('dashboard-resize-canvas')).toBeVisible();
  const canvasStyles = await page
    .getByTestId('dashboard-resize-canvas')
    .evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        backgroundImage: style.backgroundImage,
        backgroundSize: style.backgroundSize,
        backgroundRepeat: style.backgroundRepeat,
        zIndex: style.zIndex,
        opacity: style.opacity,
      };
    });
  expect(canvasStyles.backgroundImage).toContain('radial-gradient');
  expect(canvasStyles.backgroundImage).toContain('circle at 3px 3px');
  expect(canvasStyles.backgroundImage.match(/radial-gradient\(/g) ?? []).toHaveLength(
    4,
  );
  expect(canvasStyles.backgroundImage).toContain('2.5px');
  expect(canvasStyles.backgroundImage).toContain('3px');
  expect(canvasStyles.backgroundSize).toContain('%');
  expect(canvasStyles.backgroundSize).toContain('26px');
  expect(canvasStyles.backgroundRepeat).toBe(
    'repeat, repeat-y, repeat-x, no-repeat',
  );
  expect(canvasStyles.zIndex).toBe('0');
  expect(canvasStyles.opacity).toBe('0.5');
  const canvasBox = await page
    .getByTestId('dashboard-resize-canvas')
    .boundingBox();
  const gridBox = await grid.boundingBox();
  expect(canvasBox).not.toBeNull();
  expect(gridBox).not.toBeNull();
  expect(Math.abs(canvasBox!.x - (gridBox!.x - 3))).toBeLessThanOrEqual(1);
  expect(Math.abs(canvasBox!.y - (gridBox!.y - 3))).toBeLessThanOrEqual(1);
  expect(Math.abs(canvasBox!.width - (gridBox!.width + 6))).toBeLessThanOrEqual(1);
  expect(Math.abs(canvasBox!.height - (gridBox!.height + 6))).toBeLessThanOrEqual(1);
  await expect(todaySlot).toHaveCSS('opacity', '0.5');
  await expect(todaySlot).toHaveAttribute('data-card-width', '5');
  await expect(todaySlot).toHaveAttribute('data-card-height', '13');
  await page.mouse.up();
  await expect(page.getByTestId('dashboard-resize-canvas')).toHaveCount(0);
  await expect(todayCard).toContainText('3 plans');

  const maxWidthMetrics = await grid.evaluate((element) => {
    const style = getComputedStyle(element);
    const gridWidth = element.getBoundingClientRect().width;
    const columnCount = style.gridTemplateColumns.trim().split(/\s+/).length;
    const columnGap = Number.parseFloat(style.columnGap);
    const trackWidth =
      (gridWidth - (columnCount - 1) * columnGap) / columnCount;
    const currentUnits = Number(
      document
        .querySelector('[data-testid="dashboard-slot-top-left"]')
        ?.getAttribute('data-card-width'),
    );
    const spanForUnits = (units: number) =>
      columnCount === 24 ? units * 2 : units;
    const measure = (units: number) => {
      const span = spanForUnits(units);
      return span * trackWidth + (span - 1) * columnGap;
    };
    return measure(12) - measure(currentUnits) + 8;
  });
  const maxHandleBox = await resizeHandle.boundingBox();
  expect(maxHandleBox).not.toBeNull();
  const maxStartX = maxHandleBox!.x + maxHandleBox!.width / 2;
  const maxStartY = maxHandleBox!.y + maxHandleBox!.height / 2;
  await page.mouse.move(maxStartX, maxStartY);
  await page.mouse.down();
  await page.mouse.move(maxStartX + maxWidthMetrics, maxStartY, { steps: 10 });
  await expect(todaySlot).toHaveAttribute('data-card-width', '12');
  await expect(todayCard).toHaveAttribute('data-resize-boundary', 'width-max');
  await expect(page.getByTestId('dashboard-drag-status')).toContainText(
    'Today is at its maximum width.',
  );
  await page.mouse.up();
  await expectAllDashboardCardsPresent(page);
  await expect(todaySlot).toHaveCSS('opacity', '1');

  expectNoExternalSideEffects(networkAudit, beforeInteractions);
});

previewTest('resizes cards with the keyboard and restores their size on Escape', async ({
  page,
}) => {
  await openPattern(
    page,
    'layout-drag-swap',
    'A dashboard that rearranges with you',
  );
  const resizeHandle = page.getByTestId('resize-handle-today');
  const todaySlot = page.getByTestId('dashboard-slot-top-left');

  await resizeHandle.focus();
  await expect(resizeHandle).toBeFocused();
  await page.keyboard.press('Space');
  await expect(page.getByTestId('dashboard-resize-canvas')).toBeVisible();
  await expect(resizeHandle).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  await expect(todaySlot).toHaveAttribute('data-card-width', '5');
  await expect(todaySlot).toHaveAttribute('data-card-height', '13');
  await expect(todaySlot).toHaveCSS('opacity', '0.5');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('dashboard-resize-canvas')).toHaveCount(0);
  await expect(todaySlot).toHaveAttribute('data-card-width', '4');
  await expect(todaySlot).toHaveAttribute('data-card-height', '12');
  await expect(todaySlot).toHaveCSS('opacity', '1');

  await resizeHandle.focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(todaySlot).toHaveAttribute('data-card-width', '5');
  await expect(todaySlot).toHaveAttribute('data-card-height', '13');
  await expect(page.getByTestId('dashboard-resize-canvas')).toHaveCount(0);
  await expectAllDashboardCardsPresent(page);
});

previewTest('bounces when keyboard resizing reaches a card type boundary', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openPattern(
    page,
    'layout-drag-swap',
    'A dashboard that rearranges with you',
  );

  const todaySlot = page.getByTestId('dashboard-slot-top-left');
  const todayCard = page.getByTestId('dashboard-card-today');
  const todayHandle = page.getByTestId('resize-handle-today');
  await todayHandle.focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowLeft');
  await expect(todaySlot).toHaveAttribute('data-card-width', '4');
  await expect(todayCard).toHaveAttribute('data-resize-boundary', 'width-min');
  await expect(page.getByTestId('dashboard-drag-status')).toContainText(
    'Today is at its minimum width.',
  );
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('dashboard-resize-canvas')).toHaveCount(0);

  await todayHandle.focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(todaySlot).toHaveAttribute('data-card-height', '16');
  await expect(todayCard).toHaveAttribute(
    'data-resize-boundary',
    'height-max',
  );
  await expect(page.getByTestId('dashboard-drag-status')).toContainText(
    'Today is at its maximum height.',
  );
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('dashboard-resize-canvas')).toHaveCount(0);

  const activitySlot = page.getByTestId('dashboard-slot-top-right');
  const activityHandle = page.getByTestId('resize-handle-activity');
  const activityCard = page.getByTestId('dashboard-card-activity');
  await activityHandle.focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(activitySlot).toHaveAttribute('data-card-width', '6');
  await page.keyboard.press('ArrowRight');
  await expect(activitySlot).toHaveAttribute('data-card-width', '7');
  await page.keyboard.press('ArrowRight');
  await expect(activitySlot).toHaveAttribute('data-card-width', '8');
  await page.keyboard.press('ArrowRight');
  await expect(activityCard).toHaveAttribute(
    'data-resize-boundary',
    'width-max',
  );
  await expect(page.getByTestId('dashboard-drag-status')).toContainText(
    'Recent activity is at its maximum width.',
  );
  await page.keyboard.press('Enter');
  await expectAllDashboardCardsPresent(page);
});

previewTest('keeps the fine resize guide aligned and visible at every canvas edge', async ({
  page,
}) => {
  await openPattern(
    page,
    'layout-drag-swap',
    'A dashboard that rearranges with you',
  );
  const resizeHandle = page.getByTestId('resize-handle-today');
  const slot = page.getByTestId('dashboard-slot-top-left');
  const viewports = [
    { width: 390, height: 844, columns: 1 },
    { width: 768, height: 1024, columns: 12 },
    { width: 1280, height: 900, columns: 24 },
  ];

  for (const viewport of viewports) {
    await page.setViewportSize({
      width: viewport.width,
      height: viewport.height,
    });
    await resizeHandle.focus();
    await page.keyboard.press('Space');

    const canvas = page.getByTestId('dashboard-resize-canvas');
    await expect(canvas).toBeVisible();
    await expect(slot).toHaveCSS('opacity', '0.5');
    const geometry = await page.evaluate(() => {
      const grid = document.querySelector<HTMLElement>(
        '[data-testid="dashboard-grid"]',
      );
      const canvas = document.querySelector<HTMLElement>(
        '[data-testid="dashboard-resize-canvas"]',
      );
      const slot = document.querySelector<HTMLElement>(
        '[data-testid="dashboard-slot-top-left"]',
      );
      if (!grid || !canvas || !slot) throw new Error('Resize guide is missing');

      const gridRect = grid.getBoundingClientRect();
      const canvasRect = canvas.getBoundingClientRect();
      const gridStyle = getComputedStyle(grid);
      const canvasStyle = getComputedStyle(canvas);
      return {
        left: canvasRect.left - gridRect.left,
        top: canvasRect.top - gridRect.top,
        right: canvasRect.right - gridRect.right,
        bottom: canvasRect.bottom - gridRect.bottom,
        columns: gridStyle.gridTemplateColumns.trim().split(/\s+/).length,
        rowStep: canvasStyle.backgroundSize,
        guideLayerCount:
          canvasStyle.backgroundImage.match(/radial-gradient\(/g)?.length ?? 0,
        guideRepeats: canvasStyle.backgroundRepeat,
        canvasLayer: canvasStyle.zIndex,
        cardLayer: getComputedStyle(slot).zIndex,
        canvasRadius: canvasStyle.borderRadius,
      };
    });

    expect(geometry.left).toBeCloseTo(-3, 0);
    expect(geometry.top).toBeCloseTo(-3, 0);
    expect(geometry.right).toBeCloseTo(3, 0);
    expect(geometry.bottom).toBeCloseTo(3, 0);
    expect(geometry.columns).toBe(viewport.columns);
    expect(geometry.guideLayerCount).toBe(4);
    expect(geometry.guideRepeats).toBe(
      'repeat, repeat-y, repeat-x, no-repeat',
    );
    expect(geometry.rowStep).toContain('26px');
    expect(geometry.canvasLayer).toBe('0');
    expect(geometry.cardLayer).toBe('1');
    expect(geometry.canvasRadius).toBe('0px');

    await page.keyboard.press('Escape');
    await expect(canvas).toHaveCount(0);
    await expect(slot).toHaveCSS('opacity', '1');
  }
});

previewTest('leaves slots unchanged after a no-op drop or keyboard cancellation', async ({
  page,
}) => {
  await openPattern(
    page,
    'layout-drag-swap',
    'A dashboard that rearranges with you',
  );
  const initialTodaySlot = await cardAtSlot(page, 'top-left');
  const initialTasksSlot = await cardAtSlot(page, 'top-center');

  await dragWithMouse(page, 'today', 'top-left');
  await expect(page.getByTestId('dashboard-slot-top-left')).toHaveAttribute(
    'data-card-id',
    initialTodaySlot!,
  );
  await expect(page.getByTestId('dashboard-slot-top-center')).toHaveAttribute(
    'data-card-id',
    initialTasksSlot!,
  );

  const handle = page.getByTestId('drag-handle-today');
  await handle.focus();
  await expect(handle).toBeFocused();
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Escape');

  await expect(page.getByTestId('dashboard-slot-top-left')).toHaveAttribute(
    'data-card-id',
    initialTodaySlot!,
  );
  await expect(page.getByTestId('dashboard-slot-top-center')).toHaveAttribute(
    'data-card-id',
    initialTasksSlot!,
  );
  await expect(page.getByTestId('dashboard-drag-status')).toContainText(
    'Move cancelled. The cards stayed in their slots.',
  );
  await expectAllDashboardCardsPresent(page);
});

previewTest('supports keyboard swaps and repeated swaps without losing cards', async ({
  page,
}) => {
  await openPattern(
    page,
    'layout-drag-swap',
    'A dashboard that rearranges with you',
  );
  const keyboardHandle = page.getByTestId('drag-handle-today');
  await keyboardHandle.focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowDown');
  await expect(page.getByTestId('drag-handle-today')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByTestId('dashboard-slot-bottom-left')).toHaveClass(
    /ring-2/,
  );
  await page.keyboard.press('Enter');

  await expect(page.getByTestId('dashboard-drag-status')).toContainText(
    'Today and Shared spaces swapped slots.',
  );
  await expect(page.getByTestId('dashboard-slot-bottom-left')).toHaveAttribute(
    'data-card-id',
    'today',
  );
  await expect(page.getByTestId('dashboard-slot-top-left')).toHaveAttribute(
    'data-card-id',
    'spaces',
  );
  await expect(page.getByTestId('dashboard-slot-top-center')).toHaveAttribute(
    'data-card-id',
    'tasks',
  );
  await expectAllDashboardCardsPresent(page);

  const startedAt = Date.now();
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const sourceSlot = page.getByTestId('dashboard-slot-top-left');
    const sourceCardId = await sourceSlot.getAttribute('data-card-id');
    expect(sourceCardId).toBeTruthy();
    await dragWithMouse(page, sourceCardId!, 'top-right');
    await expect(page.getByTestId('dashboard-slot-top-right')).toHaveAttribute(
      'data-card-id',
      sourceCardId!,
    );
    await expectAllDashboardCardsPresent(page);
  }
  expect(Date.now() - startedAt).toBeLessThan(8_000);
});

previewTest('keeps the dashboard responsive at phone, tablet, and desktop widths', async ({
  page,
}) => {
  await openPattern(
    page,
    'layout-drag-swap',
    'A dashboard that rearranges with you',
  );

  const viewports = [
    { width: 390, height: 844, columns: 1 },
    { width: 768, height: 1024, columns: 3 },
    { width: 1280, height: 900, columns: 3 },
  ];

  async function checkWidths(expectVariableSizes: boolean) {
    for (const { width, height, columns } of viewports) {
      await page.setViewportSize({ width, height });
      const grid = page.getByTestId('dashboard-grid');
      const cardsPerRow = await grid.getByRole('listitem').evaluateAll(
        (elements) =>
          new Set(
            elements.map((element) =>
              Math.round(element.getBoundingClientRect().x),
            ),
          ).size,
      );
      if (!expectVariableSizes) {
        expect(cardsPerRow, `cards per row at ${width}px`).toBe(columns);
      }
      const hasHorizontalOverflow = await grid.evaluate(
        (element) => element.scrollWidth > element.clientWidth + 1,
      );
      expect(hasHorizontalOverflow, `grid overflow at ${width}px`).toBe(false);

      if (expectVariableSizes) {
        const compactSlot = await page
          .getByTestId('dashboard-slot-top-left')
          .boundingBox();
        const largerSlot = await page
          .getByTestId('dashboard-slot-bottom-right')
          .boundingBox();
        expect(compactSlot).not.toBeNull();
        expect(largerSlot).not.toBeNull();
        expect(largerSlot!.height).toBeGreaterThan(compactSlot!.height + 40);
        if (width >= 768) {
          expect(largerSlot!.width).toBeGreaterThan(compactSlot!.width + 50);
        } else {
          expect(
            Math.abs(largerSlot!.width - compactSlot!.width),
          ).toBeLessThan(1);
        }
      }

      await expectAllDashboardCardsPresent(page);
    }
  }

  await checkWidths(false);

  const sizeModeButton = page.getByTestId('toggle-varied-card-sizes');
  await sizeModeButton.focus();
  await expect(sizeModeButton).toBeFocused();
  await page.keyboard.press('Space');
  await expect(sizeModeButton).toHaveAttribute('aria-pressed', 'true');
  await checkWidths(true);
  await page.keyboard.press('Space');
  await expect(sizeModeButton).toHaveAttribute('aria-pressed', 'false');
});

previewTest('swaps cards from a touch-enabled browser context', async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });

  try {
    const page = await context.newPage();
    await page.route('**/*', async (route) => {
      const requestUrl = new URL(route.request().url());
      if (requestUrl.origin !== APP_ORIGIN) {
        await route.abort();
        return;
      }
      await route.continue();
    });
    await page.goto(`${APP_ORIGIN}${APP_PATH}#page=layout-drag-swap`);
    await expect(
      page.getByRole('heading', {
        name: 'A dashboard that rearranges with you',
      }),
    ).toBeVisible();

    const session = await context.newCDPSession(page);
    const resizeHandle = page.getByTestId('resize-handle-today');
    await resizeHandle.scrollIntoViewIfNeeded();
    const resizeBox = await resizeHandle.boundingBox();
    const rowStep = await page.getByTestId('dashboard-grid').evaluate((element) => {
      const style = getComputedStyle(element);
      return (
        Number.parseFloat(style.gridAutoRows) +
        Number.parseFloat(style.rowGap)
      );
    });
    expect(resizeBox).not.toBeNull();
    const resizeHitTarget = await page.evaluate(
      ({ x, y }) =>
        document
          .elementFromPoint(x, y)
          ?.closest('button')
          ?.getAttribute('data-testid') ?? null,
      {
        x: resizeBox!.x + resizeBox!.width / 2,
        y: resizeBox!.y + resizeBox!.height / 2,
      },
    );
    expect(resizeHitTarget).toBe('resize-handle-today');

    await session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [
        {
          x: resizeBox!.x + resizeBox!.width / 2,
          y: resizeBox!.y + resizeBox!.height / 2,
          id: 1,
        },
      ],
    });
    await expect(page.getByTestId('dashboard-resize-canvas')).toBeVisible();
    await page.evaluate(
      () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())),
    );
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [
        {
          x: resizeBox!.x + resizeBox!.width / 2,
          y: resizeBox!.y + resizeBox!.height / 2 + rowStep + 4,
          id: 1,
        },
      ],
    });
    await expect(page.getByTestId('dashboard-resize-canvas')).toBeVisible();
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
    await expect(page.getByTestId('dashboard-resize-canvas')).toHaveCount(0);
    await expect(page.getByTestId('dashboard-slot-top-left')).toHaveAttribute(
      'data-card-height',
      '13',
    );

    const source = page.getByTestId('drag-handle-today');
    const target = page.getByTestId('dashboard-slot-top-center');
    const sourceBox = await source.boundingBox();
    const targetBox = await target.boundingBox();
    expect(sourceBox).not.toBeNull();
    expect(targetBox).not.toBeNull();
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [
        {
          x: sourceBox!.x + sourceBox!.width / 2,
          y: sourceBox!.y + sourceBox!.height / 2,
          id: 1,
        },
      ],
    });
    await page.waitForTimeout(300);
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [
        {
          x: targetBox!.x + targetBox!.width / 2,
          y: targetBox!.y + targetBox!.height / 2,
          id: 1,
        },
      ],
    });
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });

    await expect(page.getByTestId('dashboard-slot-top-center')).toHaveAttribute(
      'data-card-id',
      'today',
    );
    await expect(page.getByTestId('dashboard-slot-top-center')).toHaveAttribute(
      'data-card-height',
      '13',
    );
    await expect(page.getByTestId('dashboard-slot-top-left')).toHaveAttribute(
      'data-card-id',
      'tasks',
    );
    await expectAllDashboardCardsPresent(page);
    await session.detach();
  } finally {
    await context.close();
  }
});