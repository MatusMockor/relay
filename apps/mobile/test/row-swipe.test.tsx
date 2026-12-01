import type { ThreadSummary } from '@relay/shared';
import { act, createEvent, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '../src/composition/AppProviders';
import { SwipeRow } from '../src/mail/SwipeRow';
import { useMobileUi } from '../src/state/mobile-ui-store';
import { actionClient } from './support/action-client';
import { advance } from './support/composer';
import { advanceTapClock, freezeEventClock, freezeTapClock } from './support/frozen-clock';
import { hold } from './support/list-clients';
import { expectRows, rowSubjects, subjectsOf, tap } from './support/mail-list';
import { expectFinished } from './support/mutation-log';
import { renderInbox } from './support/render-inbox';
import { testDependencies, testQueryClient } from './support/render-mobile';
import {
  AT_REST,
  liftSecondFinger,
  moveBy,
  moveSecondFinger,
  pointerClick,
  press,
  release,
  releaseBy,
  rowAction,
  rowOf,
  secondFinger,
  stubRowWidth,
  surfaceOf,
  swipe,
  swipeLook,
} from './support/swipe';
import { closeThread } from './support/thread-screen';

const HOLD_MS = 400;
const TAP_GUARD_MS = 350;

const opened = () => useMobileUi.getState().opened?.threadId ?? null;

const tapRow = (row: HTMLElement): void => {
  press(row);
  release(row);
  pointerClick(row);
};

describe('row swipe', () => {
  beforeEach(() => {
    stubRowWidth();
    freezeEventClock();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('follows the finger and shows when releasing commits', async () => {
    const { row } = await renderInbox();
    press(row);
    moveBy(row, 10);
    expect(swipeLook(row)).toEqual(AT_REST);
    moveBy(row, 116);
    expect(swipeLook(row)).toEqual({ x: '116px', side: 'done', armed: false });
    moveBy(row, 117);
    expect(swipeLook(row)).toEqual({ x: '117px', side: 'done', armed: true });
    moveBy(row, -40);
    expect(swipeLook(row)).toEqual({ x: '-40px', side: 'remind', armed: false });
    release(row);
    expect(swipeLook(row)).toEqual(AT_REST);
  });

  it.each(['row', 'another row', 'header'])('cancels on a second finger on the %s', async (on) => {
    const { row, items, calls } = await renderInbox();
    const targets: Record<string, HTMLElement> = {
      row,
      'another row': rowOf(items[1]),
      header: screen.getByRole('heading', { name: 'Doručená pošta' }),
    };
    press(row);
    moveBy(row, 200);
    secondFinger(targets[on] ?? document.body);
    expect(swipeLook(row)).toEqual(AT_REST);
    moveBy(row, 250);
    expect(swipeLook(row)).toEqual(AT_REST);
    release(row);
    pointerClick(row);
    expect(opened()).toBeNull();
    await expectRows(items);
    expect(calls).toEqual([]);
  });

  it('ignores moves and releases of other fingers', async () => {
    const { row, items, calls } = await renderInbox();
    secondFinger(row);
    moveSecondFinger(row, 200);
    expect(swipeLook(row)).toEqual(AT_REST);
    press(row);
    moveBy(row, 60);
    moveSecondFinger(row, 250);
    liftSecondFinger(row, 250);
    expect(swipeLook(row)).toEqual({ x: '60px', side: 'done', armed: false });
    release(row);
    await expectRows(items);
    expect(calls).toEqual([]);
  });

  it('never swipes after locking to scrolling', async () => {
    const { row, calls } = await renderInbox();
    press(row);
    moveBy(row, 5, 11);
    moveBy(row, 300, 11);
    moveBy(row, -300, 0);
    expect(swipeLook(row)).toEqual(AT_REST);
    release(row);
    expect(calls).toEqual([]);
    expect(screen.queryByRole('dialog')).toBeNull();
    swipe(row, -200);
    expect(screen.getByRole('dialog', { name: 'Pripomenúť' })).toBeDefined();
  });

  it.each([120, -120])('does nothing when %i px is taken back before the release', async (dx) => {
    const { row, items, calls } = await renderInbox();
    press(row);
    moveBy(row, dx);
    expect(swipeLook(row).armed).toBe(true);
    releaseBy(row, dx * 0.75);
    expect(swipeLook(row)).toEqual(AT_REST);
    pointerClick(row);
    expect(opened()).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
    await expectRows(items);
    expect(calls).toEqual([]);
  });

  it('commits when only the release passes the commit distance', async () => {
    const { row, items, queryClient } = await renderInbox();
    press(row);
    moveBy(row, -90);
    releaseBy(row, -120);
    expect(screen.getByRole('dialog', { name: 'Pripomenúť' })).toBeDefined();
    expect(swipeLook(row)).toEqual(AT_REST);
    tap('Zavrieť');
    press(row);
    moveBy(row, 90);
    releaseBy(row, 120);
    expect(swipeLook(row)).toEqual({ x: '120px', side: 'done', armed: true });
    await expectFinished(queryClient, ['done']);
    await expectRows(items.slice(1));
  });

  it('treats the release of a pending touch as its last move', async () => {
    const { row, items, first, calls, queryClient } = await renderInbox();
    press(row);
    releaseBy(row, 10);
    pointerClick(row);
    expect(opened()).toBe(first.id);
    freezeTapClock();
    closeThread();
    advanceTapClock(TAP_GUARD_MS);
    press(row);
    releaseBy(row, 117, 90);
    expect(swipeLook(row)).toEqual(AT_REST);
    press(row);
    moveBy(row, 0, 20);
    releaseBy(row, 200, 20);
    expect(swipeLook(row)).toEqual(AT_REST);
    expect(calls).toEqual([]);
    press(row);
    releaseBy(row, 117);
    pointerClick(row);
    expect(opened()).toBeNull();
    await expectFinished(queryClient, ['markRead', 'done']);
    await expectRows(items.slice(1));
  });

  it.each([60, -60])('ignores the click after a %i px swipe, not the next tap', async (dx) => {
    const { row, items } = await renderInbox();
    swipe(row, dx);
    pointerClick(row);
    expect(opened()).toBeNull();
    tapRow(row);
    expect(opened()).toBe(items[0]?.id);
  });

  it('opens the row with a tap when the browser sends no click after a swipe', async () => {
    const { row, items } = await renderInbox();
    swipe(row, 60);
    tapRow(row);
    expect(opened()).toBe(items[0]?.id);
  });

  it('lets a later pointer click through once the swipe is over', async () => {
    const { row, items } = await renderInbox();
    swipe(row, 60);
    const click = createEvent.click(row, { detail: 1 });
    Object.defineProperty(click, 'timeStamp', { value: click.timeStamp + 1_000 });
    fireEvent(row, click);
    expect(opened()).toBe(items[0]?.id);
  });

  it('lets keys and assistive technology activate the row right after a swipe', async () => {
    const { row, first, queryClient } = await renderInbox();
    swipe(row, 60);
    fireEvent.click(row);
    expect(opened()).toBe(first.id);
    freezeTapClock();
    closeThread();
    advanceTapClock(TAP_GUARD_MS);
    pointerClick(row);
    expect(opened()).toBeNull();
    swipe(row, 60);
    fireEvent.click(rowAction('Hotovo', row));
    await expectFinished(queryClient, ['markRead', 'done']);
  });

  it('captures the pointer only after the horizontal lock', async () => {
    const { row } = await renderInbox();
    const captured: number[] = [];
    surfaceOf(row).setPointerCapture = (pointerId) => {
      captured.push(pointerId);
    };
    press(row);
    moveBy(row, 8);
    expect(captured).toEqual([]);
    moveBy(row, 40);
    moveBy(row, 80);
    expect(captured).toEqual([1]);
    release(row);
    press(row);
    moveBy(row, 0, 40);
    release(row);
    expect(captured).toEqual([1]);
  });

  it('names the actions of a thread without a subject like its row', async () => {
    const { base, client } = actionClient();
    const [first] = (await base.listThreads({ view: 'inbox' })).items;
    expect(first).toBeDefined();
    const thread = { ...first, subject: '', jiraKey: null } as ThreadSummary;
    const ignore = () => undefined;
    render(
      <AppProviders dependencies={testDependencies({ client })} queryClient={testQueryClient()}>
        <SwipeRow thread={thread} onOpen={ignore} onDone={ignore} onRemind={ignore} />
      </AppProviders>,
    );
    expect(document.querySelector('.m-row-subject')?.textContent).toBe('(bez predmetu)');
    expect(screen.getByRole('button', { name: /^Hotovo: \(bez predmetu\), od / })).toBeDefined();
    expect(
      screen.getByRole('button', { name: /^Pripomenúť: \(bez predmetu\), od / }),
    ).toBeDefined();
  });

  it('keeps a committed row in place until it leaves the list', async () => {
    const gate = hold();
    const { row, items } = await renderInbox({ intercept: () => gate.released });
    const looks: unknown[] = [];
    const observer = new MutationObserver(() => {
      looks.push(row.isConnected ? swipeLook(row) : 'removed');
    });
    observer.observe(document.body, { attributes: true, childList: true, subtree: true });
    vi.useFakeTimers();
    swipe(row, 200);
    expect(swipeLook(row)).toEqual({ x: '200px', side: 'done', armed: true });
    await advance(HOLD_MS - 1);
    observer.disconnect();
    expect(row.isConnected).toBe(false);
    expect(looks).toContain('removed');
    expect(looks).not.toContainEqual(AT_REST);
    expect(rowSubjects()).toEqual(subjectsOf(items.slice(1)));
    act(gate.release);
  });

  it('returns a committed row that stays in the list', async () => {
    const gate = hold();
    const { row, items, first, queryClient, types } = await renderInbox({
      intercept: () => gate.released,
    });
    swipe(row, 200);
    await expectRows(items.slice(1));
    await act(() => queryClient.invalidateQueries());
    await expectRows(items);
    const again = rowOf(first);
    expect(swipeLook(again)).toEqual(AT_REST);
    vi.useFakeTimers();
    swipe(again, 200);
    act(() => {
      vi.advanceTimersByTime(HOLD_MS - 1);
    });
    expect(swipeLook(again)).toEqual({ x: '200px', side: 'done', armed: true });
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(swipeLook(again)).toEqual(AT_REST);
    vi.useRealTimers();
    expect(types()).toEqual(['done']);
    act(gate.release);
    await expectRows(items.slice(1));
  });
});
