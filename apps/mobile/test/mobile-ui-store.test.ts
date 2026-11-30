import { demoIds } from '@relay/client/demo';
import { describe, expect, it } from 'vitest';
import { resetMobileUi, useMobileUi } from '../src/state/mobile-ui-store';

const splitId = demoIds.split('jira');
const threadId = demoIds.thread('t1');

describe('mobile UI store', () => {
  it('forgets the split when the account or the folder changes', () => {
    const { selectScope, selectSplit, selectView } = useMobileUi.getState();
    selectSplit(splitId);
    expect(useMobileUi.getState().splitId).toBe(splitId);
    selectScope(demoIds.account('work'));
    expect(useMobileUi.getState().splitId).toBeNull();
    selectSplit(splitId);
    selectView('done');
    expect(useMobileUi.getState()).toMatchObject({ view: 'done', splitId: null });
  });

  it('opens a thread with its origin and closes it', () => {
    const { closeThread, openThread } = useMobileUi.getState();
    openThread(threadId, 'tasks');
    expect(useMobileUi.getState().opened).toEqual({ threadId, origin: 'tasks' });
    closeThread();
    expect(useMobileUi.getState().opened).toBeNull();
  });

  it('resets to the inbox of all accounts', () => {
    useMobileUi.getState().selectTab('search');
    useMobileUi.getState().selectView('sent');
    resetMobileUi();
    expect(useMobileUi.getState()).toMatchObject({
      tab: 'mail',
      scope: 'all',
      view: 'inbox',
      splitId: null,
      opened: null,
    });
  });
});
