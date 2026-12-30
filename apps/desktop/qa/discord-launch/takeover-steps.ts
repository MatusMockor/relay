import assert from 'node:assert/strict';
import { OWNER_ID } from '@relay/discord-bridge/testing';
import type { Locator, Page } from 'playwright';
import { startOnSources } from '../app/app-generation';
import { SOURCES } from '../app/names';
import { closeSettings, openSettings } from '../app/settings';
import { openSourcesPage } from '../app/places';
import { openSidebarFolder } from '../app/sidebar';
import { connectedStatus, connectOffer } from '../app/source-cards';
import { followSystemTheme } from '../app/system-theme';
import { takeThemed } from '../capture/themed-shots';
import { eventually } from '../greenmail/eventually';
import {
  terminalDataDir,
  type DiscordLaunchContext,
  writeTerminalSetup,
} from './discord-launch-world';
import { openSection } from './setup-steps';
import { TERMINAL_CHECKS, writeTerminalHistory } from './terminal-history';

const SHORTCUT = 'Tím Relay';
const LINK = 'https://discord.com/channels/123456789012345678/234567890123456789';

const checkOf = (page: Page, channel: string): Locator =>
  page
    .getByRole('main')
    .getByRole('listitem')
    .filter({ hasText: `Správa z #${channel}` });

const addShortcut = async (page: Page): Promise<void> => {
  const panel = await openSettings(page, 'discord');
  const form = panel.getByRole('form', { name: 'Pridať skratku na Discord' });
  await form.getByRole('textbox').first().fill(LINK);
  await form.getByLabel('Názov').fill(SHORTCUT);
  await form.getByRole('button', { name: /Pridať/ }).click();
  await panel.getByRole('button', { name: `Odstrániť ${SHORTCUT}` }).waitFor();
};

const openDiscordPage = async (page: Page): Promise<void> => {
  await openSidebarFolder(page, SOURCES.discord);
  await page.getByRole('heading', { name: 'Kontroly v T3 Code' }).waitFor();
};

const showChecks = async (context: DiscordLaunchContext): Promise<void> => {
  const { page } = context;
  await openDiscordPage(page);
  await checkOf(page, TERMINAL_CHECKS.started.channel).waitFor();
  const failed = checkOf(page, TERMINAL_CHECKS.failed.channel);
  await failed.getByText('Zlyhalo', { exact: true }).waitFor();
  await failed.getByText('Vybraný stroj bol offline.').waitFor();
  assert.equal(await checkOf(page, TERMINAL_CHECKS.old.channel).count(), 0);
};

export const takeOverTerminal = async (context: DiscordLaunchContext): Promise<void> => {
  const { check, guard, page, world } = context;
  await writeTerminalSetup(world.home, OWNER_ID);
  await writeTerminalHistory(terminalDataDir(world.home));
  await startOnSources(page);
  await followSystemTheme(context);
  await check.attempt('the terminal setup is taken over', async () => {
    const panel = await openSection(context);
    await panel.getByRole('button', { name: 'Prevziať nastavenie' }).click();
    await panel.getByRole('button', { name: 'Som to ja' }).click();
    await panel.getByRole('button', { name: 'Zmeniť token' }).waitFor();
    await closeSettings(page);
    await openSourcesPage(page);
    await connectedStatus(page, SOURCES.discord).waitFor();
    assert.equal(await connectOffer(page, SOURCES.discord).count(), 0);
    await context.screenshot('taken over without a shortcut');
  });
  await check.attempt('checks taken over open from the left panel without a shortcut', async () => {
    await showChecks(context);
    await takeThemed(context, 'checks taken over');
  });
  await check.attempt('a check taken over opens its thread', async () => {
    await checkOf(page, TERMINAL_CHECKS.started.channel).getByRole('link').click();
    const opened = await eventually(
      () => guard.opened(),
      (urls) => urls.includes(TERMINAL_CHECKS.started.url),
    );
    assert.ok(opened.includes(TERMINAL_CHECKS.started.url));
  });
};

export const keepTakenChecks = async (context: DiscordLaunchContext): Promise<void> => {
  const { check, page } = context;
  await check.attempt('the checks taken over survive a restart', () => showChecks(context));
  await check.attempt('a shortcut joins the checks', async () => {
    await addShortcut(page);
    await closeSettings(page);
    await showChecks(context);
    await takeThemed(context, 'checks with a shortcut');
  });
};
