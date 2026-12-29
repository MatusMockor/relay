import assert from 'node:assert/strict';
import { conversationPane, chatRow, waitForMessage } from '../app/messenger';
import { closeSettings, confirmDialog, openSettings } from '../app/settings';
import { openSidebarFolder } from '../app/sidebar';
import { takeThemed } from '../capture/themed-shots';
import { eventually } from '../greenmail/eventually';
import { MAREK } from '../slack/slack-people';
import {
  ACME,
  ACME_CHANNEL,
  BETA,
  BETA_CHANNEL,
  CHANNEL_ID,
  DIRECT_PARTNER,
  TEXTS,
} from '../slack/slack-seed';
import { deliverLive } from '../slack/slack-world';
import { switchFeatures } from './feature-steps';
import { assertLive, connectedCard } from './slack-connect-steps';
import { finishDraft } from './slack-draft-steps';
import type { SourcesContext } from './sources-context';
import { UNIFIED } from './unified-steps';

const AFTER_RESTART = 'Po reštarte je všetko v poriadku.';

const keepData = async (context: SourcesContext): Promise<void> => {
  const { check, page, slack } = context;
  await check.attempt('Slack data and connections survive a restart', async () => {
    await assertLive(slack.acme);
    await assertLive(slack.beta);
    await openSidebarFolder(page, ACME_CHANNEL);
    await waitForMessage(conversationPane(page), TEXTS.root);
    deliverLive(slack.acme, { channel: CHANNEL_ID, user: MAREK, text: AFTER_RESTART });
    await waitForMessage(conversationPane(page), AFTER_RESTART);
    await takeThemed(context, 'restarted channel');
  });
  await check.attempt('agent sign-ins and the Discord shortcut survive a restart', async () => {
    await openSidebarFolder(page, 'Prehľad agentov');
    await page.locator('.ag-row .subj', { hasText: 'Oprava exportu faktúr' }).waitFor();
    assert.equal(await page.locator('#fold .fl', { hasText: 'Tím Relay' }).count(), 1);
    await context.screenshot('restarted agents');
  });
};

const disconnect = async (context: SourcesContext): Promise<void> => {
  const { check, page, slack } = context;
  await check.attempt('disconnecting a workspace removes its data', async () => {
    const panel = await openSettings(page, 'messenger');
    const card = connectedCard(panel, ACME);
    await card.getByRole('button', { name: 'Odpojiť' }).click();
    const dialog = page.getByRole('alertdialog', { name: `Odpojiť ${ACME}?` });
    const titleMargin = await dialog
      .getByRole('heading')
      .evaluate((heading) => getComputedStyle(heading).marginTop);
    assert.equal(titleMargin, '0px', 'the settings do not push the dialog title down');
    await takeThemed(context, 'slack disconnect dialog');
    await confirmDialog(page, `Odpojiť ${ACME}?`, 'Odpojiť');
    await card.waitFor({ state: 'detached' });
    await connectedCard(panel, BETA).waitFor();
    await closeSettings(page);
    const connections = await eventually(
      () => Promise.resolve(slack.acme.socket.connectionCount),
      (count) => count === 0,
    );
    assert.equal(connections, 0);
    await openSidebarFolder(page, UNIFIED);
    await chatRow(page, BETA_CHANNEL).waitFor();
    assert.equal(await chatRow(page, ACME_CHANNEL).count(), 0);
    assert.equal(await chatRow(page, DIRECT_PARTNER).count(), 0);
    await takeThemed(context, 'unified after disconnect');
  });
};

const turnOff = async (context: SourcesContext): Promise<void> => {
  const { check, page, slack } = context;
  await check.attempt('turning the features off hides them and closes the connection', async () => {
    await switchFeatures(context, false);
    await closeSettings(page);
    await page.locator('#fold .fl', { hasText: UNIFIED }).waitFor({ state: 'detached' });
    const connections = await eventually(
      () => Promise.resolve(slack.beta.socket.connectionCount),
      (count) => count === 0,
    );
    assert.equal(connections, 0);
    await takeThemed(context, 'features off again');
  });
};

export const afterRestart = async (context: SourcesContext): Promise<void> => {
  await keepData(context);
  await finishDraft(context);
  await disconnect(context);
  await turnOff(context);
};
