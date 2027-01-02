// @vitest-environment jsdom
import { act, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { postponeRun } from '../src/features/agents/postponed/postponed-store';
import { runKeyOf } from '../src/features/agents/run-key';
import { setUi } from '../src/state/ui-store';
import { agentRun } from './support/agent-bridge';
import { PAPERCLIP_WORK } from './support/agent-work-bridge';
import { click } from './support/messenger';
import { inWork, resetWork, settled, showWork } from './support/open-work';
import { press } from './support/render-next';
import {
  actButton,
  changeRuns,
  CHAT_RUN,
  CODE_RUN,
  COFFEE,
  coffee,
  COFFEE_RUN,
  inSeries,
  isDone,
  isOpened,
  isReady,
  isSeriesShown,
  chat,
  ROOM,
  room,
  ROOM_RUN,
  seriesBar,
  showRuns,
} from './support/series-work';
import { workStub } from './support/work-fixture';

const THREE = [COFFEE_RUN, CHAT_RUN, ROOM_RUN];

describe('what the series knows of its runs', () => {
  beforeEach(resetWork);
  afterEach(resetWork);

  it('shows its bar on the list only for the run it is at', async () => {
    const other = agentRun({
      source: 't3',
      id: 'thread-2',
      title: 'Oprava pätičky',
      state: 'needsMe',
      updatedAt: '2026-12-29T09:10:00.000Z',
    });
    const { agents, opened } = await inSeries([CODE_RUN, ROOM_RUN]);
    changeRuns(agents, [CODE_RUN, other, ROOM_RUN]);
    await waitFor(() => {
      expect(isSeriesShown()).toBe(true);
    });
    act(() => {
      setUi({ agentRunKey: runKeyOf(other) });
    });
    expect(isSeriesShown()).toBe(false);
    act(() => {
      setUi({ agentRunKey: runKeyOf(CODE_RUN) });
    });
    changeRuns(agents, [{ ...CODE_RUN, url: 'https://t3.example.test/nova' }, other, ROOM_RUN]);
    await settled();
    click(seriesBar().getByRole('button', { name: /Otvoriť/ }));
    expect(opened).toEqual(['https://t3.example.test/nova']);
  });

  it('counts a decision only when a fresh state confirms it', async () => {
    const { agents, stub } = await inSeries([COFFEE_RUN, ROOM_RUN]);
    await isReady(COFFEE);
    stub.reading = 'fails';
    click(actButton('Schváliť'));
    await settled();
    await isOpened(COFFEE);
    stub.reading = 'answers';
    click(actButton('Preskočiť'));
    await isReady(ROOM);
    click(actButton('Preskočiť'));
    expect(await screen.findByText('Vybavené 0, preskočené 2')).toBeDefined();
    changeRuns(agents, [isDone(COFFEE_RUN), ROOM_RUN]);
    expect(await screen.findByText('Vybavené 1, preskočené 1')).toBeDefined();
  });

  it('takes no run the owner has put aside and none of a silent source', async () => {
    const { agents } = await inSeries([COFFEE_RUN], [coffee(), chat(), room()]);
    await isReady(COFFEE);
    act(() => {
      postponeRun(CHAT_RUN, null, new Date('2026-12-29T12:00:00.000Z'));
    });
    changeRuns(agents, [
      COFFEE_RUN,
      CHAT_RUN,
      { ...ROOM_RUN, outdatedSince: '2026-12-29T11:00:00.000Z' },
    ]);
    await settled();
    expect(seriesBar().queryByText(/Pribud/)).toBeNull();
    press('j');
    expect(await screen.findByText('Vybavené 0, preskočené 1')).toBeDefined();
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
