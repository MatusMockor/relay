// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resetWorkMemory } from '../src/features/agent-work/live/work-store';
import { agentRunFolder } from '../src/state/folders';
import { useUiStore } from '../src/state/ui-store';
import { AgentBridgeStub } from './support/agent-bridge';
import { PAPERCLIP_WORK } from './support/agent-work-bridge';
import { resetStores } from './support/render-app';
import { findOption, groupNames, openHubSearch } from './support/search-hub';
import {
  keepInMemory,
  openScope,
  option,
  searchedWork,
  type SearchedWork,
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

describe('the scope of agents', () => {
  it('leaves only the work of agents and the way to all sources', async () => {
    app.show();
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
    ['its code', 'uka-7'],
  ])('finds a listed run by %s', async (_, query) => {
    app.show();
    await findOption(await openScope(query), 'Agenti', 'Kontrola prekladu');
  });

  it.each([
    ['finished', 'UKA-7', 'Kontrola prekladu'],
    ['working', 'UKA-8', 'Korektúra letáka'],
  ])('shows the code of a %s run without a web address', async (_, code, title) => {
    app.show();
    const dialog = await openScope(code);
    const row = await findOption(dialog, 'Agenti', title);

    expect(row.querySelector('.spal-code')?.textContent).toBe(code);
    expect(groupNames(dialog)).toEqual(['Agenti']);
    expect(app.work.searches).toEqual([]);
  });

  it.each([
    ['its code', 'UKA-12', 'UKA-12'],
    ['the name of its document', 'tabulka cien', 'Tabuľka cien'],
  ])('finds an opened run that left the overview by %s', async (_, query, shown) => {
    keepInMemory('Tabuľka cien');
    app.show();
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
    expect(app.work.searches).toEqual([]);
  });
});

describe('search without agents', () => {
  it('has no scope of agents', async () => {
    app.show({ agents: new AgentBridgeStub() });
    const dialog = await openHubSearch('faktur');
    await waitFor(() => {
      expect(within(dialog).getAllByRole('option').length).toBeGreaterThan(0);
    });

    expect(within(dialog).queryByRole('button', { name: 'Agenti' })).toBeNull();
    expect(screen.queryByText(/Hľadať staršie/)).toBeNull();
  });
});
