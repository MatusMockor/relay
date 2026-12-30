import assert from 'node:assert/strict';
import { closeSettings, openSettings } from '../app/settings';
import { openSidebarFolder } from '../app/sidebar';
import { resizeWindow } from '../app/window-size';
import { takeThemed } from '../capture/themed-shots';
import { readQaEnv } from '../config/qa-env';
import { clickOutsideLink, discordView, frameBounds } from '../discord/discord-view';
import { eventually } from '../greenmail/eventually';
import type { SourcesContext } from './sources-context';

const PAINT_MS = 400;
const SHORTCUT = 'Tím Relay';
const LINK = 'https://discord.com/channels/123456789012345678/234567890123456789';

const expectVisible = async ({ app }: SourcesContext, visible: boolean): Promise<void> => {
  const facts = await eventually(
    () => discordView(app.electron),
    (view) => view?.visible === visible,
  );
  assert.equal(facts?.visible, visible, `the Discord view is ${visible ? 'shown' : 'hidden'}`);
};

const fitsFrame = async ({ app, page }: SourcesContext): Promise<boolean> => {
  const frame = await frameBounds(page);
  const view = (await discordView(app.electron))?.bounds;
  return (
    view !== undefined &&
    (['x', 'y', 'width', 'height'] as const).every((key) => Math.abs(view[key] - frame[key]) <= 2)
  );
};

const expectFitting = async (context: SourcesContext, label: string): Promise<void> => {
  const fits = await eventually(
    () => fitsFrame(context),
    (value) => value,
  );
  const view = await discordView(context.app.electron);
  assert.ok(
    fits,
    `${label}: view ${JSON.stringify(view?.bounds)}, frame ${JSON.stringify(await frameBounds(context.page))}`,
  );
};

const openShortcut = async (context: SourcesContext): Promise<void> => {
  const { check, guard, page } = context;
  await check.attempt('adding a Discord shortcut', async () => {
    const panel = await openSettings(page, 'discord');
    const form = panel.getByRole('form', { name: 'Pridať skratku na Discord' });
    await form.getByRole('textbox').first().fill(LINK);
    await form.getByLabel('Názov').fill(SHORTCUT);
    await form.getByRole('button', { name: /Pridať/ }).click();
    await panel.getByRole('button', { name: `Odstrániť ${SHORTCUT}` }).waitFor();
    await takeThemed(context, 'discord settings');
    await closeSettings(page);
  });
  await check.attempt('the embedded Discord opens in its frame', async () => {
    await openSidebarFolder(page, SHORTCUT);
    await expectVisible(context, true);
    assert.equal((await discordView(context.app.electron))?.url, LINK);
    assert.ok((await guard.discordRequests()).includes(LINK));
    await expectFitting(context, 'after opening');
    await takeThemed(context, 'discord open', 'screen');
  });
};

const coverView = async (context: SourcesContext): Promise<void> => {
  const { app, check, page, shots } = context;
  await check.attempt('the view follows the window size', async () => {
    const { QA_WINDOW_WIDTH: width, QA_WINDOW_HEIGHT: height } = readQaEnv();
    await resizeWindow(app.electron, page, { width: 1_100, height: 720 });
    await expectFitting(context, 'narrow window');
    await shots.takeScreen('discord narrow window', app.electron);
    await resizeWindow(app.electron, page, { width, height });
    await expectFitting(context, 'original window');
  });
  await check.attempt('the view leaves room for dialogs and menus', async () => {
    await page.keyboard.press('Control+K');
    await page.getByRole('dialog', { name: 'Príkazy' }).waitFor();
    await expectVisible(context, false);
    await page.waitForTimeout(PAINT_MS);
    await shots.takeScreen('discord under command palette', app.electron);
    await page.keyboard.press('Escape');
    await expectVisible(context, true);
    await page.getByRole('button', { name: /Prepnúť účet/ }).click();
    await expectVisible(context, false);
    await page.waitForTimeout(PAINT_MS);
    await shots.takeScreen('discord under account menu', app.electron);
    await page.keyboard.press('Escape');
    await expectVisible(context, true);
    await page.getByRole('button', { name: 'Odhlásiť a zabudnúť' }).click();
    await expectVisible(context, false);
    await page.waitForTimeout(PAINT_MS);
    await shots.takeScreen('discord forget dialog', app.electron);
    const dialog = page.getByRole('alertdialog', { name: 'Odhlásiť a zabudnúť Discord?' });
    const hiddenText = await dialog
      .locator('p')
      .evaluate(({ scrollHeight, clientHeight }) => scrollHeight - clientHeight);
    await dialog.getByRole('button', { name: 'Zrušiť' }).click();
    await expectVisible(context, true);
    assert.equal(hiddenText, 0, 'the dialog shows its whole text');
  });
};

const leaveView = async (context: SourcesContext): Promise<void> => {
  const { app, check, guard, page, shots } = context;
  await check.attempt('an outside link opens in the browser', async () => {
    await clickOutsideLink(app.electron);
    const opened = await eventually(
      () => guard.opened(),
      (urls) => urls.some((url) => url.startsWith('https://odkaz.example.test/')),
    );
    assert.ok(opened.some((url) => url.startsWith('https://odkaz.example.test/')));
  });
  await check.attempt('an unreachable Discord shows a retry', async () => {
    await guard.setDiscordOnline(false);
    await page.getByRole('button', { name: 'Načítať znova' }).click();
    await page.getByRole('alert').filter({ hasText: 'nepodarilo načítať' }).waitFor();
    await expectVisible(context, false);
    await takeThemed(context, 'discord offline', 'screen');
    await guard.setDiscordOnline(true);
    await page.getByRole('button', { name: 'Skúsiť znova' }).click();
    await expectVisible(context, true);
  });
  await check.attempt('the view disappears after leaving Discord', async () => {
    await openSidebarFolder(page, 'Doručená pošta');
    await expectVisible(context, false);
    await shots.takeScreen('discord left', app.electron);
  });
};

export const checkDiscord = async (context: SourcesContext): Promise<void> => {
  await openShortcut(context);
  await coverView(context);
  await leaveView(context);
};
