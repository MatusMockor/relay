// @vitest-environment jsdom
import { MailClientError } from '@relay/client';
import {
  buildDemoState,
  createDemoChatClient,
  createDemoMailClient,
  demoChatIds,
} from '@relay/client/demo';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useUiStore } from '../src/state/ui-store';
import { settle } from './features-support';
import { AgentBridgeStub, agentRun, agentSnapshot, outdated } from './support/agent-bridge';
import { gate } from './support/gate';
import {
  nextRegion,
  renderNext,
  renderSyncedNext,
  resetNext,
  rowOf,
  rowTitled,
  sectionNames,
} from './support/render-next';

const GENERAL = `message:${demoChatIds.general}`;

const WAITING = agentRun({
  source: 't3',
  id: 'env/price',
  title: 'Opraviť prepočet ceny',
  state: 'needsMe',
});

const down = () =>
  Promise.reject(new MailClientError({ code: 'internal', message: 'Databáza neodpovedá' }));

const emptyMail = () =>
  createDemoMailClient({
    aiStepMs: 0,
    state: { ...buildDemoState(new Date()), threads: new Map() },
  });

const readChat = async () => {
  const chat = createDemoChatClient();
  for (const { message } of await chat.listAttention()) {
    await chat.markRead({ conversationId: message.conversationId, ts: message.ts });
  }
  expect(await chat.listAttention()).toEqual([]);
  return chat;
};

describe('states of the next view', () => {
  let agents: AgentBridgeStub;

  beforeEach(() => {
    resetNext();
    agents = new AgentBridgeStub();
    agents.overview = [agentSnapshot({ source: 't3', runs: [WAITING] })];
  });

  afterEach(resetNext);

  it('shows the other sources while Slack is loading and holds its place', async () => {
    const chat = createDemoChatClient({ attentionReads: gate().wait });
    renderNext({ bridge: agents.bridge, chat });

    await waitFor(() => {
      expect(rowTitled('Opraviť prepočet ceny')).toBeDefined();
    });
    expect(sectionNames()[0]).toBe('Zmienky a priame správy');
    expect(
      nextRegion()
        .getByRole('group', { name: 'Zmienky a priame správy' })
        .getAttribute('aria-busy'),
    ).toBe('true');
  });

  it('says quietly that a source failed and loads it on retry', async () => {
    const slack = { answers: false };
    const chat = createDemoChatClient({
      attentionReads: () => (slack.answers ? Promise.resolve() : down()),
    });
    renderNext({ bridge: agents.bridge, chat });

    expect(await screen.findByText('Slack sa nepodarilo načítať.')).toBeDefined();
    expect(rowTitled('Opraviť prepočet ceny')).toBeDefined();
    slack.answers = true;
    fireEvent.click(nextRegion().getByRole('button', { name: 'Skúsiť znova' }));
    await waitFor(() => {
      expect(rowOf(GENERAL)).toBeDefined();
    });
    expect(nextRegion().queryByText('Slack sa nepodarilo načítať.')).toBeNull();
  });

  it.each([
    ['says that mail accounts failed to load', [], 1],
    ['says nothing about the accounts of hidden mail', ['mail' as const], 0],
  ])('%s', async (_name, hiddenSources, shown) => {
    const read = gate();
    const mail = createDemoMailClient({
      aiStepMs: 0,
      accountReads: () => {
        read.open();
        return down();
      },
    });
    renderNext({ bridge: agents.bridge, mail, hiddenSources });
    await waitFor(() => {
      expect(rowTitled('Opraviť prepočet ceny')).toBeDefined();
    });
    await read.wait();
    await settle();

    expect(nextRegion().queryAllByText('Účty pošty sa nepodarilo načítať.')).toHaveLength(shown);
  });

  it('offers a retry for an agent that does not answer and a sign-in where it is needed', async () => {
    agents.overview = [
      outdated(agentSnapshot({ source: 't3', runs: [WAITING] })),
      agentSnapshot({ source: 'hermes', status: 'signInRequired' }),
      agentSnapshot({ source: 'paperclip', status: 'notConfigured' }),
    ];
    renderNext({ bridge: agents.bridge });

    expect(await screen.findByText('T3 Code neodpovedá.')).toBeDefined();
    expect(rowTitled('Opraviť prepočet ceny')?.textContent).toContain('Staršie údaje');
    expect(nextRegion().queryByText(/Paperclip/)).toBeNull();
    fireEvent.click(nextRegion().getByRole('button', { name: 'Skúsiť znova' }));
    await waitFor(() => {
      expect(agents.refreshes).toBe(1);
    });
    fireEvent.click(nextRegion().getByRole('button', { name: 'Prihlásiť' }));
    expect(useUiStore.getState().overlay).toMatchObject({
      kind: 'settings',
      section: 'hermes',
      adding: false,
    });
  });

  it('marks only the runs of a machine that does not answer', async () => {
    const away = {
      ...WAITING,
      id: 'linked/price',
      title: 'Úloha z iného stroja',
      outdatedSince: '2026-12-30T08:00:00.000Z',
    };
    agents.overview = [agentSnapshot({ source: 't3', runs: [WAITING, away] })];
    renderNext({ bridge: agents.bridge });

    await waitFor(() => {
      expect(rowTitled('Úloha z iného stroja')?.textContent).toContain('Staršie údaje');
    });
    expect(rowTitled('Opraviť prepočet ceny')?.textContent).not.toContain('Staršie údaje');
  });

  it('refreshes every source at once', async () => {
    renderNext({ bridge: agents.bridge });
    await waitFor(() => {
      expect(rowTitled('Opraviť prepočet ceny')).toBeDefined();
    });
    expect(nextRegion().getByText(/^Aktualizované o \d+:\d\d$/)).toBeDefined();
    fireEvent.click(nextRegion().getByRole('button', { name: 'Obnoviť' }));

    await waitFor(() => {
      expect(agents.refreshes).toBe(1);
    });
  });

  it('says that nothing waits and names what Relay watches', async () => {
    renderNext({ mail: emptyMail(), chat: await readChat() });

    expect(await screen.findByRole('heading', { name: 'Nič na teba nečaká' })).toBeDefined();
    expect(await screen.findByText('Relay sleduje: Slack, Pošta.')).toBeDefined();
    fireEvent.click(nextRegion().getByRole('button', { name: 'Spravovať zdroje' }));
    expect(useUiStore.getState().folder).toEqual({ kind: 'sources' });
  });

  it('says that Slack needs the local mode when Relay works with a server', async () => {
    renderSyncedNext();

    expect(await screen.findByText('Slack funguje len v lokálnom režime.')).toBeDefined();
    expect(nextRegion().queryByRole('button', { name: /Pripojiť|Nastaviť|Skúsiť/ })).toBeNull();
    expect(sectionNames()).toEqual(['Dôležitá pošta']);
  });

  it('shows and names nothing from hidden mail', async () => {
    renderNext({ bridge: agents.bridge, hiddenSources: ['mail'] });
    await waitFor(() => {
      expect(rowOf(GENERAL)).toBeDefined();
      expect(rowTitled('Opraviť prepočet ceny')).toBeDefined();
    });

    expect(sectionNames()).toEqual(['Zmienky a priame správy', 'Agenti vyžadujú pozornosť']);
    expect(nextRegion().queryByRole('button', { name: /dôležitú poštu/ })).toBeNull();
  });

  it('does not say that it watches a hidden source', async () => {
    renderNext({ chat: await readChat(), hiddenSources: ['mail'] });

    expect(await screen.findByText('Relay sleduje: Slack.')).toBeDefined();
  });

  it('leaves out hidden sources', async () => {
    renderNext({ bridge: agents.bridge, hiddenSources: ['t3'] });

    await waitFor(() => {
      expect(rowOf(GENERAL)).toBeDefined();
    });
    expect(rowTitled('Opraviť prepočet ceny')).toBeUndefined();
  });
});
