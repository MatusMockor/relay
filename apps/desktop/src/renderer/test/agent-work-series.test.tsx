// @vitest-environment jsdom
import { act, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { postponeRun } from '../src/features/agents/postponed/postponed-store';
import { useUiStore } from '../src/state/ui-store';
import { PAPERCLIP_WORK } from './support/agent-work-bridge';
import { click, typeInto } from './support/messenger';
import { field, inWork, resetWork, settled, showWork } from './support/open-work';
import {
  actButton,
  changeRuns,
  CHAT,
  CHAT_RUN,
  CODE,
  CODE_RUN,
  COFFEE,
  coffee,
  COFFEE_RUN,
  inSeries,
  isDone,
  isOpened,
  isReady,
  isSeriesShown,
  LATE,
  late,
  LATE_RUN,
  chat,
  PERMISSION,
  ROOM,
  room,
  ROOM_RUN,
  seriesBar,
  showRuns,
} from './support/series-work';
import { workStub } from './support/work-fixture';

const THREE = [COFFEE_RUN, CHAT_RUN, ROOM_RUN];
const decidedIds = (writes: readonly { readonly requestId: string }[]) =>
  writes.map(({ requestId }) => requestId);

describe('going through everything that waits', () => {
  beforeEach(resetWork);
  afterEach(resetWork);

  it('opens the next run of any source after each confirmed decision and sums it up', async () => {
    const { stub } = await inSeries(THREE);
    await isReady(COFFEE);
    expect(seriesBar().getByText('1 z 3')).toBeDefined();
    click(actButton('Schváliť'));
    await isReady(CHAT);
    expect(seriesBar().getByText('2 z 3')).toBeDefined();
    click(actButton('Povoliť raz'));
    await isReady(ROOM);
    click(actButton('Schváliť'));
    expect(await screen.findByText('Vybavené 3, preskočené 0')).toBeDefined();
    expect(decidedIds(stub.writes.decide)).toEqual(['review-1', 'permission-1', 'review-2']);
    click(actButton('Späť na zoznam'));
    expect(isSeriesShown()).toBe(false);
    expect(useUiStore.getState().folder.kind).toBe('next');
  });

  it('counts what was skipped and sends nothing for it', async () => {
    const { stub } = await inSeries(THREE);
    await isReady(COFFEE);
    click(actButton('Preskočiť'));
    await isReady(CHAT);
    click(actButton('Zamietnuť'));
    await isReady(ROOM);
    click(actButton('Preskočiť'));
    expect(await screen.findByText('Vybavené 1, preskočené 2')).toBeDefined();
    expect(decidedIds(stub.writes.decide)).toEqual(['permission-1']);
  });

  it('ends where it is and leaves the run open', async () => {
    await inSeries(THREE);
    await isReady(COFFEE);
    click(actButton('Ukončiť'));
    expect(isSeriesShown()).toBe(false);
    await isOpened(COFFEE);
    click(actButton('Schváliť'));
    await settled();
    await isOpened(COFFEE);
  });

  it('stays with a run until its last request is decided', async () => {
    const { stub } = await inSeries(
      [CHAT_RUN, ROOM_RUN],
      [chat({ requests: [PERMISSION, { ...PERMISSION, id: 'permission-2' }] }), room()],
    );
    await isReady(CHAT);
    const allow = (index: number) =>
      inWork().getAllByRole('button', { name: 'Povoliť raz' })[index] ?? document.body;
    click(allow(0));
    await settled();
    await isOpened(CHAT);
    act(() => {
      stub.setDetail(chat({ requests: [{ ...PERMISSION, id: 'permission-2' }] }));
    });
    await isReady(CHAT);
    click(allow(0));
    await isReady(ROOM);
    expect(decidedIds(stub.writes.decide)).toEqual(['permission-1', 'permission-2']);
  });

  it('offers to open what only T3 Code can solve and never counts it as solved', async () => {
    const { opened } = await inSeries([CODE_RUN, ROOM_RUN]);
    await waitFor(() => {
      expect(seriesBar().getByText('1 z 2')).toBeDefined();
    });
    expect(useUiStore.getState().folder).toMatchObject({ kind: 'agents' });
    expect(screen.getAllByText(CODE).length).toBeGreaterThan(0);
    click(seriesBar().getByRole('button', { name: /Otvoriť/ }));
    expect(opened).toEqual([CODE_RUN.url]);
    expect(seriesBar().getByText('1 z 2')).toBeDefined();
    click(seriesBar().getByRole('button', { name: 'Preskočiť' }));
    await isReady(ROOM);
    click(actButton('Schváliť'));
    expect(await screen.findByText('Vybavené 1, preskočené 1')).toBeDefined();
  });

  it('offers to open a request Relay cannot answer', async () => {
    const elsewhere = { kind: 'elsewhere', id: 'budget-1', text: 'Schválenie rozpočtu.' } as const;
    const { opened, stub } = await inSeries(
      [COFFEE_RUN, ROOM_RUN],
      [coffee({ requests: [elsewhere] }), room()],
    );
    await isReady(COFFEE);
    click(actButton('Otvoriť v Paperclipe'));
    expect(opened).toEqual([COFFEE_RUN.url]);
    await isOpened(COFFEE);
    click(actButton('Preskočiť'));
    await isReady(ROOM);
    click(actButton('Preskočiť'));
    expect(await screen.findByText('Vybavené 0, preskočené 2')).toBeDefined();
    expect(stub.writes.decide).toEqual([]);
  });

  it('only announces new runs and takes them at the end', async () => {
    const { agents } = await inSeries([COFFEE_RUN, ROOM_RUN], [coffee(), room(), late()]);
    await isReady(COFFEE);
    changeRuns(agents, [LATE_RUN, COFFEE_RUN, ROOM_RUN]);
    expect(await seriesBar().findByText('Pribudla 1')).toBeDefined();
    expect(seriesBar().getByText('1 z 2')).toBeDefined();
    click(actButton('Preskočiť'));
    await isReady(ROOM);
    click(actButton('Preskočiť'));
    await isReady(LATE);
    expect(seriesBar().getByText('3 z 3')).toBeDefined();
  });

  it('passes runs somebody else has decided or that are gone', async () => {
    const { agents } = await inSeries(
      [COFFEE_RUN, CHAT_RUN, ROOM_RUN, LATE_RUN],
      [coffee(), chat(), room(), late()],
    );
    await isReady(COFFEE);
    changeRuns(agents, [COFFEE_RUN, isDone(ROOM_RUN), LATE_RUN]);
    click(actButton('Schváliť'));
    await isReady(LATE);
    click(actButton('Schváliť'));
    expect(await screen.findByText('Vybavené 2, preskočené 0, medzitým vyriešené 2')).toBeDefined();
  });

  it('never leaves the shown run by itself when somebody else decides it', async () => {
    const { agents, stub } = await inSeries([COFFEE_RUN, ROOM_RUN]);
    await isReady(COFFEE);
    act(() => {
      stub.setDetail(coffee({ requests: [], state: 'done' }));
    });
    changeRuns(agents, [isDone(COFFEE_RUN), ROOM_RUN]);
    await settled();
    await isOpened(COFFEE);
    click(actButton('Ďalšia'));
    await isReady(ROOM);
    click(actButton('Preskočiť'));
    expect(await screen.findByText('Vybavené 0, preskočené 1, medzitým vyriešené 1')).toBeDefined();
  });

  it('stays where it is when the source stops answering', async () => {
    const { stub } = await inSeries([COFFEE_RUN, ROOM_RUN]);
    await isReady(COFFEE);
    act(() => {
      stub.close(PAPERCLIP_WORK, { code: 'provider_error', message: 'Paperclip neodpovedá.' });
    });
    expect(actButton('Schváliť').hasAttribute('disabled')).toBe(true);
    click(actButton('Schváliť'));
    await settled();
    await isOpened(COFFEE);
    expect(stub.writes.decide).toEqual([]);
    click(actButton('Preskočiť'));
    await isReady(ROOM);
  });

  it('keeps a typed message where it was written', async () => {
    const { stub } = await inSeries([COFFEE_RUN, ROOM_RUN]);
    await isReady(COFFEE);
    typeInto(field(), 'Ešte sa pozri na dopravu.');
    click(actButton('Schváliť'));
    await waitFor(() => {
      expect(actButton('Ďalšia')).toBeDefined();
    });
    await settled();
    await isOpened(COFFEE);
    expect(field().value).toBe('Ešte sa pozri na dopravu.');
    expect(stub.writes.decide).toHaveLength(1);
  });

  it('takes the shown run once more when it asks for something new', async () => {
    const { agents, stub } = await inSeries([COFFEE_RUN], [coffee()]);
    await isReady(COFFEE);
    typeInto(field(), 'Ešte sa pozri na dopravu.');
    click(actButton('Schváliť'));
    await settled();
    act(() => {
      stub.setDetail(coffee({ requests: [], state: 'working' }));
    });
    changeRuns(agents, [{ ...COFFEE_RUN, state: 'working' }]);
    await settled();
    act(() => {
      stub.setDetail(coffee({ requests: [{ kind: 'review', id: 'review-9' }] }));
    });
    changeRuns(agents, [COFFEE_RUN]);
    expect(await seriesBar().findByText('Pribudla 1')).toBeDefined();
    click(actButton('Ďalšia'));
    await isReady(COFFEE);
    typeInto(field(), '');
    click(actButton('Schváliť'));
    expect(await screen.findByText('Vybavené 2, preskočené 0')).toBeDefined();
    expect(decidedIds(stub.writes.decide)).toEqual(['review-1', 'review-9']);
  });
});

describe('the next waiting run without a series', () => {
  beforeEach(resetWork);
  afterEach(resetWork);

  it('offers waiting runs of all sources', async () => {
    const { agents, stub } = workStub(coffee(), chat(), room());
    showRuns(agents, THREE);
    await showWork(stub, PAPERCLIP_WORK);
    click(await inWork().findByRole('button', { name: 'Ďalšia čakajúca (2)' }));
    await isReady(ROOM);
    expect(isSeriesShown()).toBe(false);
    expect(
      within(screen.getByRole('button', { name: 'Ďalšia čakajúca (2)' })).getByText(/Ďalšia/),
    ).toBeDefined();
  });

  it('never moves by itself after a decision', async () => {
    const { agents, stub } = workStub(coffee(), chat(), room());
    showRuns(agents, THREE);
    await showWork(stub, PAPERCLIP_WORK);
    click(actButton('Schváliť'));
    await settled();
    await settled();
    await isOpened(COFFEE);
    expect(stub.writes.decide).toHaveLength(1);
  });

  it('leaves out what the owner has put aside', async () => {
    const { agents, stub } = workStub(coffee(), chat(), room());
    showRuns(agents, THREE);
    act(() => {
      postponeRun(CHAT_RUN, null, new Date('2026-12-29T12:00:00.000Z'));
    });
    await showWork(stub, PAPERCLIP_WORK);
    click(await inWork().findByRole('button', { name: 'Ďalšia čakajúca (1)' }));
    await isReady(ROOM);
  });
});
