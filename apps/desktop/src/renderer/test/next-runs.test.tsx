// @vitest-environment jsdom
import type { AgentRun } from '@relay/shared';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useSeriesStore } from '../src/features/agent-work/series/series-store';
import { noteLook } from '../src/features/next/news/last-check-store';
import { setUi, useUiStore } from '../src/state/ui-store';
import { NEXT } from '../src/state/folders';
import { AgentBridgeStub, agentRun, agentSnapshot } from './support/agent-bridge';
import {
  nextRegion,
  renderNext,
  resetNext,
  rowTitled,
  sectionNames,
  selectedTitle,
} from './support/render-next';

const ATTENTION = 'Agenti vyžadujú pozornosť';

const minutesAgo = (minutes: number): string =>
  new Date(Date.now() - minutes * 60_000).toISOString();

const waiting = (id: string, minutes: number, patch: Partial<AgentRun> = {}): AgentRun =>
  agentRun({
    source: 'paperclip',
    id,
    title: id,
    state: 'needsMe',
    agent: 'Robin',
    project: 'Ukážková firma',
    need: { kind: 'question', text: 'Ktorú farbu použiť?', expiresAt: null },
    updatedAt: minutesAgo(minutes),
    ...patch,
  });

const FAILED = waiting('Nočný beh', 10, { state: 'failed', need: null, detail: 'Vypršal čas' });
const DONE = waiting('Zhrnutie', 5, { state: 'done', need: null, ending: 'finished' });
const STOPPED = waiting('Zastavený beh', 5, { state: 'done', need: null, ending: 'stopped' });

const preview = () => within(screen.getByRole('complementary', { name: 'Pravý panel' }));

const button = (name: string | RegExp) => nextRegion().getByRole('button', { name });

describe('runs in the next view', () => {
  let agents: AgentBridgeStub;

  const publish = async (...runs: AgentRun[]) => {
    await act(async () => {
      const snapshot = agentSnapshot({
        source: 'paperclip',
        runs,
        checkedAt: new Date().toISOString(),
      });
      agents.publish({ type: 'source.changed', snapshot });
      await Promise.resolve();
    });
  };

  const show = async (...runs: AgentRun[]) => {
    agents.overview = [agentSnapshot({ source: 'paperclip', runs })];
    renderNext({ bridge: agents.bridge, hiddenSources: ['slack', 'mail', 'discord'] });
    await waitFor(() => {
      expect(rowTitled(runs[0]?.title ?? '')).toBeDefined();
    });
  };

  beforeEach(() => {
    resetNext();
    useSeriesStore.setState({ series: null });
    agents = new AgentBridgeStub();
  });

  afterEach(resetNext);

  it('says in the row what is needed and keeps the whole text in the title', async () => {
    await show(waiting('Farby', 30), FAILED, DONE, STOPPED);

    expect(rowTitled('Farby')?.textContent).toContain(
      'Otázka: Ktorú farbu použiť? · Robin · Ukážková firma',
    );
    expect(rowTitled('Farby')?.querySelector('.run-note')?.getAttribute('title')).toBe(
      'Otázka: Ktorú farbu použiť? · Robin · Ukážková firma',
    );
    expect(rowTitled('Farby')?.querySelector('.nx-state')?.textContent).toBe('Čaká na teba');
    expect(rowTitled('Nočný beh')?.textContent).toContain('Zlyhalo: vypršal čas · Robin');
    expect(rowTitled('Zhrnutie')?.querySelector('.nx-state-ok')?.textContent).toBe('Hotové');
    expect(rowTitled('Zastavený beh')?.querySelector('.nx-state-off')?.textContent).toBe(
      'Zastavené',
    );
  });

  it('starts the series with the waiting runs in the order of the list', async () => {
    await show(waiting('Druhá', 10), waiting('Prvá', 30), FAILED);
    fireEvent.click(button('Vybaviť čakajúce (2)'));

    expect(useSeriesStore.getState().series?.items.map(({ run }) => run.title)).toEqual([
      'Prvá',
      'Druhá',
    ]);
  });

  it('opens new work', async () => {
    await show(waiting('Farby', 30));
    fireEvent.click(button('Nová práca'));

    expect(useUiStore.getState().overlay).toEqual({ kind: 'newWork', source: null });
  });

  it('puts one run aside with a double click and gives it back', async () => {
    await show(waiting('Prvá', 30), waiting('Druhá', 20), waiting('Tretia', 10));
    fireEvent.click(rowTitled('Prvá') ?? document.body);
    fireEvent.click(preview().getByRole('button', { name: 'Odložiť do zajtra' }), { detail: 1 });
    fireEvent.click(preview().getByRole('button', { name: 'Odložiť do zajtra' }), { detail: 2 });

    expect(rowTitled('Prvá')).toBeUndefined();
    expect(selectedTitle()).toBe('Druhá');
    expect(button('Vybaviť čakajúce (2)')).toBeDefined();
    expect(nextRegion().getByRole('tab', { name: 'Na riešenie 2' })).toBeDefined();

    fireEvent.click(button('Odložené (1)'));
    fireEvent.click(rowTitled('Prvá') ?? document.body);
    expect(preview().getByText(/^Odložené do zajtra 8:00/)).toBeDefined();
    fireEvent.click(preview().getByRole('button', { name: 'Vrátiť do zoznamu' }));

    expect(button('Vybaviť čakajúce (3)')).toBeDefined();
    expect(nextRegion().queryByRole('button', { name: /Odložené/ })).toBeNull();
  });

  it('hides a failure until it fails again', async () => {
    await show(FAILED, DONE);
    fireEvent.click(rowTitled('Nočný beh') ?? document.body);
    fireEvent.click(preview().getByRole('button', { name: 'Skryť' }));
    expect(rowTitled('Nočný beh')).toBeUndefined();

    await publish(FAILED, DONE);
    expect(rowTitled('Nočný beh')).toBeUndefined();
    await publish({ ...FAILED, updatedAt: minutesAgo(0) }, DONE);
    await waitFor(() => {
      expect(rowTitled('Nočný beh')).toBeDefined();
    });
  });

  it('filters by what came since the last check', async () => {
    const old = waiting('Staršia', 30);
    noteLook(
      [agentSnapshot({ source: 'paperclip', runs: [old] })],
      new Date(Date.now() - 10 * 60 * 60_000),
    );
    await show(old, waiting('Nová', 20), FAILED, DONE, STOPPED);
    const line = 'Od poslednej kontroly pribudlo: 1 čaká, 1 zlyhalo, 1 hotové';
    fireEvent.click(button(line));

    expect(rowTitled('Staršia')).toBeUndefined();
    expect(rowTitled('Zastavený beh')).toBeUndefined();
    expect(['Nová', 'Nočný beh', 'Zhrnutie'].map(rowTitled)).not.toContain(undefined);
    expect(sectionNames()).toEqual([ATTENTION, 'Hotové']);
    fireEvent.click(button('Zobraziť všetko'));
    expect(rowTitled('Staršia')).toBeDefined();
  });

  it('says nothing about the last check on the first start', async () => {
    await show(waiting('Farby', 30));

    expect(nextRegion().queryByText(/Od poslednej kontroly/)).toBeNull();
    act(() => {
      setUi({ folder: NEXT });
    });
    expect(nextRegion().queryByText(/Od poslednej kontroly/)).toBeNull();
  });
});
