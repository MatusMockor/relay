// @vitest-environment jsdom
import { demoChatIds } from '@relay/client/demo';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { selectFolder } from '../src/features/mail/navigation';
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
});

function Rows({ narrow }: { readonly narrow: boolean }) {
  return (
    <main {...useRowReveal(narrow)}>
      <button
        type="button"
        onClick={() => {
          setUi({ nextKey: 'mail:1' });
        }}
      >
        Riadok
      </button>
      <button type="button">Iné</button>
    </main>
  );
}

describe('detail of a row in a narrow window', () => {
  beforeEach(() => {
    reset();
    setUi({ folder: NEXT });
  });
  afterEach(reset);

  it('opens when a row is picked and not on another click', () => {
    window.innerWidth = 728;
    render(<Rows narrow />);
    fireEvent.click(screen.getByRole('button', { name: 'Iné' }));
    expect(useUiStore.getState().rightNarrow).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Riadok' }));
    expect(useUiStore.getState().rightNarrow).toBe('next');
  });

  it('leaves a wide window as it is', () => {
    window.innerWidth = 1440;
    render(<Rows narrow={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Riadok' }));
    expect(useUiStore.getState()).toMatchObject({ rightNarrow: null, rightOpenIn: {} });
  });
});
