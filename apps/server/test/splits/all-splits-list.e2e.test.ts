import type { GreenMailUser } from '@relay/config/test-infra';
import { api } from '@relay/shared/api';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { registerUser } from '../support/auth-flow';
import { createGreenMailUser, deleteGreenMailUser, openImap, rawMail } from '../support/greenmail';
import { addImapAccount, waitForInbox } from '../support/mail-flow';
import { startTestApp, type TestApp } from '../support/test-app';

const NEWS = 'Novinky na december';
const MAIN = 'Porada o 10';

describe('inbox with every split over the server', () => {
  let app: TestApp;
  let owner: GreenMailUser;

  beforeAll(async () => {
    owner = await createGreenMailUser('allsplits');
    const imap = await openImap(owner);
    const append = (from: string, subject: string) =>
      imap.append('INBOX', rawMail({ from, to: owner.email, subject, body: 'Ahoj' }));
    await append('info@news.example.com', NEWS);
    await append('jana@example.com', MAIN);
    await imap.logout();
    app = await startTestApp({ env: { JOBS_ENABLED: 'true' } });
  });

  afterAll(async () => {
    await app.close();
    await deleteGreenMailUser(owner);
  });

  it('adds mail of an exclusive split only with the flag', async () => {
    const { accessToken } = await registerUser(app.api, `allsplits-${owner.email}`);
    await app.api.ok(
      api.splits.replace,
      {
        body: {
          splits: [
            {
              accountId: null,
              name: 'Newsletter',
              order: 0,
              exclusive: true,
              rules: [{ type: 'fromDomain', domain: 'news.example.com' }],
            },
          ],
        },
      },
      accessToken,
    );
    await addImapAccount(app.api, accessToken, owner);
    await waitForInbox(app.api, accessToken, (items) =>
      items.some((thread) => thread.subject === MAIN),
    );
    const subjects = async (query: { allSplits?: boolean }): Promise<string[]> =>
      (
        await app.api.ok(api.threads.list, { query: { view: 'inbox', ...query } }, accessToken)
      ).items
        .map((thread) => thread.subject)
        .sort();

    await expect
      .poll(() => subjects({ allSplits: true }), { timeout: 20_000, interval: 250 })
      .toEqual([NEWS, MAIN]);
    expect(await subjects({})).toEqual([MAIN]);
    expect(await subjects({ allSplits: false })).toEqual([MAIN]);
  }, 60_000);
});
