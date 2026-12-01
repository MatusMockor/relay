import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useMobileUi } from '../src/state/mobile-ui-store';
import { freezeEventClock } from './support/frozen-clock';
import { expectRows } from './support/mail-list';
import { expectFinished } from './support/mutation-log';
import { renderInbox } from './support/render-inbox';
import {
  AT_REST,
  moveBy,
  pointerClick,
  press,
  release,
  stubRowWidth,
  surfaceOf,
  swipe,
  swipeLook,
} from './support/swipe';

type Inbox = Awaited<ReturnType<typeof renderInbox>>;

const FOLLOWING = { x: '200px', side: 'done', armed: true };

const renderSwiping = async (): Promise<Inbox> => {
  const inbox = await renderInbox();
  press(inbox.row);
  moveBy(inbox.row, 200);
  expect(swipeLook(inbox.row)).toEqual(FOLLOWING);
  return inbox;
};

const selectTab = (tab: 'mail' | 'tasks'): void => {
  act(() => {
    useMobileUi.getState().selectTab(tab);
  });
};

const setVisibility = (state: DocumentVisibilityState): void => {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
  fireEvent(document, new Event('visibilitychange'));
};

const expectNoAction = async ({ row, items, calls }: Inbox): Promise<void> => {
  expect(swipeLook(row)).toEqual(AT_REST);
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.querySelector('.m-toast')).toBeNull();
  expect(useMobileUi.getState().opened).toBeNull();
  await expectRows(items);
  expect(calls).toEqual([]);
};

describe('interrupted row swipe', () => {
  beforeEach(() => {
    stubRowWidth();
    freezeEventClock();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    [
      'the row loses the pointer',
      ({ row }: Inbox) => {
        fireEvent.lostPointerCapture(surfaceOf(row), { pointerId: 1 });
      },
    ],
    [
      'the app goes to the background',
      () => {
        setVisibility('hidden');
      },
    ],
    [
      'the window loses focus',
      () => {
        fireEvent(window, new Event('blur'));
      },
    ],
  ])('returns without an action when %s', async (_name, interrupt) => {
    const inbox = await renderSwiping();
    const { row, queryClient } = inbox;
    interrupt(inbox);
    expect(swipeLook(row)).toEqual(AT_REST);
    moveBy(row, 250);
    release(row);
    pointerClick(row);
    await expectNoAction(inbox);
    setVisibility('visible');
    swipe(row, 200);
    await expectFinished(queryClient, ['done']);
  });

  it('returns when another tab hides the inbox, before any other pointer event', async () => {
    const inbox = await renderSwiping();
    selectTab('tasks');
    await waitFor(() => {
      expect(swipeLook(inbox.row)).toEqual(AT_REST);
    });
    selectTab('mail');
    moveBy(inbox.row, 250);
    release(inbox.row);
    await expectNoAction(inbox);
  });

  it.each(['inert', 'hidden'])('never commits in a panel that is %s', async (attribute) => {
    const inbox = await renderSwiping();
    const panel = screen.getByRole('tabpanel', { name: 'Pošta' });
    panel.toggleAttribute(attribute, true);
    release(inbox.row);
    panel.toggleAttribute(attribute, false);
    await expectNoAction(inbox);
  });

  it('keeps following through changes that do not interrupt it', async () => {
    const { row, queryClient } = await renderSwiping();
    fireEvent.lostPointerCapture(row, { pointerId: 1 });
    fireEvent.lostPointerCapture(surfaceOf(row), { pointerId: 2 });
    setVisibility('visible');
    const tab = screen.getByRole('tab', { name: 'Pošta' });
    act(() => {
      tab.focus();
      tab.blur();
    });
    expect(swipeLook(row)).toEqual(FOLLOWING);
    release(row);
    await expectFinished(queryClient, ['done']);
  });

  it('keeps a committed row in place when its pointer capture ends', async () => {
    const { row, items, queryClient } = await renderSwiping();
    release(row);
    fireEvent.lostPointerCapture(surfaceOf(row), { pointerId: 1 });
    expect(swipeLook(row)).toEqual(FOLLOWING);
    await expectFinished(queryClient, ['done']);
    await expectRows(items.slice(1));
  });
});
