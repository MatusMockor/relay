// @vitest-environment jsdom
import { createDemoChatClient, demoChatIds } from '@relay/client/demo';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AGENT_ERROR_NOTE } from '../src/features/search/agents/AgentSection';
import { DISCORD_ERROR_NOTE, DISCORD_NOTE } from '../src/features/search/discord/DiscordSection';
import { MAIL_FILTERS_NOTE } from '../src/features/search/SearchNotes';
import { INBOX, NEXT } from '../src/state/folders';
import { useUiStore } from '../src/state/ui-store';
import { AgentBridgeStub } from './support/agent-bridge';
import { gate } from './support/gate';
import { resetStores } from './support/render-app';
import {
  CHECK,
  CHECK_URL,
  connectedAgents,
  findOption,
  groupNames,
  openHubSearch,
  pressEnter,
  renderSearchHub,
  SHORTCUT,
  T3_URL,
} from './support/search-hub';

const RUN_TITLE = 'Opraviť faktúru po zmene ceny';

const loaded = () => screen.findByText(RUN_TITLE);

const mainGroups = (dialog: HTMLElement): string[] =>
  groupNames(dialog).filter((name) => ['Slack', 'Agenti', 'Discord', 'Maily'].includes(name));

describe('search across every source', () => {
  beforeEach(() => {
    resetStores();
  });
  afterEach(() => {
    resetStores();
  });

  it('puts Slack, agents and Discord before mail and matches without diacritics', async () => {
    renderSearchHub({ checks: [CHECK] });
    await loaded();
    const dialog = await openHubSearch('faktur');

    await findOption(dialog, 'Slack', 'faktúru za november');
    await findOption(dialog, 'Agenti', RUN_TITLE);
    await findOption(dialog, 'Discord', SHORTCUT.label);
    await findOption(dialog, 'Discord', 'Faktúra sa po uložení stratí.');
    await waitFor(() => {
      expect(mainGroups(dialog)).toEqual(['Slack', 'Agenti', 'Discord', 'Maily']);
    });
    expect(dialog.textContent).toContain(DISCORD_NOTE);
  });

  it('keeps mail first when the search starts in mail', async () => {
    renderSearchHub({ folder: INBOX });
    await loaded();
    const dialog = await openHubSearch('faktur');

    await findOption(dialog, 'Slack', 'faktúru za november');
    expect(mainGroups(dialog)).toEqual(['Maily', 'Slack', 'Agenti', 'Discord']);
  });

  it.each([
    ['the project', 'lucna dielna', 'Preložiť košík'],
    ['the detail', 'vyprsal cas', RUN_TITLE],
    ['words in any order', 'ceny opravit', RUN_TITLE],
  ])('finds a run by %s', async (_, query, title) => {
    renderSearchHub();
    await loaded();
    await findOption(await openHubSearch(query), 'Agenti', title);
  });

  it('opens a run in its own app', async () => {
    const { opened } = renderSearchHub();
    await loaded();
    const dialog = await openHubSearch('opravit fakturu');
    fireEvent.click(await findOption(dialog, 'Agenti', RUN_TITLE));

    expect(opened).toEqual([T3_URL]);
    expect(useUiStore.getState()).toMatchObject({ overlay: null, folder: NEXT });
  });

  it('shows a run without an address in Relay', async () => {
    const { opened } = renderSearchHub();
    await loaded();
    const dialog = await openHubSearch('prelozit kosik');
    await findOption(dialog, 'Agenti', 'Preložiť košík');
    fireEvent.click(await findOption(dialog, 'Agenti', 'Preložiť košík'));

    expect(opened).toEqual([]);
    expect(useUiStore.getState()).toMatchObject({
      overlay: null,
      folder: { kind: 'agents', source: 'paperclip' },
      agentRunKey: 'paperclip:bez-odkazu',
    });
  });

  it('opens a Discord check in its thread', async () => {
    const { opened } = renderSearchHub({ checks: [CHECK] });
    const dialog = await openHubSearch('ulozeni strati');
    fireEvent.click(await findOption(dialog, 'Discord', 'Faktúra sa po uložení stratí.'));

    expect(opened).toEqual([CHECK_URL]);
  });

  it('leads a check that did not start to the results of Discord', async () => {
    const outcome = { status: 'failed', reason: 'machine-offline', detail: '' } as const;
    const { opened } = renderSearchHub({ checks: [{ ...CHECK, outcome }] });
    const dialog = await openHubSearch('ulozeni strati');
    fireEvent.click(await findOption(dialog, 'Discord', 'Faktúra sa po uložení stratí.'));

    expect(opened).toEqual([]);
    expect(useUiStore.getState().folder).toEqual({ kind: 'discordHome' });
  });

  it('opens a Discord shortcut and a Slack message', async () => {
    renderSearchHub();
    const shortcuts = await openHubSearch('faktury a platby');
    fireEvent.click(await findOption(shortcuts, 'Discord', SHORTCUT.label));
    expect(useUiStore.getState().folder).toEqual({ kind: 'discord', shortcutId: SHORTCUT.id });

    const messages = await openHubSearch('torticka');
    await findOption(messages, 'Slack', 'tortička');
    pressEnter(messages);
    expect(useUiStore.getState().folder).toEqual({
      kind: 'chatConversation',
      conversationId: demoChatIds.random,
    });
  });

  it('does not wait for a slow Slack', async () => {
    const held = gate();
    const chat = createDemoChatClient();
    renderSearchHub({
      chat: {
        searchMessages: async (input) => {
          await held.wait();
          return chat.searchMessages(input);
        },
      },
    });
    await loaded();
    const dialog = await openHubSearch('faktur');

    await findOption(dialog, 'Agenti', RUN_TITLE);
    await findOption(dialog, 'Discord', SHORTCUT.label);
    await waitFor(() => {
      expect(
        within(within(dialog).getByRole('group', { name: 'Maily' })).getAllByRole('option').length,
      ).toBeGreaterThan(0);
    });
    const slack = within(dialog).getByRole('group', { name: 'Slack' });
    expect(slack.getAttribute('aria-busy')).toBe('true');

    held.open();
    await findOption(dialog, 'Slack', 'faktúru za november');
  });

  it('says that agents failed and still shows the rest', async () => {
    renderSearchHub({ failing: 'local.agents.snapshot' });
    await screen.findByText('Prehľad sa nepodarilo načítať');
    const dialog = await openHubSearch('faktur');

    await findOption(dialog, 'Slack', 'faktúru za november');
    expect(within(dialog).getByText(AGENT_ERROR_NOTE)).toBeDefined();
  });

  it('says that Discord checks failed and still shows the shortcuts', async () => {
    renderSearchHub({ failing: 'local.discordChecks.list' });
    await loaded();
    const dialog = await openHubSearch('faktur');

    await findOption(dialog, 'Discord', SHORTCUT.label);
    expect(await within(dialog).findByText(DISCORD_ERROR_NOTE)).toBeDefined();
  });

  it('asks nobody again while typing about agents and Discord', async () => {
    const { calls } = renderSearchHub({ checks: [CHECK] });
    await loaded();
    const dialog = await openHubSearch('f');
    await findOption(dialog, 'Agenti', RUN_TITLE);
    const before = calls.length;
    ['fa', 'fak', 'faktur'].forEach((value) => {
      fireEvent.change(within(dialog).getByRole('combobox'), { target: { value } });
    });
    await findOption(dialog, 'Slack', 'faktúru za november');

    expect(calls.slice(before)).toEqual([]);
  });

  it('loads the agent runs itself when no other view did', async () => {
    const agents = connectedAgents();
    renderSearchHub({ agents, folder: INBOX, withAgentsView: false });
    expect(agents.watching).toBe(0);
    const dialog = await openHubSearch('faktur');

    await findOption(dialog, 'Agenti', RUN_TITLE);
    expect(agents.watching).toBe(1);
    act(() => {
      useUiStore.setState({ overlay: null });
    });
    expect(agents.watching).toBe(0);
  });

  it('waits for the first reading of the agents', async () => {
    const agents = connectedAgents();
    const [snapshot] = agents.overview;
    agents.overview = [];
    renderSearchHub({ agents, withAgentsView: false });
    const dialog = await openHubSearch('faktur');
    await waitFor(() => {
      expect(within(dialog).getByRole('group', { name: 'Agenti' }).getAttribute('aria-busy')).toBe(
        'true',
      );
    });

    agents.overview = snapshot === undefined ? [] : [snapshot];
    act(() => {
      agents.overview.forEach((item) => {
        agents.publish({ type: 'source.changed', snapshot: item });
      });
    });
    await findOption(dialog, 'Agenti', RUN_TITLE);
  });

  it('never mentions mail when it is hidden and nothing else is connected', async () => {
    renderSearchHub({
      agents: new AgentBridgeStub(),
      hiddenSources: ['slack', 'discord', 'mail'],
      withAgentsView: false,
    });
    const dialog = await openHubSearch('faktur');

    expect(await within(dialog).findByText('Nič pre „faktur“.')).toBeDefined();
    expect(groupNames(dialog)).toEqual([]);
    expect(dialog.textContent).not.toMatch(/pošt|mail/i);
  });

  it('leaves out hidden sources', async () => {
    renderSearchHub({ hiddenSources: ['slack', 'discord', 'mail'], checks: [CHECK] });
    await loaded();
    const dialog = await openHubSearch('faktur');

    await findOption(dialog, 'Agenti', RUN_TITLE);
    expect(groupNames(dialog)).toEqual(['Agenti']);
    expect(dialog.textContent).not.toContain(DISCORD_NOTE);
    expect(within(dialog).queryByRole('group', { name: 'Filtre hľadania' })).toBeNull();

    fireEvent.change(within(dialog).getByRole('combobox'), { target: { value: 'nič také' } });
    expect(dialog.textContent).toContain('Nič pre „nič také“.');
  });

  it('searches only mail when a mail filter is on', async () => {
    renderSearchHub({ checks: [CHECK] });
    await loaded();
    const dialog = await openHubSearch('faktur');
    await findOption(dialog, 'Agenti', RUN_TITLE);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Má prílohu' }));

    expect(mainGroups(dialog)).toEqual(['Maily']);
    expect(dialog.textContent).toContain(MAIL_FILTERS_NOTE);
    expect(dialog.textContent).not.toContain(DISCORD_NOTE);
  });
});
