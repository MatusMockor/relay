import assert from 'node:assert/strict';
import { askBar, assertQuestionReady, quoteChips } from '../app/ask-bar';
import { conversationPane, waitForMessage } from '../app/messenger';
import { closeSettings, openSettings, setSwitch } from '../app/settings';
import { openSidebarFolder } from '../app/sidebar';
import { resizeWindow } from '../app/window-size';
import { takeThemed } from '../capture/themed-shots';
import { ACME, ACME_CHANNEL, TEXTS } from '../slack/slack-seed';
import { connectedCard, submitTokens } from '../sources/slack-connect-steps';
import { assertUntrusted, promptOf } from './prompt-checks';
import type { SelectionContext } from './selection-context';
import { takeMarked } from './marked-shots';
import type { MarkedPlace } from './text-marking';

const MARKED = 'kontrolný zoznam je v dokumentácii';
const WRITING = [
  'chat.postMessage',
  'chat.update',
  'reactions.add',
  'files.completeUploadExternal',
];

export const connectSlack = async ({ check, page, slack }: SelectionContext): Promise<void> => {
  await check.attempt('Slack is turned on and connected', async () => {
    const panel = await openSettings(page, 'about');
    await setSwitch(panel, 'Slack', true);
    const messenger = await openSettings(page, 'messenger');
    await submitTokens(messenger, slack.acme.self.userToken, slack.acme.self.appToken);
    await connectedCard(messenger, ACME).waitFor();
    await closeSettings(page);
  });
};

const richMessage = async ({ page }: SelectionContext): Promise<MarkedPlace> => {
  const root = '.cm-body:has-text("Nasadenie beží")';
  await page
    .locator(root)
    .first()
    .evaluate((body) => {
      body.setAttribute('data-qa-marked', '');
    });
  return { root: '[data-qa-marked]', text: MARKED };
};

export const askAboutSlack = async (context: SelectionContext): Promise<void> => {
  const { app, check, page, slack } = context;
  await check.attempt('marked text of a Slack message becomes a quote', async () => {
    await openSidebarFolder(page, ACME_CHANNEL);
    await waitForMessage(conversationPane(page), TEXTS.rich);
    await takeMarked(context, 'slack message marked', await richMessage(context));
    await askBar(page).getByRole('button').click();
    await assertQuestionReady(page);
    assert.deepEqual(await quoteChips(page).allInnerTexts(), [MARKED]);
    await takeThemed(context, 'slack message quote');
  });
  await check.attempt('the question knows the conversation', async () => {
    const prompt = await promptOf(context, 'Kde je kontrolný zoznam?');
    [MARKED, `conversation: #${ACME_CHANNEL}`].forEach((text) => {
      assertUntrusted(prompt, text);
    });
  });
  await check.attempt('the Slack button fits into the smallest window', async () => {
    await resizeWindow(app.electron, page, { width: 960, height: 600 });
    await takeMarked(context, 'slack message marked 960', await richMessage(context));
    await page.keyboard.press('Escape');
    await askBar(page).waitFor({ state: 'detached' });
    await conversationPane(page).waitFor();
  });
  await check.attempt('nothing was written to Slack', () => {
    const written = WRITING.flatMap((method) => slack.acme.requestsTo(method));
    assert.equal(written.length, 0);
    return Promise.resolve();
  });
};
