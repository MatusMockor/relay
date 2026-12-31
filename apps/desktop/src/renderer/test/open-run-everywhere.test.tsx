// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EarlierNotice } from '../src/features/launcher/EarlierNotice';
import { SEEN_RUNS_KEY } from '../src/features/next/seen-runs-store';
import { AgentsView } from '../src/features/agents/AgentsView';
import { DISCORD_HOME, NEXT } from '../src/state/folders';
import { setUi } from '../src/state/ui-store';
import { agentRun, agentSnapshot } from './support/agent-bridge';
import { ENVIRONMENT, startedCheck, threadUrl } from './support/discord-checks';
import { runService } from './support/discord-home';
import { DiscordHomeBridgeStub } from './support/discord-home-bridge';
import { renderAgents } from './support/render-agents';
import { renderNext, resetNext, rowTitled } from './support/render-next';
import { findOption, openHubSearch } from './support/search-hub';

const TITLE = 'Zaokrúhliť cenu v košíku';

describe('a finished run opened outside Na rade', () => {
  let home: DiscordHomeBridgeStub;

  const isWaiting = () =>
    waitFor(() => {
      expect(rowTitled(TITLE)).toBeDefined();
    });

  const expectSeen = async () => {
    act(() => {
      setUi({ folder: NEXT });
    });
    await screen.findByRole('region', { name: 'Na rade' });
    await waitFor(() => {
      expect(document.querySelector('.nx-wait')).toBeNull();
      expect(rowTitled('Druhá hotová úloha')).toBeDefined();
    });
    expect(rowTitled(TITLE)).toBeUndefined();
  };

  beforeEach(() => {
    resetNext();
    home = new DiscordHomeBridgeStub();
    runService(home);
    home.agents.setup = {
      ...home.agents.setup,
      config: {
        ...home.agents.setup.config,
        paperclip: {
          connection: { kind: 'direct', baseUrl: 'https://paperclip.example.test' },
          webUrl: null,
        },
      },
    };
    const updatedAt = new Date(Date.now() - 10 * 60_000).toISOString();
    home.agents.overview = [
      agentSnapshot({
        source: 't3',
        runs: [
          agentRun({
            source: 't3',
            id: `${ENVIRONMENT}/price`,
            title: TITLE,
            state: 'done',
            url: threadUrl('price'),
            updatedAt,
          }),
        ],
      }),
      agentSnapshot({
        source: 'paperclip',
        runs: [
          agentRun({
            source: 'paperclip',
            id: 'other',
            title: 'Druhá hotová úloha',
            state: 'done',
            updatedAt,
          }),
          agentRun({ source: 'paperclip', id: 'found', title: TITLE, state: 'done', updatedAt }),
        ],
      }),
    ];
  });
  afterEach(resetNext);

  const keepOnly = (source: 't3' | 'paperclip') => {
    home.agents.overview = home.agents.overview.map((snapshot) => ({
      ...snapshot,
      runs: snapshot.runs.filter((run) => run.title !== TITLE || run.source === source),
    }));
  };

  it('leaves it after opening from the search', async () => {
    keepOnly('paperclip');
    const { opened } = renderNext({ bridge: home.bridge });
    await isWaiting();
    fireEvent.click(await findOption(await openHubSearch('zaokruhlit'), 'Agenti', TITLE));

    expect(opened).toEqual(['https://paperclip.example.test/found']);
    await expectSeen();
  });

  it('leaves it after opening its Discord check from the search', async () => {
    keepOnly('t3');
    home.checks = [startedCheck('price')];
    const { opened } = renderNext({ bridge: home.bridge });
    await waitFor(() => {
      expect(rowTitled(TITLE)).toBeDefined();
    });
    fireEvent.click(await findOption(await openHubSearch('sprava price'), 'Discord', 'Správa'));

    expect(opened).toEqual([threadUrl('price')]);
    await expectSeen();
  });

  it('leaves it after opening its check on the Discord page', async () => {
    keepOnly('t3');
    home.checks = [startedCheck('price')];
    const { opened } = renderNext({ bridge: home.bridge });
    await isWaiting();
    act(() => {
      setUi({ folder: DISCORD_HOME });
    });
    const list = await screen.findByRole('list', { name: 'Posledné kontroly' });
    fireEvent.click(within(list).getByRole('link', { name: /Správa price/ }));

    expect(opened).toEqual([threadUrl('price')]);
    await expectSeen();
  });

  it.each([
    ['leaves it when it finished before the opening', -10, false],
    ['keeps it when it finished after the opening', 1, true],
  ])('opens a check before the runs are loaded and %s', async (_, minutes, isShown) => {
    keepOnly('t3');
    const later = home.agents.overview.map((snapshot) => ({
      ...snapshot,
      checkedAt: new Date(Date.now() + 2 * 60_000).toISOString(),
      runs: snapshot.runs.map((run) => ({
        ...run,
        updatedAt: new Date(Date.now() + minutes * 60_000).toISOString(),
      })),
    }));
    home.agents.overview = [];
    home.checks = [startedCheck('price')];
    const { opened } = renderNext({ bridge: home.bridge });
    act(() => {
      setUi({ folder: DISCORD_HOME });
    });
    const list = await screen.findByRole('list', { name: 'Posledné kontroly' });
    fireEvent.click(within(list).getByRole('link', { name: /Správa price/ }));
    expect(opened).toEqual([threadUrl('price')]);

    act(() => {
      home.agents.overview = later;
      later.forEach((snapshot) => {
        home.agents.publish({ type: 'source.changed', snapshot });
      });
      setUi({ folder: NEXT });
    });
    await waitFor(() => {
      expect(rowTitled('Druhá hotová úloha')).toBeDefined();
    });
    expect(rowTitled(TITLE) !== undefined).toBe(isShown);
  });

  it('remembers it after opening the earlier thread of a mail', async () => {
    keepOnly('t3');
    const opened = renderAgents(
      <>
        <AgentsView source={null} />
        <EarlierNotice
          earlier={{
            checking: false,
            checked: true,
            error: null,
            unsettled: false,
            started: { url: threadUrl('price'), choiceSaved: true },
            verify: () => undefined,
            learn: () => undefined,
          }}
        />
      </>,
      { bridge: home.bridge },
    );
    await screen.findAllByText(TITLE);
    fireEvent.click(screen.getByRole('button', { name: 'Otvoriť vlákno' }));

    expect(opened).toEqual([threadUrl('price')]);
    expect(window.localStorage.getItem(SEEN_RUNS_KEY)).toContain(`t3:${ENVIRONMENT}/price`);
  });
});
