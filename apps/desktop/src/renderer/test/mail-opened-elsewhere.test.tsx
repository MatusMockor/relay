// @vitest-environment jsdom
import { demoIds } from '@relay/client/demo';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openThread, selectFolder } from '../src/features/mail/navigation';
import { openSearchResult } from '../src/features/search/search-actions';
import { AGENTS, type Folder, INBOX, NEXT } from '../src/state/folders';
import { setUi, useUiStore } from '../src/state/ui-store';
import { demoClient, press } from './features-support';
import { choose, rightClick } from './support/folder-menu';
import { nextRegion, renderNext, resetNext } from './support/render-next';
import { openHubPalette, pressEnter } from './support/search-hub';

const THREAD = demoIds.thread('c-lunch');

const ui = () => useUiStore.getState();

const key = (name: string, init: KeyboardEventInit = {}) => press(name, init, document.body);

const toolbar = () => {
  const nav = document.querySelector<HTMLElement>('.t-nav');
  expect(nav).not.toBeNull();
  return within(nav ?? document.body);
};

const waitForMail = async (): Promise<void> => {
  await screen.findByRole('heading', { level: 1 });
  await waitFor(() => {
    expect(toolbar().getByRole('button', { name: 'Odpovedať' })).toBeDefined();
  });
};

const openFromNext = async (): Promise<string> => {
  await screen.findByRole('region', { name: 'Na rade' });
  const group = await nextRegion().findByRole('group', { name: /^Dôležitá pošta/ });
  const [first] = within(group).getAllByRole('option');
  fireEvent.doubleClick(first ?? document.body);
  await waitForMail();
  return ui().openThreadId ?? '';
};

const openIn = async (folder: Folder, open: () => void): Promise<void> => {
  await screen.findByRole('region', { name: 'Na rade' });
  act(() => {
    selectFolder(folder);
  });
  act(open);
  await waitForMail();
};

const expectNext = (): void => {
  expect(ui()).toMatchObject({ folder: NEXT, openThreadId: null });
  expect(nextRegion().getAllByRole('group').length).toBeGreaterThan(0);
};

describe('mail opened from Na rade', () => {
  beforeEach(resetNext);
  afterEach(resetNext);

  it('is answered with R and Escape returns to Na rade', async () => {
    renderNext();
    const threadId = await openFromNext();
    key('r');

    const area = await screen.findByRole('textbox', { name: 'Odpoveď' });
    expect(ui().reply?.threadId).toBe(threadId);
    press('Escape', {}, area);
    key('Escape');
    expectNext();
  });

  it.each([
    ['h', 'remind'],
    ['v', 'move'],
    ['l', 'labels'],
  ])('opens its dialog with %s', async (name, kind) => {
    renderNext();
    const threadId = await openFromNext();
    key(name);
    expect(ui().overlay).toMatchObject({ kind, threadId });
  });

  it.each([
    ['e', 'done'],
    ['#', 'trash'],
    ['!', 'spam'],
  ] as const)('is filed with %s and Na rade returns', async (name, view) => {
    const mail = demoClient();
    renderNext({ mail });
    const threadId = await openFromNext();
    key(name);

    expectNext();
    await waitFor(async () => {
      const { items } = await mail.listThreads({ view, limit: 200 });
      expect(items.map(({ id }) => id as string)).toContain(threadId);
    });
  });

  it('is filed from the toolbar', async () => {
    renderNext();
    await openFromNext();
    fireEvent.click(toolbar().getByRole('button', { name: 'Hotovo' }));
    expectNext();
  });

  it('is answered from the command palette', async () => {
    renderNext();
    const threadId = await openFromNext();
    pressEnter(await openHubPalette('Odpovedať'));
    expect(ui().reply?.threadId).toBe(threadId);
  });

  it('returns to Na rade through the history', async () => {
    renderNext();
    await openFromNext();
    fireEvent.mouseUp(window, { button: 3 });
    expectNext();
  });

  it('closes when mail is hidden', async () => {
    renderNext();
    await openFromNext();
    const sources = within(screen.getByRole('navigation', { name: 'Zdroje' }));
    rightClick(sources.getByRole('button', { name: /^Pošta/ }));
    await choose('Skryť zdroj');
    await waitFor(expectNext);
  });
});

describe('mail opened from another place', () => {
  beforeEach(resetNext);
  afterEach(resetNext);

  it('is answered and filed when a search opens it over the agents', async () => {
    renderNext();
    await openIn(AGENTS, () => {
      openSearchResult(THREAD, 'obed');
    });
    key('r');
    expect(ui().reply?.threadId).toBe(THREAD);
    act(() => {
      setUi({ reply: null });
    });
    key('e');
    expect(ui()).toMatchObject({ folder: AGENTS, openThreadId: null });
  });

  it('has its actions in a mail folder that does not list it', async () => {
    renderNext();
    await openIn({ kind: 'view', view: 'trash' }, () => {
      openThread(THREAD);
    });
    key('r');
    expect(ui().reply?.threadId).toBe(THREAD);
    expect(ui().folder).not.toEqual(INBOX);
  });
});
