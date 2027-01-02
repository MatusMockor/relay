// @vitest-environment jsdom
import type { AgentOverview, AgentRun } from '@relay/shared';
import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useSeriesStore } from '../src/features/agent-work/series/series-store';
import { AgentRunDetail } from '../src/features/agents/AgentRunDetail';
import { AgentsView } from '../src/features/agents/AgentsView';
import { reloadPostponedRuns } from '../src/features/agents/postponed/postponed-store';
import { AGENTS } from '../src/state/folders';
import { setUi, useUiStore } from '../src/state/ui-store';
import { AgentBridgeStub, agentRun, agentSnapshot, outdated } from './support/agent-bridge';
import { NOW, renderAgents } from './support/render-agents';
import { resetStores } from './support/render-app';

const minutesAgo = (minutes: number): string =>
  new Date(NOW.getTime() - minutes * 60_000).toISOString();

const run = (id: string, patch: Partial<AgentRun> = {}): AgentRun =>
  agentRun({ source: 'paperclip', id, agent: 'Robin', updatedAt: minutesAgo(5), ...patch });

const WAITING: Partial<AgentRun> = {
  state: 'needsMe',
  need: { kind: 'review', text: null, expiresAt: null },
};

const row = (title: string): HTMLElement | undefined =>
  screen
    .getAllByRole('option')
    .find((option) => option.querySelector('.subj')?.textContent === title);

const groups = () =>
  screen.getAllByRole('group').map((group) => [
    group.getAttribute('aria-label'),
    within(group)
      .queryAllByRole('option')
      .map((option) => option.querySelector('.subj')?.textContent),
  ]);

const selected = () =>
  screen.getByRole('option', { selected: true }).querySelector('.subj')?.textContent;

const click = (name: string) => {
  act(() => {
    fireEvent.click(screen.getByRole('button', { name }));
  });
};

describe('runs in the agents view', () => {
  let agents: AgentBridgeStub;

  const show = async (overview: AgentOverview) => {
    agents.overview = overview;
    renderAgents(
      <>
        <AgentsView source={null} />
        <AgentRunDetail />
      </>,
      agents,
    );
    await screen.findByRole('listbox', { name: 'Úlohy agentov' });
  };

  const paperclip = (...runs: AgentRun[]) => agentSnapshot({ source: 'paperclip', runs });

  beforeEach(() => {
    resetStores();
    reloadPostponedRuns();
    useSeriesStore.setState({ series: null });
    setUi({ folder: AGENTS });
    agents = new AgentBridgeStub();
  });

  afterEach(() => {
    resetStores();
    reloadPostponedRuns();
  });

  it('shows a silence, a repeated attempt and the time at work', async () => {
    await show([
      paperclip(
        run('tichý', { quiet: { since: minutesAgo(18), level: 'critical' }, attempt: 3 }),
        run('zdravý', { startedAt: minutesAgo(42), updatedAt: minutesAgo(1) }),
      ),
    ]);

    expect(groups()).toEqual([['Pracuje', ['tichý', 'zdravý']]]);
    expect(row('tichý')?.textContent).toContain('Ticho 18 min · Pokus 3 · Robin');
    expect(row('tichý')?.querySelector('.run-quiet-critical')).not.toBeNull();
    expect(row('zdravý')?.textContent).toContain('Pracuje 42 min · Robin');
  });

  it('gives the green dot only to a finished run', async () => {
    await show([
      paperclip(
        run('hotový', { state: 'done', ending: 'finished' }),
        run('zrušený', { state: 'done', ending: 'cancelled' }),
      ),
    ]);

    expect(row('hotový')?.querySelector('.ag-dot-done')).not.toBeNull();
    expect(row('zrušený')?.querySelector('.ag-dot-done')).toBeNull();
    expect(row('zrušený')?.textContent).toContain('Zrušené · Robin');
  });

  it('starts the series only with runs that are read now', async () => {
    const old = outdated(
      agentSnapshot({
        source: 'hermes',
        runs: [agentRun({ ...WAITING, source: 'hermes', id: 'starý' })],
      }),
    );
    await show([
      old,
      paperclip(
        run('druhý', { ...WAITING, updatedAt: minutesAgo(5) }),
        run('prvý', { ...WAITING, updatedAt: minutesAgo(50) }),
      ),
    ]);
    click('Vybaviť čakajúce (2)');

    expect(useSeriesStore.getState().series?.items.map(({ run }) => run.id)).toEqual([
      'prvý',
      'druhý',
    ]);
  });

  it('puts a run aside, selects its neighbour and gives the run back', async () => {
    await show([
      paperclip(
        run('prvý', { ...WAITING, updatedAt: minutesAgo(50) }),
        run('druhý', { ...WAITING, updatedAt: minutesAgo(40) }),
        run('tretí', { ...WAITING, updatedAt: minutesAgo(30) }),
        run('beží'),
      ),
    ]);
    act(() => {
      fireEvent.click(row('druhý') ?? document.body);
    });
    click('Odložiť do zajtra');

    expect(selected()).toBe('tretí');
    expect(groups()).toEqual([
      ['Čaká na teba', ['prvý', 'tretí']],
      ['Odložené', []],
      ['Pracuje', ['beží']],
    ]);
    click('Odložené (1)');
    expect(groups()[1]).toEqual(['Odložené', ['druhý']]);
    act(() => {
      fireEvent.click(row('druhý') ?? document.body);
    });
    click('Vrátiť do zoznamu');
    expect(groups()[0]).toEqual(['Čaká na teba', ['prvý', 'druhý', 'tretí']]);
    expect(selected()).toBe('druhý');
  });

  it('keeps the way back when everything was put aside', async () => {
    await show([paperclip(run('jediný', { state: 'failed', detail: 'Vypršal čas' }))]);
    click('Skryť');

    expect(screen.queryAllByRole('option')).toEqual([]);
    click('Odložené (1)');
    expect(row('jediný')).toBeDefined();
  });

  it('says that a service returned only a part', async () => {
    await show([{ ...paperclip(run('jeden'), run('dva')), limited: true }]);

    expect(screen.getByRole('status', { name: 'Paperclip: upozornenie' }).textContent).toContain(
      'Zobrazených prvých 2, zoznam môže byť neúplný.',
    );
  });

  it('offers to renew a sign-in that ends soon', async () => {
    agents.setup = {
      ...agents.setup,
      signIn: {
        ...agents.setup.signIn,
        t3: { status: 'signedIn', expiresAt: new Date(NOW.getTime() + 60 * 60_000).toISOString() },
      },
    };
    await show([
      agentSnapshot({
        source: 't3',
        detail: 'Prihlásenie do T3 Code vyprší dnes o 14:05.',
        runs: [agentRun({ source: 't3', id: 'vlákno' })],
      }),
    ]);
    fireEvent.click(await screen.findByRole('button', { name: 'Obnoviť prihlásenie T3 Code' }));

    expect(useUiStore.getState().overlay).toMatchObject({ kind: 'settings', section: 't3' });
  });
});
