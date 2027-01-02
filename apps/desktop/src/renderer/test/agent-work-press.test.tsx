// @vitest-environment jsdom
import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SOURCES } from '../src/state/folders';
import { setUi } from '../src/state/ui-store';
import { HERMES_WORK, PAPERCLIP_WORK } from './support/agent-work-bridge';
import { click } from './support/messenger';
import { inWork, openWork, resetWork, settled, showWork } from './support/open-work';
import {
  actButton,
  afterSettling,
  changeRuns,
  CHAT,
  CHAT_RUN,
  COFFEE,
  COFFEE_RUN,
  coffee,
  heldAnswer,
  inSeries,
  isDone,
  isOpened,
  isReady,
  ROOM,
  ROOM_RUN,
  seriesBar,
} from './support/series-work';
import { workStub } from './support/work-fixture';

const TWO = [COFFEE_RUN, ROOM_RUN];
const THREE = [COFFEE_RUN, CHAT_RUN, ROOM_RUN];

const openHeld = async (open: () => void): Promise<void> => {
  await act(async () => {
    open();
    await Promise.resolve();
  });
};

const approveHeld = async () => {
  const shown = await inSeries(TWO);
  const held = heldAnswer();
  shown.stub.written = held.answer;
  await isReady(COFFEE);
  return { ...shown, held };
};

describe('a press that began before the next run was shown', () => {
  beforeEach(resetWork);
  afterEach(resetWork);

  it('sends one decision for a double click across the move', async () => {
    const { stub } = await inSeries(TWO);
    await isReady(COFFEE);
    fireEvent.click(actButton('Schváliť'), { detail: 1 });
    await isOpened(ROOM);
    const approve = await inWork().findByRole('button', { name: 'Schváliť' });
    expect(fireEvent.mouseDown(approve, { detail: 2 })).toBe(false);
    fireEvent.click(approve, { detail: 2 });
    expect(fireEvent.mouseDown(approve, { detail: 1 })).toBe(false);
    fireEvent.click(approve, { detail: 1 });
    await afterSettling();
    expect(fireEvent.mouseDown(actButton('Schváliť'), { detail: 2 })).toBe(false);
    fireEvent.click(actButton('Schváliť'), { detail: 2 });
    await settled();
    expect(stub.writes.decide).toMatchObject([{ ref: PAPERCLIP_WORK }]);
    await isOpened(ROOM);
  });

  it('sends one decision for a held Enter', async () => {
    const { stub } = await inSeries(TWO);
    await isReady(COFFEE);
    const first = actButton('Schváliť');
    act(() => {
      first.focus();
    });
    fireEvent.keyDown(first, { key: 'Enter' });
    fireEvent.click(first, { detail: 0 });
    await isReady(ROOM);
    await afterSettling();
    const second = actButton('Schváliť');
    expect(document.activeElement).not.toBe(second);
    expect(fireEvent.keyDown(second, { key: 'Enter', repeat: true })).toBe(false);
    fireEvent.click(second, { detail: 0 });
    await settled();
    expect(stub.writes.decide).toHaveLength(1);

    fireEvent.keyUp(second, { key: 'Enter' });
    await settled();
    fireEvent.keyDown(second, { key: 'Enter' });
    fireEvent.click(second, { detail: 0 });
    await settled();
    expect(stub.writes.decide).toHaveLength(2);
  });

  it('never decides the next request after the last one was gone for a moment', async () => {
    const { stub } = workStub(coffee());
    await showWork(stub, PAPERCLIP_WORK);
    click(actButton('Schváliť'));
    act(() => {
      stub.setDetail(coffee({ requests: [] }));
    });
    act(() => {
      stub.setDetail(coffee({ requests: [{ kind: 'review', id: 'review-2' }] }));
    });
    click(actButton('Schváliť'));
    await settled();
    expect(stub.writes.decide).toMatchObject([{ requestId: 'review-1' }]);
    await afterSettling();
    click(actButton('Schváliť'));
    await settled();
    expect(stub.writes.decide).toHaveLength(2);
  });

  it('ignores a mouse button pressed on the run before', async () => {
    const { stub, held } = await approveHeld();
    click(actButton('Schváliť'));
    fireEvent.pointerDown(actButton('Schváliť'));
    await openHeld(held.open);
    await isReady(ROOM);
    await afterSettling();
    fireEvent.keyDown(document.body, { key: 'Shift' });
    fireEvent.pointerUp(actButton('Schváliť'));
    fireEvent.click(actButton('Schváliť'), { detail: 1 });
    await settled();
    expect(stub.writes.decide).toHaveLength(1);

    fireEvent.pointerDown(actButton('Schváliť'));
    fireEvent.click(actButton('Schváliť'), { detail: 1 });
    await settled();
    expect(stub.writes.decide).toHaveLength(2);
  });

  it('does nothing when the requests change under a press', async () => {
    const { stub } = await inSeries(TWO);
    await isReady(COFFEE);
    fireEvent.pointerDown(actButton('Schváliť'));
    act(() => {
      stub.setDetail(coffee({ requests: [{ kind: 'review', id: 'review-9' }] }));
    });
    fireEvent.click(actButton('Schváliť'), { detail: 1 });
    await afterSettling();
    fireEvent.click(actButton('Schváliť'), { detail: 1 });
    await settled();
    expect(stub.writes.decide).toEqual([]);
  });
});

describe('what stops the series', () => {
  beforeEach(resetWork);
  afterEach(resetWork);

  it('stays with an uncertain decision, also when it turns out to be delivered', async () => {
    const { stub } = await inSeries(TWO);
    await isReady(COFFEE);
    stub.written = { status: 'uncertain', message: 'Spojenie spadlo.' };
    click(actButton('Schváliť'));
    expect(await inWork().findByText(/Neisté rozhodnutie/)).toBeDefined();
    act(() => {
      stub.setDetail(coffee({ requests: [], state: 'done' }));
    });
    await settled();
    await isOpened(COFFEE);
    expect(stub.writes.decide).toHaveLength(1);
  });

  it('stays with a refused decision and says why once', async () => {
    const { stub } = await inSeries(TWO);
    await isReady(COFFEE);
    stub.failure = { code: 'conflict', message: 'Úloha sa medzitým zmenila.' };
    click(actButton('Schváliť'));
    await settled();
    await isOpened(COFFEE);
    expect(inWork().getAllByText(/Úloha sa medzitým zmenila\./)).toHaveLength(1);
    expect(seriesBar().getByRole('button', { name: 'Preskočiť' })).toBeDefined();
  });

  it('is never moved by a late answer of the run before', async () => {
    const shown = await inSeries(THREE);
    const held = heldAnswer();
    shown.stub.written = held.answer;
    await isReady(COFFEE);
    click(actButton('Schváliť'));
    click(actButton('Preskočiť'));
    await isReady(CHAT);
    await openHeld(held.open);
    await settled();
    await isOpened(CHAT);
    expect(shown.stub.writes.decide).toHaveLength(1);
    expect(inWork().getByRole('button', { name: 'Povoliť raz' }).hasAttribute('disabled')).toBe(
      false,
    );
    click(actButton('Preskočiť'));
    await isReady(ROOM);
    click(actButton('Preskočiť'));
    expect(await screen.findByText('Vybavené 0, preskočené 3')).toBeDefined();
    changeRuns(shown.agents, [isDone(COFFEE_RUN), CHAT_RUN, ROOM_RUN]);
    expect(await screen.findByText('Vybavené 1, preskočené 2')).toBeDefined();
  });

  it('keeps the current run when its source disappears from the overview', async () => {
    const { agents, stub } = await inSeries(TWO);
    await isReady(COFFEE);
    changeRuns(agents, []);
    act(() => {
      agents.publish({ type: 'source.removed', source: 'paperclip' });
    });
    await settled();
    await isOpened(COFFEE);
    expect(stub.writes.decide).toEqual([]);
  });

  it('passes the runs of a source hidden meanwhile and reads nothing from it', async () => {
    const { stub } = await inSeries(THREE);
    await isReady(COFFEE);
    act(() => {
      setUi({ folder: SOURCES });
    });
    click(await screen.findByRole('button', { name: 'Skryť Hermes' }));
    await screen.findByRole('button', { name: 'Zobraziť Hermes' });
    openWork(PAPERCLIP_WORK);
    await isReady(COFFEE);
    click(actButton('Schváliť'));
    await isReady(ROOM);
    expect(stub.watching.filter(({ source }) => source === 'hermes')).toEqual([]);
    click(actButton('Schváliť'));
    expect(await screen.findByText('Vybavené 2, preskočené 0, medzitým vyriešené 1')).toBeDefined();
  });

  it('offers no decision of a source hidden while its run was open', async () => {
    const { stub } = await inSeries(THREE);
    await isReady(COFFEE);
    act(() => {
      setUi({ folder: SOURCES });
    });
    click(await screen.findByRole('button', { name: 'Skryť Paperclip' }));
    await screen.findByRole('button', { name: 'Zobraziť Paperclip' });
    openWork(PAPERCLIP_WORK);
    await settled();
    expect(screen.queryByRole('button', { name: 'Schváliť' })).toBeNull();
    openWork(HERMES_WORK);
    await isReady(CHAT);
    click(actButton('Povoliť raz'));
    expect(await screen.findByText('Vybavené 1, preskočené 0, medzitým vyriešené 2')).toBeDefined();
    expect(stub.writes.decide).toMatchObject([{ ref: HERMES_WORK }]);
  });
});
