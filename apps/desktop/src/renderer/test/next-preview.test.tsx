// @vitest-environment jsdom
import { createDemoChatClient, demoChatIds } from '@relay/client/demo';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useLauncherStore } from '../src/features/launcher/launcher-store';
import { setRightOpen } from '../src/features/mail/navigation';
import { useUiStore } from '../src/state/ui-store';
import { AgentBridgeStub, agentRun, agentSnapshot, outdated } from './support/agent-bridge';
import { nextRows, renderNext, resetNext, rowOf, selectedTitle } from './support/render-next';
import { workspaceWith } from './support/thread-workspace';

const RUN = agentRun({
  source: 'hermes',
  id: 'docs',
  title: 'Doplniť príklady',
  state: 'needsMe',
  project: 'Dokumentácia',
  machine: 'studio',
  detail: 'Vyber jednu z dvoch možností.',
});

const panel = () => within(screen.getByRole('complementary', { name: 'Pravý panel' }));

const choose = async (key: string) => {
  await waitFor(() => {
    expect(rowOf(key)).toBeDefined();
  });
  fireEvent.click(rowOf(key) ?? document.body);
};

describe('next preview', () => {
  let agents: AgentBridgeStub;

  beforeEach(() => {
    resetNext();
    agents = new AgentBridgeStub();
    agents.overview = [agentSnapshot({ source: 'hermes', runs: [RUN] })];
  });

  afterEach(resetNext);

  it('shows the message and hands it to an agent', async () => {
    renderNext({ bridge: agents.bridge });
    await choose(`message:${demoChatIds.general}`);

    expect(panel().getByText('Acme Digital')).toBeDefined();
    expect(panel().getByText('# vseobecne')).toBeDefined();
    expect(panel().getByText(/vieš sa pozrieť na padajúce platby/)).toBeDefined();
    fireEvent.click(panel().getByRole('button', { name: 'Odovzdať agentovi' }));
    expect(useLauncherStore.getState().opening?.target).toMatchObject({
      kind: 'slack',
      message: { conversationId: demoChatIds.general },
    });
  });

  it('shows the last reply of a thread and opens it', async () => {
    const chat = createDemoChatClient({
      workspaces: [
        workspaceWith({
          externalId: 'D01ZUZANA',
          kind: 'direct',
          name: 'Zuzana Poláková',
          unread: 1,
          messages: [
            {
              minutesAgo: 40,
              author: 'U01LUCIA',
              text: 'Kedy to nasadíme?',
              replies: [
                { minutesAgo: 30, author: 'U01LUCIA', text: 'Stíhame dnes?' },
                { minutesAgo: 20, author: 'U01LUCIA', text: 'Alebo až zajtra?' },
                { minutesAgo: 10, author: 'U01LUCIA', text: 'Počkám na testy.' },
              ],
            },
          ],
        }),
      ],
    });
    renderNext({ bridge: agents.bridge, chat });
    await choose(`message:${demoChatIds.zuzana}`);

    expect(panel().getByRole('button', { name: '3 odpovede vo vlákne' })).toBeDefined();
    expect(await panel().findByText('Počkám na testy.')).toBeDefined();
    fireEvent.click(panel().getByRole('button', { name: 'Otvoriť vlákno' }));
    expect(useUiStore.getState().folder).toEqual({
      kind: 'chatConversation',
      conversationId: demoChatIds.zuzana,
    });
    expect(await screen.findByRole('complementary', { name: /Vlákno/ })).toBeDefined();
  });

  it('shows the details of a run and links to its app', async () => {
    const { opened } = renderNext({ bridge: agents.bridge });
    await choose('hermes:docs');

    expect(panel().getByRole('heading', { name: 'Doplniť príklady' })).toBeDefined();
    expect(panel().getByText('Vyber jednu z dvoch možností.')).toBeDefined();
    expect(panel().getByText('Profil').nextSibling?.textContent).toBe('Dokumentácia');
    expect(panel().getByText('Stroj').nextSibling?.textContent).toBe('studio');
    fireEvent.click(panel().getByRole('button', { name: 'Otvoriť v Hermes' }));
    expect(opened).toEqual([RUN.url]);
  });

  it('says that the details come from an older reading', async () => {
    const checkedAt = new Date(2026, 11, 3, 9, 5).toISOString();
    agents.overview = [outdated(agentSnapshot({ source: 'hermes', runs: [RUN], checkedAt }))];
    renderNext({ bridge: agents.bridge });
    await choose('hermes:docs');

    expect(panel().getByText(/^Staršie údaje z posledného čítania, .+ o 9:05\.$/)).toBeDefined();
  });

  it('shows an excerpt of a mail without opening it', async () => {
    renderNext();
    await waitFor(() => {
      expect(nextRows().some((row) => row.id.startsWith('next-mail:'))).toBe(true);
    });
    const row = nextRows().find(({ id }) => id.startsWith('next-mail:'));
    act(() => {
      fireEvent.click(row ?? document.body);
    });

    expect(panel().getByRole('heading', { level: 2 }).textContent).toBe(
      row?.querySelector('.nx-second')?.textContent,
    );
    expect(panel().getByRole('button', { name: 'Otvoriť e-mail' })).toBeDefined();
    expect(panel().queryByRole('button', { name: 'Odovzdať agentovi' })).toBeNull();
    expect(useUiStore.getState().openThreadId).toBeNull();
  });

  it('shows the highlighted run even when it is about to leave the list', async () => {
    const start = Date.now();
    let current = start;
    const leaving = agentRun({
      source: 't3',
      id: 'env/leaving',
      title: 'Takmer včerajšia úloha',
      state: 'done',
      updatedAt: new Date(start - 24 * 60 * 60_000 + 30_000).toISOString(),
    });
    agents.overview = [agentSnapshot({ source: 't3', runs: [leaving] })];
    renderNext({ bridge: agents.bridge, now: () => new Date(current) });
    await choose('t3:env/leaving');
    fireEvent.click(panel().getByRole('button', { name: /^Zavrieť panel/ }));
    expect(screen.queryByRole('complementary', { name: 'Pravý panel' })).toBeNull();
    current = start + 40_000;
    act(() => {
      setRightOpen(true);
    });

    expect(selectedTitle()).toBe('Takmer včerajšia úloha');
    expect(panel().getByRole('heading', { name: 'Takmer včerajšia úloha' })).toBeDefined();
  });
});
