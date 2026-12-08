import type { MailClient } from '@relay/client';
import { type DemoMailClientOptions, demoIds } from '@relay/client/demo';
import { demoClientWith } from '../../../test/support/demo-threads';
import { gatedLists } from '../../../test/support/search-driver';
import { addArchivedThread } from '../../../test/support/server-search-driver';
import { RemovalLog } from '../../features/accounts/removal-log';
import { removalAwareClient } from '../removal-aware-client';

const EFA = demoIds.account('efa');
const FL = demoIds.account('fl');
const ARCHIVED_SUBJECT = 'Kalamár v archíve';

const withArchivedThreads = (options: Omit<DemoMailClientOptions, 'state'>): MailClient =>
  demoClientWith((state) => {
    addArchivedThread(state, { id: 'kalamar-efa', account: 'efa', subject: ARCHIVED_SUBJECT });
    addArchivedThread(state, { id: 'kalamar-fl', account: 'fl', subject: ARCHIVED_SUBJECT });
  }, options);

describe('removal aware client', () => {
  it('drops the threads of an account removed while the page loaded', async () => {
    const lists = gatedLists(() => true);
    const log = new RemovalLog();
    const client = removalAwareClient(
      demoClientWith(undefined, { threadList: lists.threadList }),
      log,
    );
    const loading = client.listThreads({ view: 'inbox', limit: 200 });

    log.remove(FL);
    lists.release();
    const page = await loading;
    const later = await client.listThreads({ view: 'inbox', limit: 200 });

    expect(page.items.some(({ accountId }) => accountId === EFA)).toBe(true);
    expect(page.items.filter(({ accountId }) => accountId === FL)).toEqual([]);
    expect(later.items.some(({ accountId }) => accountId === FL)).toBe(true);
    expect([...log.pending()]).toEqual([]);
  });

  it('drops the server hits of an account removed while the search ran', async () => {
    const log = new RemovalLog();
    const client = removalAwareClient(withArchivedThreads({ serverSearch: { delayMs: 20 } }), log);
    const searching = client.searchServer({ requestId: 'r-1', q: 'kalamár' });

    log.remove(FL);
    const response = await searching;

    expect(response.hits.map(({ thread }) => thread.accountId)).toEqual([EFA]);
    expect(response.requestId).toBe('r-1');
  });

  it('settles its ticket when the call rejects', async () => {
    const log = new RemovalLog();
    const client = removalAwareClient(
      demoClientWith(undefined, { serverSearch: { delayMs: 20, fails: () => true } }),
      log,
    );
    const searching = client.searchServer({ requestId: 'r-2', q: 'kalamár' });

    log.remove(FL);

    await expect(searching).rejects.toThrow('Hľadanie na serveri zlyhalo.');
    expect([...log.pending()]).toEqual([]);
  });

  it('passes every other call through', async () => {
    const inner = demoClientWith();
    const client = removalAwareClient(inner, new RemovalLog());

    expect(await client.listAccounts()).toEqual(await inner.listAccounts());
  });

  it('refuses a thread of an account removed while it loaded', async () => {
    const log = new RemovalLog();
    const inner = demoClientWith();
    const client = removalAwareClient(inner, log);
    const { items } = await inner.listThreads({ view: 'inbox', limit: 200 });
    const removedThread = items.find(({ accountId }) => accountId === FL);
    const keptThread = items.find(({ accountId }) => accountId === EFA);
    expect(removedThread).toBeDefined();
    expect(keptThread).toBeDefined();
    if (removedThread === undefined || keptThread === undefined) {
      return;
    }
    const loadingRemoved = client.getThread(removedThread.id);
    const loadingKept = client.getThread(keptThread.id);

    log.remove(FL);

    await expect(loadingRemoved).rejects.toMatchObject({ code: 'not_found' });
    expect((await loadingKept).thread.id).toBe(keptThread.id);
    expect((await client.getThread(removedThread.id)).thread.id).toBe(removedThread.id);
    expect([...log.pending()]).toEqual([]);
  });
});
