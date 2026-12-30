// @vitest-environment jsdom
import { demoChatIds } from '@relay/client/demo';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { selectFolder } from '../src/features/mail/navigation';
import { layoutOf } from '../src/features/shell/layout-model';
import { useRowReveal } from '../src/features/shell/use-row-reveal';
import {
  AGENTS,
  chatConversationFolder,
  DISCORD_HOME,
  type Folder,
  INBOX,
  NEXT,
  SOURCES,
} from '../src/state/folders';
import { setUi, useUiStore } from '../src/state/ui-store';
import { demoClient, press } from './features-support';
import { renderApp, resetStores } from './support/render-app';

const WIDTH = window.innerWidth;

const resizeTo = (width: number) => {
  act(() => {
    window.innerWidth = width;
    window.dispatchEvent(new Event('resize'));
  });
};

const panel = () => screen.queryByRole('complementary', { name: 'Pravý panel' });

const show = (folder: Folder) => {
  act(() => {
    selectFolder(folder);
  });
};

const start = async (width = 1440) => {
  resizeTo(width);
  renderApp({ demo: demoClient });
  await screen.findByRole('listbox', { name: 'Konverzácie' });
};

const isShown = (folder: Folder): boolean => {
  show(folder);
  return panel() !== null;
};

const reset = () => {
  window.innerWidth = WIDTH;
  resetStores();
};

describe('right panel of each kind of view', () => {
  beforeEach(reset);
  afterEach(reset);

  it('shows the preview above the calendar on Na rade', async () => {
    await start();
    show(NEXT);
    const side = within(panel() ?? document.body);
    const preview = side.getByRole('region', { name: 'Náhľad' });
    expect(within(preview).getByRole('region', { name: 'Kalendár' })).toBeDefined();
    expect(side.queryByRole('tablist')).toBeNull();
  });

  it('shows the run detail for agents and the three tabs for mail', async () => {
    await start();
    show(AGENTS);
    expect(
      within(panel() ?? document.body).getByRole('region', { name: 'Detail úlohy' }),
    ).toBeDefined();
    show(INBOX);
    expect(within(panel() ?? document.body).getAllByRole('tab')).toHaveLength(3);
  });

  it('starts closed for Slack, Discord and sources', async () => {
    await start();
    expect(isShown(chatConversationFolder(demoChatIds.general))).toBe(false);
    expect(isShown(DISCORD_HOME)).toBe(false);
    expect(isShown(SOURCES)).toBe(false);
  });

  it('opens AI over a Slack conversation without a contact tab', async () => {
    await start();
    show(chatConversationFolder(demoChatIds.general));
    fireEvent.click(screen.getByRole('button', { name: 'Spýtať sa AI' }));
    const tabs = within(panel() ?? document.body).getAllByRole('tab');
    expect(tabs.map((tab) => tab.textContent)).toEqual(['AI', 'Kalendár']);
  });

  it('remembers the choice for each kind of view and across a restart', async () => {
    await start();
    show(NEXT);
    press('i', {}, document.body);
    expect(panel()).toBeNull();
    expect(isShown(AGENTS)).toBe(true);
    expect(isShown(INBOX)).toBe(true);
    expect(isShown(NEXT)).toBe(false);

    const stored = window.localStorage.getItem('relay.layout');
    expect(stored).not.toBeNull();
    resetStores();
    window.localStorage.setItem('relay.layout', stored ?? '');
    await start();
    expect(isShown(NEXT)).toBe(false);
    expect(isShown(AGENTS)).toBe(true);
  });

  it('drops the panel at 728 px and still opens it on request', async () => {
    await start(728);
    show(NEXT);
    expect(panel()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Zobraziť pravý panel' }));
    expect(panel()).not.toBeNull();
    press('Escape', {}, document.body);
    expect(panel()).toBeNull();
    resizeTo(1440);
    expect(panel()).not.toBeNull();
  });

  it('does not reopen the panel at 728 px after a visit of another view', async () => {
    await start(728);
    show(NEXT);
    press('i', {}, document.body);
    expect(panel()).not.toBeNull();
    show(AGENTS);
    expect(panel()).toBeNull();
    show(NEXT);
    expect(panel()).toBeNull();
  });
});

function List({ narrow }: { readonly narrow: boolean }) {
  const state = useUiStore();
  const { rightPanel } = layoutOf(window.innerWidth, state);
  return (
    <main {...useRowReveal({ narrow, rightPanel })}>
      <button type="button">Iné</button>
      <div role="listbox" aria-label="Zoznam" tabIndex={0}>
        <div role="option" aria-selected={true}>
          Riadok
          <button type="button">Odkaz</button>
        </div>
      </div>
    </main>
  );
}

const detailShown = () => useUiStore.getState().rightNarrow === 'next';

const clickRow = () => {
  fireEvent.click(screen.getByRole('option', { name: /Riadok/ }));
};

const close = () => {
  act(() => {
    setUi({ rightNarrow: null });
  });
};

const pressEnter = () => press('Enter', {}, screen.getByRole('listbox', { name: 'Zoznam' }));

describe('detail of a row in a narrow window', () => {
  beforeEach(() => {
    reset();
    setUi({ folder: NEXT, nextKey: 'mail:1' });
    window.innerWidth = 728;
  });
  afterEach(reset);

  it('opens on every click of a row, also of the one already selected', () => {
    render(<List narrow />);
    clickRow();
    expect(detailShown()).toBe(true);
    close();
    clickRow();
    expect(detailShown()).toBe(true);
  });

  it('stays closed after a click on a button in the row or outside of it', () => {
    render(<List narrow />);
    fireEvent.click(screen.getByRole('button', { name: 'Iné' }));
    fireEvent.click(screen.getByRole('button', { name: 'Odkaz' }));
    expect(detailShown()).toBe(false);
  });

  it('opens on Enter first and leaves the next Enter to the list', () => {
    render(<List narrow />);
    expect(pressEnter()).toBe(false);
    expect(detailShown()).toBe(true);
    expect(pressEnter()).toBe(true);
    close();
    expect(pressEnter()).toBe(false);
    expect(detailShown()).toBe(true);
  });

  it('leaves O and a list of mail alone', () => {
    render(<List narrow />);
    expect(press('o', {}, document.body)).toBe(true);
    act(() => {
      setUi({ folder: INBOX });
    });
    expect(pressEnter()).toBe(true);
    expect(useUiStore.getState().rightNarrow).toBeNull();
  });

  it('leaves a wide window as it is', () => {
    window.innerWidth = 1440;
    render(<List narrow={false} />);
    clickRow();
    expect(pressEnter()).toBe(true);
    expect(useUiStore.getState()).toMatchObject({ rightNarrow: null, rightOpenIn: {} });
  });
});
