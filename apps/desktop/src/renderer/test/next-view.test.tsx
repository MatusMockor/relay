// @vitest-environment jsdom
import { createDemoChatClient, createDemoMailClient, demoChatIds } from '@relay/client/demo';
import type { AgentRun } from '@relay/shared';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reloadSeenRuns } from '../src/features/next/seen-runs-store';
import { AGENTS, NEXT } from '../src/state/folders';
import { useUiStore } from '../src/state/ui-store';
import { AgentBridgeStub, agentRun, agentSnapshot } from './support/agent-bridge';
import { DiscordHomeBridgeStub } from './support/discord-home-bridge';
import {
  nextRegion,
  nextRows,
  press,
  renderNext,
  resetNext,
  rowOf,
  rowTitled,
  sectionNames,
  selectedTitle,
} from './support/render-next';

const minutesAgo = (minutes: number): string =>
  new Date(Date.now() - minutes * 60_000).toISOString();

const WAITING = agentRun({
  source: 't3',
  id: 'env/price',
  title: 'Opraviť prepočet ceny',
  state: 'needsMe',
  project: 'Plamienka',
  updatedAt: minutesAgo(4),
});
const FAILED = agentRun({
  source: 'paperclip',
  id: 'nightly',
  title: 'Nočné testy',
  state: 'failed',
  project: 'Hrebeň',
  detail: 'Vypršal čas',
  updatedAt: minutesAgo(40),
});
const DONE = agentRun({
  source: 'hermes',
  id: 'summary',
  title: 'Zhrnúť zmeny',
  state: 'done',
  updatedAt: minutesAgo(50),
});
const BUSY = agentRun({ source: 't3', id: 'env/busy', title: 'Beží', updatedAt: minutesAgo(1) });

const GENERAL = `message:${demoChatIds.general}`;
const ZUZANA = `message:${demoChatIds.zuzana}`;
const MESSAGES = 'Zmienky a priame správy';
const ATTENTION = 'Agenti vyžadujú pozornosť';

const nextFolder = () => screen.getByRole('button', { name: /^Na rade/ });

const loaded = async (...sections: readonly string[]) => {
  await waitFor(() => {
    expect(sectionNames()).toEqual(sections);
    expect(nextRegion().queryAllByRole('option').length).toBeGreaterThan(0);
    expect(document.querySelector('.nx-wait')).toBeNull();
  });
};

describe('next view', () => {
  let agents: AgentBridgeStub;

  const showRuns = async (source: AgentRun['source'], runs: AgentRun[]) => {
    const snapshot = agentSnapshot({ source, runs });
    agents.overview = agents.overview.map((item) => (item.source === source ? snapshot : item));
    await act(async () => {
      agents.publish({ type: 'source.changed', snapshot });
      await Promise.resolve();
    });
  };

  beforeEach(() => {
    resetNext();
    agents = new AgentBridgeStub();
    agents.overview = [
      agentSnapshot({ source: 't3', runs: [BUSY, WAITING] }),
      agentSnapshot({ source: 'hermes', runs: [DONE] }),
      agentSnapshot({ source: 'paperclip', runs: [FAILED] }),
    ];
  });

  afterEach(resetNext);

  it('joins every source in sections and counts what waits for the owner', async () => {
    renderNext({ bridge: agents.bridge });
    await loaded(MESSAGES, ATTENTION, 'Dokončené', 'Dôležitá pošta');

    expect(rowTitled('Beží')).toBeUndefined();
    expect(rowOf(GENERAL)?.textContent).toMatch(/Acme Digital · # vseobecne.*@ty.*Zmienka/);
    expect(rowOf(ZUZANA)?.textContent).toContain('Priama správa');
    expect(rowTitled('Nočné testy')?.textContent).toContain('Paperclip · Hrebeň · Vypršal čas');
    expect(rowTitled('Zhrnúť zmeny')?.textContent).toContain('Hotovo');
    expect(nextFolder().textContent).toBe('Na rade4');
    expect(nextRegion().getByRole('tab', { name: 'Na riešenie 4' })).toBeDefined();
  });

  it('narrows the list to what needs an answer', async () => {
    renderNext({ bridge: agents.bridge });
    await loaded(MESSAGES, ATTENTION, 'Dokončené', 'Dôležitá pošta');
    fireEvent.click(nextRegion().getByRole('tab', { name: 'Na riešenie 4' }));

    expect(sectionNames()).toEqual([MESSAGES, ATTENTION]);
    expect(nextRows()).toHaveLength(4);
  });

  it('moves with the keyboard and leaves the G shortcuts alone', async () => {
    renderNext({ bridge: agents.bridge });
    await loaded(MESSAGES, ATTENTION, 'Dokončené', 'Dôležitá pošta');
    const titles = nextRows().map((row) => row.querySelector('b')?.textContent);

    expect(selectedTitle()).toBe(titles[0]);
    press('ArrowDown');
    press('j');
    expect(selectedTitle()).toBe(titles[2]);
    press('k');
    press('ArrowUp');
    press('ArrowUp');
    expect(selectedTitle()).toBe(titles[0]);
    press('g');
    press('k');
    expect(useUiStore.getState().folder).toEqual({ kind: 'view', view: 'trash' });
  });

  it('opens the conversation of a message and drops the row once it is read', async () => {
    const chat = createDemoChatClient();
    renderNext({ bridge: agents.bridge, chat });
    await loaded(MESSAGES, ATTENTION, 'Dokončené', 'Dôležitá pošta');
    fireEvent.click(rowOf(ZUZANA) ?? document.body);
    press('Enter');

    expect(useUiStore.getState().folder).toEqual({
      kind: 'chatConversation',
      conversationId: demoChatIds.zuzana,
    });
  });

  it('follows a conversation read somewhere else', async () => {
    const chat = createDemoChatClient();
    renderNext({ bridge: agents.bridge, chat });
    await loaded(MESSAGES, ATTENTION, 'Dokončené', 'Dôležitá pošta');
    const item = (await chat.listAttention()).find(
      ({ message }) => message.conversationId === demoChatIds.general,
    );
    expect(item).toBeDefined();
    await act(async () => {
      await chat.markRead({ conversationId: demoChatIds.general, ts: item?.message.ts ?? '' });
    });

    await waitFor(() => {
      expect(rowOf(GENERAL)).toBeUndefined();
    });
    expect(nextFolder().textContent).toBe('Na rade3');
  });

  it('opens a finished run in its app, forgets it and shows it when it finishes again', async () => {
    const { opened } = renderNext({ bridge: agents.bridge });
    await loaded(MESSAGES, ATTENTION, 'Dokončené', 'Dôležitá pošta');
    fireEvent.click(rowTitled('Zhrnúť zmeny') ?? document.body);
    press('Enter');

    expect(opened).toEqual([DONE.url]);
    expect(rowTitled('Zhrnúť zmeny')).toBeUndefined();
    fireEvent.doubleClick(rowTitled('Nočné testy') ?? document.body);
    expect(opened).toEqual([DONE.url, FAILED.url]);
    expect(rowTitled('Nočné testy')).toBeDefined();
    await showRuns('hermes', [{ ...DONE, updatedAt: minutesAgo(0) }]);
    await waitFor(() => {
      expect(rowTitled('Zhrnúť zmeny')).toBeDefined();
    });
  });

  it('drops a finished run opened from the list of agents', async () => {
    const { opened } = renderNext({ bridge: agents.bridge });
    await loaded(MESSAGES, ATTENTION, 'Dokončené', 'Dôležitá pošta');
    act(() => {
      useUiStore.setState({ folder: AGENTS });
    });
    const list = within(await screen.findByRole('region', { name: 'Agenti' }));
    fireEvent.doubleClick(await list.findByRole('option', { name: /Zhrnúť zmeny/ }));
    expect(opened).toEqual([DONE.url]);
    act(() => {
      useUiStore.setState({ folder: NEXT });
    });

    await loaded(MESSAGES, ATTENTION, 'Dôležitá pošta');
    expect(rowTitled('Zhrnúť zmeny')).toBeUndefined();
  });

  it('keeps an opened run away after a restart that moved its finish time', async () => {
    renderNext({ bridge: agents.bridge });
    await loaded(MESSAGES, ATTENTION, 'Dokončené', 'Dôležitá pošta');
    fireEvent.doubleClick(rowTitled('Zhrnúť zmeny') ?? document.body);
    cleanup();
    reloadSeenRuns();
    agents.overview = agents.overview.map((snapshot) =>
      snapshot.source === 'hermes'
        ? { ...snapshot, runs: [{ ...DONE, updatedAt: minutesAgo(0) }] }
        : snapshot,
    );
    renderNext({ bridge: agents.bridge });

    await loaded(MESSAGES, ATTENTION, 'Dôležitá pošta');
    expect(rowTitled('Zhrnúť zmeny')).toBeUndefined();
  });

  it('keeps the chosen row while the list changes around it', async () => {
    renderNext({ bridge: agents.bridge });
    await loaded(MESSAGES, ATTENTION, 'Dokončené', 'Dôležitá pošta');
    fireEvent.click(rowTitled('Opraviť prepočet ceny') ?? document.body);
    const newer = { ...WAITING, id: 'env/new', title: 'Novšia otázka', updatedAt: minutesAgo(0) };
    await showRuns('t3', [newer, WAITING]);

    await waitFor(() => {
      expect(nextRows().indexOf(rowTitled('Novšia otázka') ?? document.body)).toBe(2);
    });
    expect(selectedTitle()).toBe('Opraviť prepočet ceny');
    await showRuns('t3', [newer]);
    await waitFor(() => {
      expect(rowTitled('Opraviť prepočet ceny')).toBeUndefined();
    });
    expect(selectedTitle()).toBe('Nočné testy');
  });

  it('opens important mail and marks it as read', async () => {
    const mail = createDemoMailClient({ aiStepMs: 0 });
    renderNext({ mail });
    await loaded(MESSAGES, 'Dôležitá pošta');
    const group = nextRegion().getByRole('group', { name: /^Dôležitá pošta/ });
    const [first] = within(group).getAllByRole('option');
    fireEvent.doubleClick(first ?? document.body);

    const { openThreadId } = useUiStore.getState();
    expect(first?.id).toBe(`next-mail:${openThreadId ?? ''}`);
    await waitFor(async () => {
      const { items } = await mail.listThreads({ view: 'inbox', limit: 200 });
      expect(items.find(({ id }) => id === openThreadId)?.unread).toBe(false);
    });
  });

  it('shares one agent subscription with the left panel and keeps it when it closes', async () => {
    renderNext({ bridge: agents.bridge });
    await loaded(MESSAGES, ATTENTION, 'Dokončené', 'Dôležitá pošta');

    expect([agents.watching, agents.following]).toEqual([1, 0]);
    press('g');
    press('i');
    await waitFor(() => {
      expect(screen.queryByRole('region', { name: 'Na rade' })).toBeNull();
    });
    expect([agents.watching, agents.following]).toEqual([1, 0]);
    expect(nextFolder().textContent).toBe('Na rade4');
  });

  it('follows the agents quietly while the window is hidden', async () => {
    renderNext({ bridge: agents.bridge });
    await loaded(MESSAGES, ATTENTION, 'Dokončené', 'Dôležitá pošta');

    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect([agents.watching, agents.following]).toEqual([0, 1]);

    visibility.mockRestore();
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect([agents.watching, agents.following]).toEqual([1, 0]);
  });

  it('shares one subscription to the Discord checks between the list and the preview', async () => {
    const home = new DiscordHomeBridgeStub();
    home.agents.overview = agents.overview;
    renderNext({ bridge: home.bridge });
    await loaded(MESSAGES, ATTENTION, 'Dokončené', 'Dôležitá pošta');

    expect(home.following).toBe(1);
    press('g');
    press('i');
    await waitFor(() => {
      expect(home.following).toBe(0);
    });
  });
});
