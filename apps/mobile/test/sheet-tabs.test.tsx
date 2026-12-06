import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { tabIds } from '../src/shell/tab-ids';
import { type MobileTab, useMobileUi } from '../src/state/mobile-ui-store';
import { actionClient } from './support/action-client';
import { advance, editor, openReply, send, UNDO_MS, write } from './support/composer';
import { rowSubjects, rows, subjectsOf } from './support/mail-list';
import { findThreads, renderSearch, searchField, searchFor, settle } from './support/search';
import { sendRecorder } from './support/send-recorder';
import { rowAction, rowOf, stubRowWidth } from './support/swipe';
import { layer, openThread, queryLayer } from './support/thread-screen';

const panel = (tab: MobileTab): HTMLElement => {
  const found = document.getElementById(tabIds(tab).panel);
  expect(found).not.toBeNull();
  return found ?? document.body;
};

const selectTab = (tab: MobileTab): void => {
  act(() => {
    useMobileUi.getState().selectTab(tab);
  });
};

const openAccounts = (tab: MobileTab): void => {
  fireEvent.click(within(panel(tab)).getByRole('button', { name: /^Účet: / }));
  expect(screen.getByRole('dialog', { name: 'Účet' })).toBeDefined();
};

const clickCard = (name: RegExp): void => {
  act(() => {
    within(document.querySelector<HTMLElement>('.m-toasts') ?? document.body)
      .getByRole('button', { name })
      .click();
  });
};

const replyFromSearch = async (onSend?: () => Promise<void>) => {
  const { outbox } = sendRecorder(onSend);
  const { base } = actionClient({ outbox });
  await renderSearch({ client: base });
  const found = await findThreads(base, 'web');
  await searchFor('web');
  expect(rowSubjects()).toEqual(subjectsOf(found));
  fireEvent.click(rows()[0] ?? document.body, { detail: 0 });
  await settle();
  openReply();
  write('Text', 'Pozriem sa na to');
  send();
  return { found };
};

const expectSearchAgain = async (found: Awaited<ReturnType<typeof findThreads>>) => {
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(within(editor()).getByLabelText<HTMLTextAreaElement>('Text').value).toBe(
    'Pozriem sa na to',
  );
  expect(editor().contains(document.activeElement)).toBe(true);
  await settle();
  fireEvent.click(screen.getByRole('button', { name: 'Zavrieť' }));
  fireEvent.click(screen.getByRole('button', { name: 'Zahodiť' }));
  fireEvent.click(screen.getByRole('button', { name: /^Späť na / }));
  await settle();
  expect(queryLayer()).toBeNull();
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(useMobileUi.getState()).toMatchObject({ tab: 'search', scope: 'all' });
  expect(searchField().value).toBe('web');
  expect(rowSubjects()).toEqual(subjectsOf(found));
  expect(panel('tasks').contains(document.activeElement)).toBe(false);
  selectTab('tasks');
  expect(screen.queryByRole('dialog')).toBeNull();
};

describe('sheets of a tab', () => {
  beforeEach(stubRowWidth);

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('close when Späť of a reply returns to another tab', async () => {
    const { found } = await replyFromSearch();
    selectTab('tasks');
    openAccounts('tasks');
    clickCard(/^Späť/);
    await expectSearchAgain(found);
  });

  it('close when Otvoriť of a failed reply returns to another tab', async () => {
    const { found } = await replyFromSearch(() => Promise.reject(new Error('Nejde to')));
    selectTab('tasks');
    openAccounts('tasks');
    await advance(UNDO_MS);
    clickCard(/^Otvoriť/);
    await expectSearchAgain(found);
  });

  it.each(['mail', 'tasks', 'search'] as const)(
    'close the accounts of %s with any change of the tab',
    async (tab) => {
      await renderSearch();
      selectTab(tab);
      openAccounts(tab);
      selectTab(tab === 'search' ? 'mail' : 'search');
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(document.querySelector('.m-background')?.hasAttribute('inert')).toBe(false);
      selectTab(tab);
      expect(screen.queryByRole('dialog')).toBeNull();
      openAccounts(tab);
    },
  );

  it('close the folders and the reminder of a row', async () => {
    await renderSearch();
    selectTab('mail');
    fireEvent.click(screen.getByRole('button', { name: 'Doručená pošta' }));
    expect(screen.getByRole('dialog', { name: 'Priečinok' })).toBeDefined();
    selectTab('tasks');
    expect(screen.queryByRole('dialog')).toBeNull();
    selectTab('mail');
    const [thread] = (await actionClient().base.listThreads({ view: 'inbox' })).items;
    fireEvent.click(rowAction('Pripomenúť', rowOf(thread)));
    expect(screen.getByRole('dialog', { name: 'Pripomenúť' })).toBeDefined();
    selectTab('tasks');
    expect(screen.queryByRole('dialog')).toBeNull();
    selectTab('mail');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('stay open in a thread and in the editor', async () => {
    await renderSearch();
    const [thread] = (await actionClient().base.listThreads({ view: 'inbox' })).items;
    expect(thread).toBeDefined();
    if (thread !== undefined) {
      openThread(thread.id, 'search');
    }
    await settle();
    fireEvent.click(within(layer()).getByRole('button', { name: 'Pripomenúť' }));
    selectTab('tasks');
    expect(screen.getByRole('dialog', { name: 'Pripomenúť' })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Zavrieť' }));
    openReply();
    fireEvent.click(within(editor()).getByRole('button', { name: /^Od / }));
    selectTab('mail');
    const sender = screen.getByRole('dialog', { name: 'Od' });
    fireEvent.click(within(sender).getByRole('button', { name: 'Zavrieť' }));
    write('Text', 'Rozpísané');
    fireEvent.click(within(editor()).getByRole('button', { name: 'Zavrieť' }));
    selectTab('search');
    expect(screen.getByRole('alertdialog')).toBeDefined();
  });
});
