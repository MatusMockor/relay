// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useUiStore } from '../src/state/ui-store';
import { agentRun, agentSnapshot } from './support/agent-bridge';
import { ENVIRONMENT, failedCheck, startedCheck, threadUrl } from './support/discord-checks';
import { FIXES, openHome, runService } from './support/discord-home';
import { DiscordHomeBridgeStub } from './support/discord-home-bridge';
import { resetStores } from './support/render-app';

const row = async (text: string): Promise<HTMLElement> => {
  const list = await screen.findByRole('list', { name: 'Posledné kontroly' });
  const found = within(list)
    .getAllByRole('listitem')
    .find((item) => item.textContent.includes(text));
  expect(found, `row ${text}`).toBeDefined();
  return found ?? list;
};

const expectState = (text: string, state: string) =>
  waitFor(async () => {
    expect((await row(text)).textContent).toContain(state);
  });

describe('checks on the Discord page', () => {
  let stub: DiscordHomeBridgeStub;

  beforeEach(() => {
    resetStores();
    stub = new DiscordHomeBridgeStub();
    runService(stub);
    stub.agents.overview = [
      agentSnapshot({
        source: 't3',
        runs: [
          agentRun({ source: 't3', id: `${ENVIRONMENT}/busy`, state: 'working' }),
          agentRun({ source: 't3', id: `${ENVIRONMENT}/asks`, state: 'needsMe' }),
          agentRun({ source: 't3', id: `${ENVIRONMENT}/broken`, state: 'failed' }),
          agentRun({ source: 't3', id: `${ENVIRONMENT}/ready`, state: 'done' }),
        ],
      }),
    ];
  });
  afterEach(resetStores);

  it('shows the state of every check and opens its thread', async () => {
    stub.checks = ['busy', 'asks', 'broken', 'ready', 'forgotten'].map((id) => startedCheck(id));
    const opened = openHome(stub);

    await expectState('Správa busy', 'Pracuje');
    await expectState('Správa asks', 'Čaká na teba');
    await expectState('Správa broken', 'Zlyhalo');
    await expectState('Správa ready', 'Hotové');
    await expectState('Správa forgotten', 'Stav nezistený');
    expect(screen.queryByRole('button', { name: 'Pripojiť T3 Code' })).toBeNull();

    fireEvent.click(screen.getByRole('link', { name: /Správa forgotten/ }));
    fireEvent.click(screen.getByRole('link', { name: /Správa ready/ }));
    expect(opened).toEqual([
      threadUrl('forgotten'),
      `https://t3.example.test/${ENVIRONMENT}/ready`,
    ]);
  });

  it('marks the state of an offline machine as older', async () => {
    const run = agentRun({ source: 't3', id: `${ENVIRONMENT}/away`, state: 'working' });
    stub.agents.overview = [
      agentSnapshot({
        source: 't3',
        runs: [
          { ...run, outdatedSince: '2026-12-29T09:30:00.000Z' },
          agentRun({ source: 't3', id: `${ENVIRONMENT}/busy`, state: 'working' }),
        ],
      }),
    ];
    stub.checks = [startedCheck('away'), startedCheck('busy')];
    openHome(stub);

    await expectState('Správa away', 'Staršie údaje');
    await expectState('Správa away', 'Pracuje');
    expect((await row('Správa busy')).textContent).not.toContain('Staršie údaje');
  });

  it('names the shortcut, the project and the model, and the channel without a shortcut', async () => {
    stub.checks = [
      startedCheck('busy'),
      startedCheck('ready', { channelId: '1', excerpt: null, action: 'propose', model: null }),
    ];
    openHome(stub, { shortcuts: [FIXES] });

    expect((await row('Správa busy')).textContent).toContain(
      'Vývojári - opravy · relay · Codex - GPT',
    );
    await waitFor(async () => {
      expect((await row(`${ENVIRONMENT}/ready`)).textContent).toContain(
        '#opravy · Návrh opravy · relay',
      );
    });
  });

  it('says why a launch failed and offers no link', async () => {
    stub.checks = [
      failedCheck('Offline'),
      failedCheck('Odmietnuté', { reason: 'unavailable', detail: 'Server je plný.' }),
    ];
    openHome(stub);

    expect((await row('Správa Offline')).textContent).toContain('Vybraný stroj bol offline.');
    expect((await row('Správa Odmietnuté')).textContent).toContain(
      'Vlákno sa nepodarilo spustiť. Server je plný.',
    );
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('follows a new check and a change of its run', async () => {
    openHome(stub);
    await screen.findByText(/nevznikla žiadna kontrola/);

    act(() => {
      stub.report([startedCheck('busy')]);
    });
    await expectState('Správa busy', 'Pracuje');
    act(() => {
      stub.agents.publish({
        type: 'source.changed',
        snapshot: agentSnapshot({
          source: 't3',
          runs: [agentRun({ source: 't3', id: `${ENVIRONMENT}/busy`, state: 'done' })],
        }),
      });
    });
    await expectState('Správa busy', 'Hotové');
  });

  it('leads to T3 Code when the states cannot be read', async () => {
    stub.checks = [startedCheck('busy')];
    stub.agents.overview = [agentSnapshot({ source: 't3', status: 'signInRequired' })];
    openHome(stub);

    fireEvent.click(await screen.findByRole('button', { name: 'Pripojiť T3 Code' }));

    await expectState('Správa busy', 'Stav nezistený');
    expect(useUiStore.getState().overlay).toMatchObject({ kind: 'settings', section: 't3' });
  });

  it('says that T3 Code does not answer', async () => {
    stub.checks = [startedCheck('busy')];
    stub.agents.overview = [agentSnapshot({ source: 't3', status: 'offline' })];
    openHome(stub);

    expect(await screen.findByText(/T3 Code teraz neodpovedá/)).toBeDefined();
  });

  it('offers another try when the list cannot be read', async () => {
    stub.checksFailure = 'Zoznam sa nedá prečítať.';
    openHome(stub);
    await screen.findByText('Zoznam kontrol sa nepodarilo načítať.');

    stub.checksFailure = null;
    stub.checks = [startedCheck('busy')];
    fireEvent.click(screen.getByRole('button', { name: 'Skúsiť znova' }));

    await expectState('Správa busy', 'Pracuje');
  });
});
