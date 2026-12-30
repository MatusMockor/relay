import type { Locator } from 'playwright';
import { closeLayers } from '../app/layers';
import { chatMessage, conversationPane, waitForMessage } from '../app/messenger';
import { HAND_OVER, LAUNCHER } from '../app/names';
import { openConversation } from '../app/places';
import { signInLauncher } from '../app/source-forms';
import { assertToastClearOf } from '../app/toasts';
import { resizeWindow, SMALLEST } from '../app/window-size';
import { readQaEnv } from '../config/qa-env';
import { ACME_CHANNEL, TEXTS } from '../slack/slack-seed';
import type { HubContext } from './hub-context';
import { takeEverywhere } from './hub-shots';
import { assertNothingWritten } from './traffic';

const PROJECT = 'Ukážkový projekt';
const SETTLE_MS = 2_000;
const SIGNED_IN = 'Relay je prihlásený do T3 Code.';

export const openDialog = async ({ page }: HubContext): Promise<Locator> => {
  await openConversation(page, ACME_CHANNEL);
  await waitForMessage(conversationPane(page), TEXTS.root);
  const message = chatMessage(conversationPane(page), TEXTS.root).first();
  await message.hover();
  await message.getByRole('button', { name: HAND_OVER }).first().click();
  const dialog = page.getByRole('dialog', { name: LAUNCHER.title });
  await dialog.waitFor();
  return dialog;
};

const pickProject = async (dialog: Locator): Promise<void> => {
  const project = dialog.getByRole('combobox', { name: LAUNCHER.project, exact: true });
  const change = dialog.getByRole('button', { name: LAUNCHER.change, exact: true });
  await change.or(project).first().waitFor();
  if (await change.isVisible()) {
    await change.click();
  }
  await project.click();
  await project.fill(PROJECT);
  await dialog.getByRole('option', { name: PROJECT }).click();
};

const signInSmall = async (context: HubContext, dialog: Locator): Promise<void> => {
  const { agents, app, page } = context;
  const { QA_WINDOW_WIDTH: width, QA_WINDOW_HEIGHT: height } = readQaEnv();
  await resizeWindow(app.electron, page, SMALLEST);
  try {
    await signInLauncher(dialog, agents);
    await dialog.getByRole('button', { name: LAUNCHER.start, exact: true }).waitFor();
    await assertToastClearOf(page, SIGNED_IN, dialog);
    await context.screenshot('hand over signed in 720');
  } finally {
    await resizeWindow(app.electron, page, { width, height });
  }
};

const pressStartOutsideFields = async (context: HubContext, dialog: Locator): Promise<void> => {
  const { page } = context;
  await dialog.getByRole('button', { name: LAUNCHER.cancel, exact: true }).focus();
  await page.keyboard.press('Control+Enter');
  await page.waitForTimeout(SETTLE_MS);
  assertNothingWritten(context);
};

export const handOverAndCancel = async (context: HubContext): Promise<void> => {
  const { check, page } = context;
  await check.attempt('handing over asks for its own sign-in', async () => {
    const dialog = await openDialog(context);
    await dialog.getByRole('form', { name: LAUNCHER.signIn }).waitFor();
    await takeEverywhere(context, 'hand over signed out');
    await signInSmall(context, dialog);
    await dialog.getByRole('button', { name: LAUNCHER.cancel, exact: true }).click();
    await dialog.waitFor({ state: 'detached' });
  });
  await check.attempt('a message is handed over up to the last step', async () => {
    const dialog = await openDialog(context);
    await pickProject(dialog);
    await dialog.getByText(TEXTS.root).first().waitFor();
    await dialog
      .getByRole('button', { name: LAUNCHER.start, exact: true, disabled: false })
      .waitFor();
    await takeEverywhere(context, 'hand over');
    await dialog.getByRole('button', { name: LAUNCHER.cancel, exact: true }).click();
    await dialog.waitFor({ state: 'detached' });
  });
  await check.attempt('Ctrl+Enter on a button outside the form starts nothing', async () => {
    const dialog = await openDialog(context);
    await pickProject(dialog);
    await dialog
      .getByRole('button', { name: LAUNCHER.start, exact: true, disabled: false })
      .waitFor();
    await pressStartOutsideFields(context, dialog);
    await closeLayers(page);
    await dialog.waitFor({ state: 'detached' });
  });
  await check.attempt('cancelling started and sent nothing', async () => {
    await page.waitForTimeout(SETTLE_MS);
    assertNothingWritten(context);
  });
};
