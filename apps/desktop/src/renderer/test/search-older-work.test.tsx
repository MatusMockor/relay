// @vitest-environment jsdom
import { act, fireEvent, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resetWorkMemory } from '../src/features/agent-work/live/work-store';
import {
  OLDER_WORK_SCOPE,
  OLDER_WORK_SECTION,
} from '../src/features/search/agents/OlderWorkSection';
import { agentRunFolder } from '../src/state/folders';
import { useUiStore } from '../src/state/ui-store';
import { PAPERCLIP_WORK } from './support/agent-work-bridge';
import { gate } from './support/gate';
import { hideSources, rereadSetup } from './support/live-settings';
import { CONNECTED } from './support/new-work';
import { resetStores } from './support/render-app';
import { findOption, openHubSearch, pressEnter } from './support/search-hub';
import {
  answerOf,
  ASK,
  keepInMemory,
  older,
  openScope,
  searchedWork,
  type SearchedWork,
  TALK_HIT,
  tapOption,
  TASK_HIT,
} from './support/search-work';

let app: SearchedWork;

beforeEach(() => {
  resetStores();
  resetWorkMemory();
  app = searchedWork();
});

afterEach(() => {
  resetStores();
  resetWorkMemory();
});

describe('older work of agents', () => {
  it('asks the services only after a click and opens the result in Relay', async () => {
    app.show();
    const dialog = await openScope('cennik');
    expect(within(dialog).getByText('Nič pre „cennik“.')).toBeDefined();
    expect(app.work.searches).toEqual([]);
    tapOption(dialog, ASK);
    const section = await older(dialog);
    await within(section).findByText('2 výsledky');

    expect(app.work.searches).toEqual([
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
    app.show();
    const dialog = await openScope('cennik');
    tapOption(dialog, ASK);
    const section = await older(dialog);
    const code = await within(section).findByText('UKA-41');

    expect(code.className).toBe('spal-code');
    expect(code.previousElementSibling?.textContent).toBe(TASK_HIT.title);
  });

  it('asks with Enter once and opens the first result with the next Enter', async () => {
    const held = gate();
    app.work.found = {
      ...app.work.found,
      paperclip: held.wait().then(() => answerOf(TASK_HIT)),
      hermes: answerOf(),
    };
    app.show();
    const dialog = await openScope('cennik');
    pressEnter(dialog);
    await older(dialog);
    pressEnter(dialog);
    expect(useUiStore.getState().overlay).not.toBeNull();
    held.open();
    await within(dialog).findByText('1 výsledok');
    expect(app.work.searches).toHaveLength(2);
    pressEnter(dialog);

    expect(useUiStore.getState().folder).toEqual(agentRunFolder(PAPERCLIP_WORK));
  });

  it('waits for a new request after the text changes, also back to the same one', async () => {
    app.show();
    const dialog = await openScope('cennik');
    tapOption(dialog, ASK);
    await within(dialog).findByText('2 výsledky');
    ['cenni', 'cennik'].forEach((value) => {
      fireEvent.change(within(dialog).getByRole('combobox'), { target: { value } });
    });

    await within(dialog).findByText(ASK);
    expect(within(dialog).queryByRole('group', { name: OLDER_WORK_SECTION })).toBeNull();
    expect(app.work.searches).toHaveLength(2);
  });

  it('shows one source while the other one still answers and says what is missing', async () => {
    const held = gate();
    app.work.found = {
      hermes: held.wait().then(() => ({ hits: [TALK_HIT], complete: false })),
      paperclip: answerOf(TASK_HIT),
    };
    app.show();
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
    app.work.failure = { code: 'internal', message: 'Služba neodpovedá.' };
    app.show({ hiddenSources: ['hermes'] });
    const dialog = await openHubSearch('cennik');
    fireEvent.click(await within(dialog).findByRole('button', { name: 'Agenti' }));
    await within(dialog).findByText('Hľadať staršie v Paperclipe');
    tapOption(dialog, 'Hľadať staršie v Paperclipe');
    await within(dialog).findByText(/Paperclip staršie práce neprehľadal/);
    act(() => {
      window.dispatchEvent(new Event('focus'));
    });
    expect(app.work.asked.filter((name) => name === 'search')).toHaveLength(1);
    app.work.failure = null;
    fireEvent.click(within(dialog).getByRole('button', { name: 'Skúsiť znova' }));

    await within(dialog).findByText('1 výsledok');
    expect(app.work.asked.filter((name) => name === 'search')).toHaveLength(2);
  });

  it('does not repeat work that is already shown', async () => {
    keepInMemory('Cenník');
    app.show();
    const dialog = await openScope('cennik');
    await findOption(dialog, 'Agenti', 'Porovnanie ponúk');
    tapOption(dialog, ASK);
    const section = await older(dialog);
    await within(section).findByText('1 výsledok');

    expect(section.textContent).not.toContain(TASK_HIT.title);
  });

  it('is offered everywhere, but not with mail filters or without the services', async () => {
    app.show();
    const dialog = await openHubSearch('faktur');
    await within(dialog).findByText(ASK);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Má prílohu' }));

    expect(within(dialog).queryByText(ASK)).toBeNull();
    expect(app.work.searches).toEqual([]);
  });

  it('asks a source that returned only after another click', async () => {
    app.show();
    const dialog = await openScope('cennik');
    tapOption(dialog, ASK);
    await within(await older(dialog)).findByText('2 výsledky');
    await hideSources('paperclip');
    await within(dialog).findByText('1 výsledok');
    await hideSources();
    await within(dialog).findByText('Hľadať staršie v Paperclipe');

    expect(app.work.searches).toHaveLength(2);
    expect(dialog.textContent).not.toContain(TASK_HIT.title);
    tapOption(dialog, 'Hľadať staršie v Paperclipe');
    await within(dialog).findByText('2 výsledky');
    expect(app.work.searches.map(({ source }) => source)).toEqual([
      'hermes',
      'paperclip',
      'paperclip',
    ]);
  });

  it('drops the results of a source that was set up again', async () => {
    app.show();
    const dialog = await openScope('cennik');
    tapOption(dialog, ASK);
    await within(await older(dialog)).findByText('2 výsledky');
    app.agents.setup = {
      ...CONNECTED,
      config: {
        ...CONNECTED.config,
        hermes: { baseUrl: 'https://iny.example.test', signInProvider: 'github' },
      },
    };
    await rereadSetup();
    await within(dialog).findByText('Hľadať staršie v Hermese');

    expect(dialog.textContent).not.toContain(TALK_HIT.title);
    expect(dialog.textContent).toContain(TASK_HIT.title);
    expect(app.work.searches).toHaveLength(2);
  });
});
