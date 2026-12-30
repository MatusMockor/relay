import type { SlackStub } from '@relay/config/test-infra';
import assert from 'node:assert/strict';
import type { Locator } from 'playwright';
import { closeSettings, openSettings } from '../app/settings';
import { takeThemed } from '../capture/themed-shots';
import { eventually } from '../greenmail/eventually';
import { ACME, BETA } from '../slack/slack-seed';
import type { SourcesContext } from './sources-context';

export const submitTokens = async (
  panel: Locator,
  userToken: string,
  appToken: string,
): Promise<void> => {
  const form = panel.getByRole('form', { name: 'Pripojiť Slack' });
  await form.getByLabel('Používateľský token').fill(userToken);
  await form.getByLabel('Token aplikácie').fill(appToken);
  await form.getByRole('button', { name: 'Pripojiť', exact: true }).click();
};

export const connectedCard = (panel: Locator, workspace: string): Locator =>
  panel.getByRole('region', { name: `Slack ${workspace}` }).filter({ hasText: 'Pripojené' });

export const assertLive = async (stub: SlackStub): Promise<void> => {
  const count = await eventually(
    () => Promise.resolve(stub.socket.connectionCount),
    (value) => value === 1,
  );
  assert.equal(count, 1, `${stub.team.name} has one live connection`);
};

export const connectWorkspaces = async (context: SourcesContext): Promise<void> => {
  const { check, page, slack } = context;
  await check.attempt('a refused Slack token shows an error', async () => {
    const panel = await openSettings(page, 'messenger');
    await submitTokens(panel, 'xoxp-qa-wrong', 'xapp-qa-wrong');
    await panel.getByRole('alert').waitFor();
    await takeThemed(context, 'slack refused token');
  });
  await check.attempt('connecting the first workspace', async () => {
    const panel = await openSettings(page, 'messenger');
    await submitTokens(panel, slack.acme.self.userToken, slack.acme.self.appToken);
    await connectedCard(panel, ACME).waitFor();
  });
  await check.attempt('connecting the second workspace', async () => {
    const panel = await openSettings(page, 'messenger');
    await panel.getByRole('button', { name: 'Pripojiť workspace' }).click();
    await submitTokens(panel, slack.beta.self.userToken, slack.beta.self.appToken);
    await connectedCard(panel, BETA).waitFor();
    await takeThemed(context, 'slack settings connected');
  });
  await check.attempt('both workspaces are live', async () => {
    await assertLive(slack.acme);
    await assertLive(slack.beta);
  });
  await closeSettings(page);
};
