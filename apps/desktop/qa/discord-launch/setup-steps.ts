import assert from 'node:assert/strict';
import { OWNER_ID, TEAM } from '@relay/discord-bridge/testing';
import type { Locator } from 'playwright';
import { closeSettings, confirmDialog, openSettings, setSwitch } from '../app/settings';
import { takeThemed } from '../capture/themed-shots';
import {
  BOT_TOKEN,
  type DiscordLaunchContext,
  PAIRING_CODE,
  writeTerminalSetup,
} from './discord-launch-world';

const CARD = { name: 'Aplikácia Môj most' };

export const openSection = async ({ page }: DiscordLaunchContext): Promise<Locator> => {
  const panel = await openSettings(page, 'discordLaunch');
  await panel.getByRole('switch', { name: 'Spúšťanie z Discordu' }).waitFor();
  return panel;
};

const verifyToken = async (panel: Locator): Promise<Locator> => {
  await panel.getByLabel('Token bota').fill(BOT_TOKEN);
  await panel.getByRole('button', { name: 'Overiť', exact: true }).click();
  const card = panel.getByRole('region', CARD);
  await card.waitFor();
  return card;
};

const enableLauncher = async (context: DiscordLaunchContext): Promise<void> => {
  const { page } = context;
  const look = await openSettings(page, 'look');
  await look.getByRole('radio', { name: 'Podľa systému' }).click();
  const about = await openSettings(page, 'about');
  assert.equal(await page.locator('#settings-tab-discordLaunch').count(), 0);
  await setSwitch(about, 'Spúšťanie agentov', true);
  const panel = await openSection(context);
  assert.ok(await panel.getByRole('switch', { name: 'Spúšťanie z Discordu' }).isDisabled());
  await takeThemed(context, 'empty section');
};

const offerTakeover = async (context: DiscordLaunchContext): Promise<void> => {
  await writeTerminalSetup(context.world.home, OWNER_ID);
  await closeSettings(context.page);
  const panel = await openSection(context);
  await panel.getByRole('button', { name: 'Prevziať nastavenie' }).waitFor();
  await context.screenshot('terminal setup offered');
};

const explainProblems = async (context: DiscordLaunchContext): Promise<void> => {
  const { world } = context;
  const panel = await openSection(context);
  world.describeApplication({ team: TEAM, bot_public: true });
  const team = await verifyToken(panel);
  await team.getByLabel('Tvoje ID používateľa').waitFor();
  await context.screenshot('team application with a problem');
  await team.getByRole('button', { name: 'Zrušiť' }).click();
  world.describeApplication({ bot_public: true });
  const card = await verifyToken(panel);
  assert.equal(await card.getByLabel('Tvoje ID používateľa').count(), 0);
  await takeThemed(context, 'found application');
  await card.getByRole('button', { name: 'Som to ja' }).click();
  await panel.getByRole('button', { name: 'Zmeniť token' }).waitFor();
};

const registerCommands = async (context: DiscordLaunchContext): Promise<void> => {
  const { guard, page, world } = context;
  const panel = await openSection(context);
  await panel.getByRole('button', { name: 'Zaregistrovať príkazy' }).click();
  await page.getByRole('alertdialog').waitFor();
  await context.screenshot('register commands dialog');
  assert.equal(world.discord.requests.filter(({ method }) => method === 'PUT').length, 0);
  await confirmDialog(page, 'Zaregistrovať príkazy?', 'Zaregistrovať');
  await panel.getByText('Reštartuj Discord, aby sa zobrazili.').waitFor();
  assert.equal(world.discord.requests.filter(({ method }) => method === 'PUT').length, 1);
  await panel.getByRole('button', { name: 'Pridať do Discordu' }).click();
  assert.ok((await guard.opened()).some((url) => url.includes('/oauth2/authorize')));
  await context.screenshot('registered commands');
};

export const signIn = async (context: DiscordLaunchContext): Promise<void> => {
  const { world } = context;
  const panel = await openSection(context);
  const form = panel.getByRole('form', { name: 'Prihlásenie do T3 Code' });
  assert.equal(await form.getByRole('switch').count(), 0);
  await form.getByLabel('Adresa T3 servera').fill(world.t3.mcpUrl);
  await form.getByLabel('Párovací kód').fill(PAIRING_CODE);
  await form.getByRole('button', { name: 'Prihlásiť', exact: true }).click();
  await form.waitFor({ state: 'detached' });
  await panel.getByText('Agent môže len čítať a navrhovať.').waitFor();
};

export const setUp = async (context: DiscordLaunchContext): Promise<void> => {
  const { check } = context;
  await check.attempt('the section needs the launching feature', () => enableLauncher(context));
  await check.attempt('a terminal setup is only offered', () => offerTakeover(context));
  await check.attempt('a token shows the application', () => explainProblems(context));
  await check.attempt('commands are registered after a warning', () => registerCommands(context));
};
