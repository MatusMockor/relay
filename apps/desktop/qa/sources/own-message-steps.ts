import assert from 'node:assert/strict';
import {
  chatMessage,
  conversationPane,
  openMessageMenu,
  sendMessage,
  waitForMessage,
} from '../app/messenger';
import { confirmDialog } from '../app/settings';
import { openSidebarFolder } from '../app/sidebar';
import { ACME_CHANNEL, CHANNEL_ID } from '../slack/slack-seed';
import type { SourcesContext } from './sources-context';

const COMPOSER = 'Napíš správu…';
const FIRST = 'Stretnutie bude o tretej.';
const EDITED = 'Stretnutie bude o štvrtej.';

const pick = async (
  { guard, page }: SourcesContext,
  text: string,
  action: string,
): Promise<void> => {
  await openMessageMenu(page, text);
  assert.ok(await guard.chooseFromMenu(action), `the menu offers ${action}`);
};

export const changeOwnMessage = async (context: SourcesContext): Promise<void> => {
  const { check, page, slack } = context;
  const stored = (text: string): number =>
    (slack.acme.messages.get(CHANNEL_ID) ?? []).filter((message) => message.text === text).length;
  await openSidebarFolder(page, ACME_CHANNEL);
  const pane = conversationPane(page);
  await check.attempt('an own message is edited', async () => {
    await sendMessage(pane, COMPOSER, FIRST);
    await pick(context, FIRST, 'Upraviť');
    const editor = pane.getByRole('textbox', { name: 'Upraviť správu' });
    await editor.fill(EDITED);
    await editor.press('Enter');
    await editor.waitFor({ state: 'detached' });
    await waitForMessage(pane, EDITED);
    assert.deepEqual([stored(FIRST), stored(EDITED)], [0, 1]);
  });
  await check.attempt('an own message is deleted only after a confirmation', async () => {
    await pick(context, EDITED, 'Vymazať…');
    assert.equal(stored(EDITED), 1);
    await confirmDialog(page, 'Vymazať správu?', 'Vymazať');
    await chatMessage(pane, EDITED).waitFor({ state: 'detached' });
    assert.equal(stored(EDITED), 0);
  });
};
