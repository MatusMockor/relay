// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openAgentWork, selectFolder } from '../src/features/mail/navigation';
import { AGENTS, NEXT } from '../src/state/folders';
import { setUi, useUiStore } from '../src/state/ui-store';
import { HERMES_WORK, PAPERCLIP_WORK } from './support/agent-work-bridge';
import { agentRun, agentSnapshot } from './support/agent-bridge';
import { conversation, renderWith, resetWork, showWork, untilWatching } from './support/open-work';
import { press, rowTitled } from './support/render-next';
import { findOption, openHubPalette, openHubSearch } from './support/search-hub';
import {
  hermesDetail,
  OTHER_PAPERCLIP_TITLE,
  OTHER_PAPERCLIP_WORK,
  PAPERCLIP_TITLE,
  paperclipDetail,
  workOverview,
  workStub,
} from './support/work-fixture';

const runs = () => within(screen.getByRole('listbox', { name: 'Úlohy agentov' }));
const selected = () =>
  runs().getByRole('option', { selected: true }).querySelector('.subj')?.textContent;
const runRow = (title: string) => runs().getByRole('option', { name: new RegExp(title) });

const other = () => paperclipDetail({ ref: OTHER_PAPERCLIP_WORK, title: OTHER_PAPERCLIP_TITLE });

const showList = async (stub: ReturnType<typeof workStub>['stub']) => {
  const shown = renderWith(stub);
  act(() => {
    setUi({ folder: AGENTS });
  });
  await screen.findByRole('listbox', { name: 'Úlohy agentov' });
  return shown;
};

const opened = (title: string) => screen.findByRole('feed', { name: title });

describe('opening work of an agent inside Relay', () => {
  beforeEach(resetWork);
  afterEach(resetWork);

  it('selects with a click, opens with Enter and returns to the same row', async () => {
    const { stub } = workStub(paperclipDetail(), other());
    const { opened: links } = await showList(stub);
    fireEvent.click(runRow(PAPERCLIP_TITLE));
    expect(selected()).toBe(PAPERCLIP_TITLE);
    expect(stub.watching).toEqual([]);

    press('Enter');
    await opened(PAPERCLIP_TITLE);
    expect(links).toEqual([]);
    expect(stub.watching).toEqual([PAPERCLIP_WORK]);

    press('Escape');
    await screen.findByRole('listbox', { name: 'Úlohy agentov' });
    expect(selected()).toBe(PAPERCLIP_TITLE);
    expect(stub.watching).toEqual([]);
  });

  it('opens with a double click and with the button of the right panel', async () => {
    const { stub } = workStub(paperclipDetail(), other());
    await showList(stub);
    fireEvent.doubleClick(runRow(OTHER_PAPERCLIP_TITLE));
    await opened(OTHER_PAPERCLIP_TITLE);

    press('Escape');
    await screen.findByRole('listbox', { name: 'Úlohy agentov' });
    fireEvent.click(runRow(PAPERCLIP_TITLE));
    fireEvent.click(screen.getByRole('button', { name: 'Otvoriť' }));
    await opened(PAPERCLIP_TITLE);
  });

  it('keeps opening a run without work in its own application', async () => {
    const { agents, stub } = workStub();
    agents.overview = [
      ...workOverview(),
      agentSnapshot({
        source: 't3',
        runs: [
          agentRun({
            source: 't3',
            id: 'environment/thread',
            title: 'Vlákno v T3',
            url: 'https://t3.example.test/environment/thread',
          }),
        ],
      }),
    ];
    const { opened: links } = await showList(stub);
    fireEvent.click(runRow('Vlákno v T3'));
    fireEvent.click(screen.getByRole('button', { name: 'Otvoriť v T3 Code' }));
    expect(links).toEqual(['https://t3.example.test/environment/thread']);
    expect(useUiStore.getState().folder).toEqual(AGENTS);
  });

  it('opens from Na rade and returns there with Escape', async () => {
    const { stub } = workStub(paperclipDetail());
    renderWith(stub);
    await waitFor(() => {
      expect(rowTitled(PAPERCLIP_TITLE)).toBeDefined();
    });
    fireEvent.click(rowTitled(PAPERCLIP_TITLE) ?? document.body);
    fireEvent.click(await screen.findByRole('button', { name: 'Otvoriť' }));
    await opened(PAPERCLIP_TITLE);

    press('Escape');
    await screen.findByRole('region', { name: 'Na rade' });
    expect(useUiStore.getState().folder).toEqual(NEXT);
  });

  it('opens from the search and from the command palette', async () => {
    const { stub } = workStub(paperclipDetail(), hermesDetail());
    const { opened: links } = renderWith(stub);
    fireEvent.click(await findOption(await openHubSearch('dodavatelov'), 'Agenti', 'kávy'));
    await opened(PAPERCLIP_TITLE);

    const palette = await openHubPalette('prehlad otvorenych');
    fireEvent.click(await within(palette).findByRole('option', { name: /Prehľad otvorených/ }));
    await untilWatching(stub, [HERMES_WORK]);
    expect(links).toEqual([]);
  });

  it('goes back and forward through the history', async () => {
    const { stub } = workStub(paperclipDetail());
    await showList(stub);
    fireEvent.click(runRow(PAPERCLIP_TITLE));
    press('Enter');
    await opened(PAPERCLIP_TITLE);

    fireEvent.click(screen.getByRole('button', { name: /^Späť/ }));
    await screen.findByRole('listbox', { name: 'Úlohy agentov' });
    expect(selected()).toBe(PAPERCLIP_TITLE);
    fireEvent.click(screen.getByRole('button', { name: /^Dopredu/ }));
    await opened(PAPERCLIP_TITLE);
  });

  it('returns each run of the history to the list it was opened from', async () => {
    const { stub } = workStub(paperclipDetail(), other());
    await showList(stub);
    fireEvent.click(runRow(PAPERCLIP_TITLE));
    press('Enter');
    await opened(PAPERCLIP_TITLE);
    act(() => {
      selectFolder(NEXT);
    });
    await waitFor(() => {
      expect(rowTitled(OTHER_PAPERCLIP_TITLE)).toBeDefined();
    });
    fireEvent.click(rowTitled(OTHER_PAPERCLIP_TITLE) ?? document.body);
    fireEvent.click(await screen.findByRole('button', { name: 'Otvoriť' }));
    await opened(OTHER_PAPERCLIP_TITLE);

    fireEvent.click(screen.getByRole('button', { name: /^Späť/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Späť/ }));
    await opened(PAPERCLIP_TITLE);
    press('Escape');
    expect(useUiStore.getState().folder).toEqual(AGENTS);

    act(() => {
      openAgentWork(OTHER_PAPERCLIP_WORK);
    });
    await opened(OTHER_PAPERCLIP_TITLE);
    press('Escape');
    expect(useUiStore.getState().folder).toEqual(AGENTS);
  });

  it('switches to another waiting task with the keyboard and one Escape leaves both', async () => {
    const { stub } = workStub(paperclipDetail(), other());
    await showList(stub);
    fireEvent.click(runRow(PAPERCLIP_TITLE));
    press('Enter');
    await opened(PAPERCLIP_TITLE);

    const more = await screen.findByRole('region', { name: 'Ďalšie na teba čakajú' });
    fireEvent.click(within(more).getByRole('button', { name: /Výber priestorov/ }));
    await opened(OTHER_PAPERCLIP_TITLE);
    await untilWatching(stub, [OTHER_PAPERCLIP_WORK]);

    press('Escape');
    await screen.findByRole('listbox', { name: 'Úlohy agentov' });
    expect(selected()).toBe(OTHER_PAPERCLIP_TITLE);
  });

  it('names the place, takes the focus and shows the state of the run', async () => {
    const { stub } = workStub(hermesDetail({ place: 'ukazka' }));
    await showWork(stub, HERMES_WORK);
    expect(screen.getByRole('region', { name: 'Rozhovor' })).toBe(conversation());
    expect(conversation().contains(document.activeElement)).toBe(true);
    expect(within(conversation()).getByText('Profil ukazka')).toBeDefined();
    expect(document.querySelector('.cm-ws')?.textContent).toBe('HermesČaká na teba');
  });
});
