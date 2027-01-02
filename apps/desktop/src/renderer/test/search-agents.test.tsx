// @vitest-environment jsdom
import type { AgentWorkHit, AgentWorkSearch } from '@relay/shared';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { applyWorkEvent } from '../src/features/agent-work/live/work-state';
import { resetWorkMemory, workSlot } from '../src/features/agent-work/live/work-store';
import {
  OLDER_WORK_SCOPE,
  OLDER_WORK_SECTION,
} from '../src/features/search/agents/OlderWorkSection';
import { agentRunFolder } from '../src/state/folders';
import { useUiStore } from '../src/state/ui-store';
import { AgentBridgeStub, agentRun, agentSnapshot } from './support/agent-bridge';
import {
  agentWorkDetail,
  AgentWorkBridgeStub,
  HERMES_WORK,
  PAPERCLIP_WORK,
} from './support/agent-work-bridge';
import { gate } from './support/gate';
import { CONNECTED } from './support/new-work';
import { resetStores } from './support/render-app';
import {
  findOption,
  groupNames,
  openHubSearch,
  pressEnter,
  renderSearchHub,
  type SearchHubOptions,
} from './support/search-hub';

const ASK = 'Hľadať staršie v Hermese a Paperclipe';
const AT = '2026-12-29T10:00:00.000Z';

const TASK_HIT: AgentWorkHit = {
  ref: PAPERCLIP_WORK,
  title: 'Cenník pre jesennú ponuku',
  place: 'Ukážková firma',
  code: 'UKA-41',
  at: '2026-11-03T08:00:00.000Z',
  state: 'done',
};

const TALK_HIT: AgentWorkHit = {
  ref: HERMES_WORK,
  title: 'Cenník z minulého roka',
  place: 'Predvolený',
  code: null,
  at: '2026-10-03T08:00:00.000Z',
  state: null,
};

const answerOf = (...hits: AgentWorkHit[]): AgentWorkSearch => ({ hits, complete: true });

let work: AgentWorkBridgeStub;
let agents: AgentBridgeStub;

const show = (options: SearchHubOptions = {}) =>
  renderSearchHub({ agents, work, withAgentsView: false, ...options });

const option = (dialog: HTMLElement, text: string) =>
  within(dialog)
    .getAllByRole('option')
    .find((row) => row.textContent.includes(text));

const tapOption = (dialog: HTMLElement, text: string): void => {
  const row = option(dialog, text);
  expect(row).toBeDefined();
  act(() => {
    fireEvent.click(row ?? dialog);
  });
};

const openScope = async (query: string): Promise<HTMLElement> => {
  const dialog = await openHubSearch(query);
  fireEvent.click(await within(dialog).findByRole('button', { name: 'Agenti' }));
  await within(dialog).findByText(ASK);
  return dialog;
};

const older = (dialog: HTMLElement) =>
  within(dialog).findByRole('group', { name: OLDER_WORK_SECTION });

const keepInMemory = (...outputs: readonly string[]): void => {
  const slot = workSlot(PAPERCLIP_WORK);
  const detail = agentWorkDetail({
    title: 'Porovnanie ponúk',
    code: 'UKA-12',
    entries: outputs.map((title, index) => ({
      kind: 'document',
      id: `dokument-${String(index)}`,
      key: `dokument-${String(index)}`,
      title,
      excerpt: '',
      at: AT,
    })),
  });
  slot.open(AT);
  slot.update((state) => applyWorkEvent(state, { type: 'detail', detail }, AT));
};

beforeEach(() => {
  resetStores();
  resetWorkMemory();
  agents = new AgentBridgeStub();
  agents.setup = CONNECTED;
  agents.overview = [
    agentSnapshot({ source: 'hermes' }),
    agentSnapshot({
      source: 'paperclip',
      runs: [
        agentRun({
          source: 'paperclip',
          id: 'kontrola',
          title: 'Kontrola prekladu',
          agent: 'Jazykový redaktor',
          state: 'done',
          ending: 'stopped',
          url: 'https://paperclip.example.test/UKA/issues/UKA-7#interaction-1',
        }),
      ],
    }),
  ];
  work = new AgentWorkBridgeStub();
  work.found = { hermes: answerOf(TALK_HIT), paperclip: answerOf(TASK_HIT) };
});

afterEach(() => {
  resetStores();
  resetWorkMemory();
});

describe('the scope of agents', () => {
  it('leaves only the work of agents and the way to all sources', async () => {
    show();
    const dialog = await openHubSearch('kontrola');
    await findOption(dialog, 'Agenti', 'Kontrola prekladu');
    const places = within(dialog).getByRole('group', { name: 'Kde hľadať' });
    expect(
      within(places)
        .getAllByRole('button')
        .map((chip) => chip.textContent),
    ).toEqual(['Všade', 'Agenti', 'Pošta']);
    fireEvent.click(within(places).getByRole('button', { name: 'Agenti' }));

    expect(groupNames(dialog)).toEqual(['Agenti']);
    expect(within(dialog).queryByRole('group', { name: 'Filtre hľadania' })).toBeNull();
    expect(option(dialog, 'Kontrola prekladu')?.textContent).toContain('Zastavené');
    expect(option(dialog, 'Hľadať všade')).toBeDefined();
  });

  it.each([
    ['the agent', 'jazykovy'],
    ['the code in its address', 'uka-7'],
  ])('finds a listed run by %s', async (_, query) => {
    show();
    await findOption(await openScope(query), 'Agenti', 'Kontrola prekladu');
  });

  it.each([
    ['its code', 'UKA-12', 'UKA-12'],
    ['the name of its document', 'tabulka cien', 'Tabuľka cien'],
  ])('finds an opened run that left the overview by %s', async (_, query, shown) => {
    keepInMemory('Tabuľka cien');
    show();
    const dialog = await openScope(query);
    const row = await findOption(dialog, 'Agenti', 'Porovnanie ponúk');
    expect(row.textContent).toContain(shown);
    act(() => {
      fireEvent.click(row);
    });

    expect(useUiStore.getState()).toMatchObject({
      overlay: null,
      folder: agentRunFolder(PAPERCLIP_WORK),
    });
    expect(work.searches).toEqual([]);
  });
});

describe('older work of agents', () => {
  it('asks the services only after a click and opens the result in Relay', async () => {
    show();
    const dialog = await openScope('cennik');
    expect(within(dialog).getByText('Nič pre „cennik“.')).toBeDefined();
    expect(work.searches).toEqual([]);
    tapOption(dialog, ASK);
    const section = await older(dialog);
    await within(section).findByText('2 výsledky');

    expect(work.searches).toEqual([
      { source: 'hermes', query: 'cennik' },
      { source: 'paperclip', query: 'cennik' },
    ]);
    const rows = within(section).getAllByRole('option');
    expect(rows.map((row) => row.textContent.slice(0, 9))).toEqual(['Paperclip', 'HermesCen']);
    ['UKA-41', 'Ukážková firma', '3. 11.'].forEach((text) => {
      expect(rows[0]?.textContent).toContain(text);
    });
    within(dialog).getByText(OLDER_WORK_SCOPE);
    tapOption(dialog, TASK_HIT.title);
    expect(useUiStore.getState().folder).toEqual(agentRunFolder(PAPERCLIP_WORK));
  });

  it('keeps the code apart from the title, so that only the title gets shorter', async () => {
    show();
    const dialog = await openScope('cennik');
    tapOption(dialog, ASK);
    const section = await older(dialog);
    const code = await within(section).findByText('UKA-41');

    expect(code.className).toBe('spal-code');
    expect(code.previousElementSibling?.textContent).toBe(TASK_HIT.title);
  });

  it('asks with Enter once and opens the first result with the next Enter', async () => {
    const held = gate();
    work.found = {
      ...work.found,
      paperclip: held.wait().then(() => answerOf(TASK_HIT)),
      hermes: answerOf(),
    };
    show();
    const dialog = await openScope('cennik');
    pressEnter(dialog);
    await older(dialog);
    pressEnter(dialog);
    expect(useUiStore.getState().overlay).not.toBeNull();
    held.open();
    await within(dialog).findByText('1 výsledok');
    expect(work.searches).toHaveLength(2);
    pressEnter(dialog);

    expect(useUiStore.getState().folder).toEqual(agentRunFolder(PAPERCLIP_WORK));
  });

  it('waits for a new request after the text changes, also back to the same one', async () => {
    show();
    const dialog = await openScope('cennik');
    tapOption(dialog, ASK);
    await within(dialog).findByText('2 výsledky');
    ['cenni', 'cennik'].forEach((value) => {
      fireEvent.change(within(dialog).getByRole('combobox'), { target: { value } });
    });

    await within(dialog).findByText(ASK);
    expect(within(dialog).queryByRole('group', { name: OLDER_WORK_SECTION })).toBeNull();
    expect(work.searches).toHaveLength(2);
  });

  it('shows one source while the other one still answers and says what is missing', async () => {
    const held = gate();
    work.found = {
      hermes: held.wait().then(() => ({ hits: [TALK_HIT], complete: false })),
      paperclip: answerOf(TASK_HIT),
    };
    show();
    const dialog = await openScope('cennik');
    tapOption(dialog, ASK);
    const section = await older(dialog);
    await within(section).findByText(/jesennú ponuku/);
    expect(section.getAttribute('aria-busy')).toBe('true');
    held.open();

    await within(dialog).findByText(/Hermes vrátil len časť výsledkov/);
    expect(within(section).getAllByRole('option')).toHaveLength(2);
  });

  it('names the failure and repeats only after a click', async () => {
    work.failure = { code: 'internal', message: 'Služba neodpovedá.' };
    show({ hiddenSources: ['hermes'] });
    const dialog = await openHubSearch('cennik');
    fireEvent.click(await within(dialog).findByRole('button', { name: 'Agenti' }));
    await within(dialog).findByText('Hľadať staršie v Paperclipe');
    tapOption(dialog, 'Hľadať staršie v Paperclipe');
    await within(dialog).findByText(/Paperclip staršie práce neprehľadal/);
    act(() => {
      window.dispatchEvent(new Event('focus'));
    });
    expect(work.asked.filter((name) => name === 'search')).toHaveLength(1);
    work.failure = null;
    fireEvent.click(within(dialog).getByRole('button', { name: 'Skúsiť znova' }));

    await within(dialog).findByText('1 výsledok');
    expect(work.asked.filter((name) => name === 'search')).toHaveLength(2);
  });

  it('does not repeat work that is already shown', async () => {
    keepInMemory('Cenník');
    show();
    const dialog = await openScope('cennik');
    await findOption(dialog, 'Agenti', 'Porovnanie ponúk');
    tapOption(dialog, ASK);
    const section = await older(dialog);
    await within(section).findByText('1 výsledok');

    expect(section.textContent).not.toContain(TASK_HIT.title);
  });

  it('is offered everywhere, but not with mail filters or without the services', async () => {
    show();
    const dialog = await openHubSearch('faktur');
    await within(dialog).findByText(ASK);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Má prílohu' }));

    expect(within(dialog).queryByText(ASK)).toBeNull();
    expect(work.searches).toEqual([]);
  });
});

describe('search without agents', () => {
  it('has no scope of agents', async () => {
    show({ agents: new AgentBridgeStub() });
    const dialog = await openHubSearch('faktur');
    await waitFor(() => {
      expect(within(dialog).getAllByRole('option').length).toBeGreaterThan(0);
    });

    expect(within(dialog).queryByRole('button', { name: 'Agenti' })).toBeNull();
    expect(screen.queryByText(/Hľadať staršie/)).toBeNull();
  });
});
