import type { GreenMailUser } from '@relay/config/test-infra';
import { api } from '@relay/shared/api';
import type { AccountId, ThreadAction, ThreadId } from '@relay/shared/domain';
import type { ImapFlow } from 'imapflow';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { registerUser } from '../support/auth-flow';
import {
  createGreenMailUser,
  deleteGreenMailUser,
  listSubjects,
  openImap,
  rawMail,
} from '../support/greenmail';
import { addImapAccount, waitForInbox } from '../support/mail-flow';
import { startTestApp, type TestApp } from '../support/test-app';

const FIRST_ID = '<ponuka@relay.test>';

describe('undo of a trash over the server', () => {
  let app: TestApp;
  let owner: GreenMailUser;
  let ownerImap: ImapFlow;

  beforeAll(async () => {
    owner = await createGreenMailUser('trash-undo');
    ownerImap = await openImap(owner);
    await ownerImap.mailboxCreate('Trash');
    app = await startTestApp({ env: { JOBS_ENABLED: 'true' } });
  });

  afterAll(async () => {
    await app.close();
    await ownerImap.logout();
    await deleteGreenMailUser(owner);
  });

  const append = (subject: string, messageId: string, inReplyTo?: string) =>
    ownerImap.append(
      'INBOX',
      rawMail({
        from: 'jana@klient.test',
        to: owner.email,
        subject,
        body: 'Ahoj',
        messageId,
        inReplyTo,
      }),
    );

  const resync = async (token: string, accountId: AccountId): Promise<void> => {
    app.clock.advance(1000);
    const expected = app.clock.now().toISOString();
    await app.api.ok(api.sync.now, { body: { accountId } }, token);
    await expect
      .poll(
        async () =>
          (await app.api.ok(api.accounts.list, {}, token)).find((item) => item.id === accountId)
            ?.lastSyncedAt,
        { timeout: 10_000 },
      )
      .toBe(expected);
  };

  const act = (token: string, threadId: ThreadId, action: ThreadAction) =>
    app.api.ok(api.threads.action, { params: { id: threadId }, body: action }, token);

  it('returns only the reply the trash moved and leaves the earlier trashed message in Trash', async () => {
    await append('Ponuka', FIRST_ID);
    const token = (await registerUser(app.api, `undo-${owner.email}`)).accessToken;
    const account = await addImapAccount(app.api, token, owner);
    const [thread] = await waitForInbox(app.api, token, (items) => items.length === 1);
    expect(thread).toBeDefined();
    if (thread === undefined) {
      return;
    }
    await act(token, thread.id, { type: 'trash' });
    await append('Re: Ponuka', '<odpoved@relay.test>', FIRST_ID);
    await resync(token, account.id);
    await waitForInbox(app.api, token, (items) => items.some((item) => item.id === thread.id));
    await act(token, thread.id, { type: 'trash' });
    expect((await listSubjects(ownerImap, 'Trash')).sort()).toEqual(['Ponuka', 'Re: Ponuka']);

    const undone = await act(token, thread.id, { type: 'undoTrash' });

    expect(undone.state).toBe('inbox');
    expect(await listSubjects(ownerImap, 'INBOX')).toEqual(['Re: Ponuka']);
    expect(await listSubjects(ownerImap, 'Trash')).toEqual(['Ponuka']);
  }, 60_000);
});
