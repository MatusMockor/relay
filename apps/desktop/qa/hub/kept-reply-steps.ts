import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import { threadRow, waitForThreadRow } from '../app/inbox';
import { conversationPane, waitForMessage } from '../app/messenger';
import { SIDEBAR } from '../app/names';
import { runPaletteCommand } from '../app/palette';
import { openConversation, openInbox, waitForStart } from '../app/places';
import { invokeRelay } from '../app/relay-bridge';
import { openedText } from '../app/returned-notice';
import { openThread } from '../app/thread-view';
import { toast } from '../app/toasts';
import { eventually } from '../greenmail/eventually';
import { ACME_CHANNEL, TEXTS } from '../slack/slack-seed';
import type { HubContext } from './hub-context';
import { READ_MAIL } from './hub-world';

const FIRST = 'Dovolenku beriem na vedomie, zastúpi ma Petra a kľúče nechám na recepcii.';
const SECOND = ' Vrátim sa siedmeho januára.';
const SAVED = 'Koncept uložený';

const storedReplies = async (page: Page): Promise<string[]> =>
  ((await invokeRelay(page, 'local.drafts.list')) as { readonly body: string }[])
    .map(({ body }) => body)
    .filter((body) => body.startsWith(FIRST));

const assertStored = async (page: Page, text: string): Promise<void> => {
  const stored = await eventually(
    () => storedReplies(page),
    (bodies) => bodies.some((body) => body.startsWith(text)),
  );
  assert.equal(stored.length, 1, 'the reply is stored once');
  assert.ok(stored[0]?.startsWith(text), 'the whole reply is stored');
};

const reopenReply = async (page: Page): Promise<string> => {
  await openInbox(page);
  await openThread(page, READ_MAIL);
  await page.keyboard.press('r');
  return openedText(page);
};

export const keepWrittenReply = async (context: HubContext): Promise<void> => {
  const { check, page } = context;
  await check.attempt('a reply survives a move to Slack through the left panel', async () => {
    await openInbox(page);
    await openThread(page, READ_MAIL);
    await page.keyboard.press('r');
    await page.getByRole('textbox', { name: 'Odpoveď' }).waitFor();
    await page.keyboard.type(FIRST);
    await openConversation(page, ACME_CHANNEL);
    await waitForMessage(conversationPane(page), TEXTS.root);
    await toast(page, SAVED).waitFor();
    await context.screenshot('left reply is stored');
    await assertStored(page, FIRST);
    assert.ok((await reopenReply(page)).startsWith(FIRST), 'the reply opens with its whole text');
  });
  await check.attempt('a reply survives a move through the command palette', async () => {
    const field = page.getByRole('textbox', { name: 'Odpoveď' });
    const start = await field.inputValue();
    await field.fill(FIRST);
    assert.ok(start.startsWith(FIRST));
    await page.keyboard.press('Control+End');
    await page.keyboard.type(SECOND);
    await runPaletteCommand(page, SIDEBAR.next);
    await waitForStart(page);
    await assertStored(page, `${FIRST}${SECOND}`);
  });
  await check.attempt('the reply waits in the drafts with its whole text', async () => {
    await openInbox(page);
    await page.keyboard.press('g');
    await page.keyboard.press('d');
    await waitForThreadRow(page, READ_MAIL);
    await context.screenshot('reply in the drafts');
    await threadRow(page, READ_MAIL).click();
    assert.ok((await openedText(page)).startsWith(`${FIRST}${SECOND}`));
    await context.screenshot('reply opened from the drafts');
  });
};
