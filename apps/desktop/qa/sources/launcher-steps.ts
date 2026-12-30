import assert from 'node:assert/strict';
import type { Locator } from 'playwright';
import { LAUNCH_CODE } from '../agents/agent-world';
import { conversationPane, openMessageMenu, waitForMessage } from '../app/messenger';
import { runPaletteCommand } from '../app/palette';
import { closeSettings, openSettings } from '../app/settings';
import { openSidebarFolder } from '../app/sidebar';
import { openThread } from '../app/thread-view';
import { takeThemed } from '../capture/themed-shots';
import { eventually } from '../greenmail/eventually';
import { ACME_CHANNEL, TEXTS } from '../slack/slack-seed';
import type { SourcesContext } from './sources-context';

const TITLE = 'Odovzdať agentovi';
const MAIL = 'Faktúra č. 2026-118';

const dialogOf = ({ page }: SourcesContext): Locator => page.getByRole('dialog', { name: TITLE });

const openFromSlack = async (context: SourcesContext): Promise<Locator> => {
  await openSidebarFolder(context.page, ACME_CHANNEL);
  await waitForMessage(conversationPane(context.page), TEXTS.root);
  await openMessageMenu(context.page, TEXTS.root);
  assert.ok(await context.guard.chooseFromMenu(`${TITLE}…`));
  const dialog = dialogOf(context);
  await dialog.waitFor();
  return dialog;
};

const pickProject = async (dialog: Locator, title: string): Promise<void> => {
  const change = dialog.getByRole('button', { name: 'Zmeniť', exact: true });
  await change.or(dialog.getByRole('combobox', { name: 'Projekt', exact: true })).waitFor();
  if (await change.isVisible()) {
    await change.click();
  }
  const field = dialog.getByRole('combobox', { name: 'Projekt', exact: true });
  await field.click();
  await field.fill(title);
  await dialog.getByRole('option', { name: title }).click();
};

const showNativeMenu = async (context: SourcesContext): Promise<void> => {
  const { check, guard, page } = context;
  await check.attempt('the message menu offers the launcher', async () => {
    await openSidebarFolder(page, ACME_CHANNEL);
    await waitForMessage(conversationPane(page), TEXTS.root);
    await guard.setMenusShown(true);
    await openMessageMenu(page, TEXTS.root);
    assert.ok((await guard.menuLabels()).includes(`${TITLE}…`));
    await page.waitForTimeout(500);
    await context.shots.takeScreen('slack message menu', context.app.electron);
    await guard.dismissMenu();
    await guard.setMenusShown(false);
  });
};

const signIn = async (context: SourcesContext): Promise<void> => {
  const { agents, check, page } = context;
  await check.attempt('the launcher without a sign-in leads to the sign-in', async () => {
    const dialog = await openFromSlack(context);
    await dialog.getByRole('form', { name: 'Prihlásenie do T3 Code' }).waitFor();
    await takeThemed(context, 'launcher signed out');
    await dialog.getByRole('button', { name: 'Zrušiť' }).click();
    await dialog.waitFor({ state: 'detached' });
  });
  await check.attempt('signing in the launcher', async () => {
    const panel = await openSettings(page, 'agents');
    const form = panel.getByRole('form', { name: 'Prihlásenie do T3 Code' });
    await form.getByLabel('Adresa T3 servera').fill(agents.launcher.origin);
    await form.getByLabel('Párovací kód').fill(LAUNCH_CODE);
    await form.getByRole('button', { name: 'Prihlásiť', exact: true }).click();
    await form.waitFor({ state: 'detached' });
    await takeThemed(context, 'launcher settings signed in');
    await closeSettings(page);
  });
};

const launchFromSlack = async (context: SourcesContext): Promise<void> => {
  const { agents, check, guard } = context;
  await check.attempt('a Slack thread starts a T3 Code thread', async () => {
    const dialog = await openFromSlack(context);
    await dialog.getByRole('radio', { name: 'Celé vlákno' }).click();
    await dialog
      .getByRole('region', { name: 'Text pre agenta' })
      .getByText(TEXTS.lastReply)
      .waitFor();
    await pickProject(dialog, 'Ukážkový projekt');
    await takeThemed(context, 'launcher ready');
    await dialog.getByRole('button', { name: 'Spustiť', exact: true }).click();
    await dialog.getByText('Vlákno beží v projekte').waitFor();
    assert.equal(agents.launcher.threads.length, 1);
    assert.ok(agents.launcher.threads[0]?.message?.includes(TEXTS.lastReply));
    await takeThemed(context, 'launcher started');
    await dialog.getByRole('button', { name: 'Otvoriť vlákno' }).click();
    const opened = await eventually(
      () => guard.opened(),
      (urls) => urls.some((url) => url.startsWith('https://app.t3.codes/threads/')),
    );
    assert.ok(opened.some((url) => url.startsWith('https://app.t3.codes/threads/')));
  });
};

const launchFromMail = async (context: SourcesContext): Promise<void> => {
  const { agents, check, page } = context;
  await openSidebarFolder(page, 'Doručená pošta');
  await openThread(page, MAIL);
  await check.attempt('an unreachable T3 Code reports that nothing started', async () => {
    await runPaletteCommand(page, `${TITLE}…`);
    const dialog = dialogOf(context);
    await pickProject(dialog, 'Ukážkový projekt');
    await context.screenshot('launcher mail');
    await agents.launcher.stop();
    await dialog.getByRole('button', { name: 'Spustiť', exact: true }).click();
    await dialog.getByRole('alert').waitFor({ timeout: 40_000 });
    assert.equal(agents.launcher.threads.length, 1);
    await takeThemed(context, 'launcher offline');
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
  });
  await agents.launcher.listen();
  await check.attempt('a mail starts a T3 Code thread', async () => {
    await runPaletteCommand(page, `${TITLE}…`);
    const dialog = dialogOf(context);
    await pickProject(dialog, 'Ukážkový projekt');
    await dialog.getByRole('button', { name: 'Spustiť', exact: true }).click();
    await dialog.getByText('Vlákno beží v projekte').waitFor();
    assert.equal(agents.launcher.threads.length, 2);
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
  });
};

export const checkLauncher = async (context: SourcesContext): Promise<void> => {
  await showNativeMenu(context);
  await signIn(context);
  await launchFromSlack(context);
  await launchFromMail(context);
};
