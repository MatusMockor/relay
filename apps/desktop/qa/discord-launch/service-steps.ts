import assert from 'node:assert/strict';
import { checkCommand, discordMessage } from '@relay/discord-bridge/testing';
import type { Locator } from 'playwright';
import { setSwitch } from '../app/settings';
import { takeThemed } from '../capture/themed-shots';
import { eventually } from '../greenmail/eventually';
import { BOT_TOKEN, type DiscordLaunchContext, PAIRING_CODE } from './discord-launch-world';
import { serviceChildren } from './service-children';
import { openSection, signIn } from './setup-steps';

const SWITCH = 'Spúšťanie z Discordu';
const HOUR_MS = 3_600_000;

const showsState = (panel: Locator, state: string): Promise<void> =>
  panel.locator('.dl-state', { hasText: state }).waitFor({ timeout: 20_000 });

const restartService = async (panel: Locator): Promise<void> => {
  await setSwitch(panel, SWITCH, false);
  await showsState(panel, 'Vypnuté');
  await setSwitch(panel, SWITCH, true);
};

const startService = async (context: DiscordLaunchContext): Promise<void> => {
  const panel = await openSection(context);
  await setSwitch(panel, SWITCH, true);
  await showsState(panel, 'Treba nové prihlásenie');
  await takeThemed(context, 'sign in required');
  await signIn(context);
  await showsState(panel, 'Beží');
  await panel.getByLabel('Agent', { exact: true }).waitFor();
  await panel.getByRole('button', { name: 'Skontrolovať' }).click();
  await panel.getByRole('list', { name: 'Výsledok kontroly' }).waitFor();
  await takeThemed(context, 'running with a check');
  await panel.getByText('Predvolený model', { exact: true }).scrollIntoViewIfNeeded();
  await takeThemed(context, 'signed in with models');
};

const answerCommand = async ({ world }: DiscordLaunchContext): Promise<void> => {
  const command = checkCommand(discordMessage('900', 'Prosím, pozri sa na túto chybu.'));
  world.discord.sendInteraction(command.payload);
  const answers = await eventually(
    () =>
      Promise.resolve(
        JSON.stringify([
          ...world.discord.callbacks(command.id),
          ...world.discord.edits(command.token),
        ]),
      ),
    (text) => text.includes('Spustiť'),
  );
  assert.ok(answers.includes('Spustiť'), 'the command opens the picker');
};

const hideToken = async ({ app }: DiscordLaunchContext): Promise<void> => {
  const children = await serviceChildren(app.profileDir);
  assert.equal(children.length, 1);
  const visible = children.map(({ commandLine, environment }) => commandLine + environment).join();
  assert.ok(!visible.includes(BOT_TOKEN) && !visible.includes(PAIRING_CODE));
};

const recoverFromCrash = async (context: DiscordLaunchContext): Promise<void> => {
  const { app, world } = context;
  const panel = await openSection(context);
  const [child] = await serviceChildren(app.profileDir);
  const before = world.discord.identifies;
  process.kill(Number(child?.pid), 'SIGKILL');
  await panel.getByText('Služba nečakane skončila.').waitFor();
  const after = await eventually(
    () => Promise.resolve(world.discord.identifies),
    (count) => count > before,
  );
  assert.equal(after, before + 1);
  await showsState(panel, 'Beží');
  await context.screenshot('running after a crash');
};

const showOtherStates = async (context: DiscordLaunchContext): Promise<void> => {
  const { discord } = context.world;
  const panel = await openSection(context);
  discord.override = ({ path }) => (path === '/gateway/bot' ? { status: 403, body: {} } : null);
  await restartService(panel);
  await panel.getByText('služba to skúša znova').waitFor({ timeout: 20_000 });
  await showsState(panel, 'Pripája sa');
  await takeThemed(context, 'connecting');
  context.world.describeApplication();
  const { startLimit } = discord;
  discord.startLimit = { ...startLimit, remaining: 20, reset_after: HOUR_MS };
  await restartService(panel);
  await showsState(panel, 'Čaká na denný limit');
  await takeThemed(context, 'waiting for the daily limit');
  discord.startLimit = startLimit;
  discord.closeOnIdentify = 4004;
  await restartService(panel);
  await showsState(panel, 'Chyba');
  await takeThemed(context, 'refused token');
  discord.closeOnIdentify = null;
  await panel.getByRole('button', { name: 'Skúsiť znova' }).first().click();
  await showsState(panel, 'Beží');
};

export const runService = async (context: DiscordLaunchContext): Promise<void> => {
  const { check } = context;
  await check.attempt('the service starts and asks for a sign-in', () => startService(context));
  await check.attempt('a command in Discord opens the picker', () => answerCommand(context));
  await check.attempt('the token is not visible on the child process', () => hideToken(context));
  await check.attempt('a crash is followed by a new start', () => recoverFromCrash(context));
  await check.attempt('other states are explained', () => showOtherStates(context));
};

export const runAfterRestart = async (context: DiscordLaunchContext): Promise<void> => {
  const { check, page } = context;
  await check.attempt('the service starts again with Relay', async () => {
    const connected = await eventually(
      () => Promise.resolve(context.world.discord.openSockets),
      (count) => count === 1,
    );
    assert.equal(connected, 1);
    await page.keyboard.press('Control+,');
    await showsState(await openSection(context), 'Beží');
    await context.screenshot('running after a restart of Relay');
  });
};
