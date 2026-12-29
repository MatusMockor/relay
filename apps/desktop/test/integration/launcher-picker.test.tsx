// @vitest-environment jsdom
import './support/node-abort-globals';
import { fakeProject, fakeProvider } from '@relay/agent-launch/testing';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resetStores } from '../../src/renderer/test/support/render-app';
import {
  choose,
  chosen,
  click,
  fieldOf,
  type LauncherFixture,
  openFromMail,
  openList,
  openMailMenu,
  optionsOf,
  press,
  startLauncherFixture,
} from './support/launcher-app';

const LAUNCH = 't3_thread_launch';
const PROJECTS = 't3_project_list';
const SAVE_DEFAULT = 'Nastaviť model ako predvolený';
const API = { path: '/work/shop/api', name: 'api' };
const WEB = { path: '/work/shop/web', name: 'web' };

let app: LauncherFixture;

const button = (dialog: HTMLElement, name: string): HTMLButtonElement =>
  within(dialog).getByRole<HTMLButtonElement>('button', { name });

const waitUntilStartable = (dialog: HTMLElement): Promise<void> =>
  waitFor(() => {
    expect(button(dialog, 'Spustiť').disabled).toBe(false);
  });

const pause = (milliseconds: number): Promise<void> =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, milliseconds));
  });

const openUnready = async (): Promise<HTMLElement> => {
  const menu = await openMailMenu('Obed v piatok?');
  click(within(menu).getByRole('menuitem', { name: 'Skontrolovať v kóde…' }));
  return screen.findByRole('dialog', { name: 'Skontrolovať v kóde' });
};

beforeEach(async () => {
  resetStores();
  app = await startLauncherFixture();
  app.t3.state.local.projects = [
    fakeProject({ id: 'scratch', title: 'Pokusy', workspaceRoot: '/home/me/.t3/scratch' }),
    fakeProject({
      id: 'shop',
      title: 'Obchod',
      workspaceRoot: '/work/shop',
      repositoryIdentity: null,
      trackedFolders: [API, WEB],
    }),
    fakeProject({ id: 'billing', title: 'Účtovníctvo', workspaceRoot: '/work/billing' }),
  ];
  app.t3.state.local.providers = [
    fakeProvider({
      providerInstanceId: 'one',
      driverKind: 'one',
      models: [
        { id: 'small', label: 'Malý' },
        { id: 'large', label: 'Veľký' },
      ],
    }),
    fakeProvider({
      providerInstanceId: 'two',
      driverKind: 'two',
      models: [{ id: 'other', label: 'Iný' }],
    }),
  ];
  await app.harness.signIn({ allowEdits: true });
});

afterEach(async () => {
  resetStores();
  await app.close();
});

describe('the project and its folder', () => {
  it('waits for a project and offers the scratch project last', async () => {
    await app.show();
    const dialog = await openFromMail();

    expect(chosen(dialog, 'Projekt')).toBe('Vyber projekt');
    expect(button(dialog, 'Spustiť').disabled).toBe(true);
    expect(optionsOf(dialog, 'Projekt').at(-1)).toBe('Bez projektu');
    expect(within(dialog).queryByRole('combobox', { name: 'Priečinok' })).toBeNull();
  });

  it('needs a folder for a fix in several repositories and starts in it', async () => {
    await app.show();
    const dialog = await openFromMail();
    choose(dialog, 'Projekt', 'Obchod');
    await waitUntilStartable(dialog);
    expect(chosen(dialog, 'Priečinok')).toBe('Celý projekt');
    expect(optionsOf(dialog, 'Priečinok')).toEqual(['Celý projekt', 'api', 'web']);

    choose(dialog, 'Čo spraviť', 'Opraviť vo vlastnej vetve');
    expect(button(dialog, 'Spustiť').disabled).toBe(true);
    expect(within(dialog).getByText(/viac repozitárov/)).toBeDefined();

    choose(dialog, 'Priečinok', 'web');
    await waitUntilStartable(dialog);
    click(button(dialog, 'Spustiť'));
    await within(dialog).findByText(/Vlákno beží/);
    expect(app.t3.threads).toHaveLength(1);
    expect(JSON.stringify(app.t3.callsTo(LAUNCH)[0])).toContain(WEB.path);
  });

  it('forgets a folder that disappeared instead of taking another one of that name', async () => {
    await app.show();
    const dialog = await openFromMail();
    choose(dialog, 'Projekt', 'Obchod');
    choose(dialog, 'Priečinok', 'web');
    for (const item of app.t3.state.local.projects.filter(({ id }) => id === 'shop')) {
      item.trackedFolders = [API, { path: '/work/shop/old/web', name: 'web' }];
    }

    click(button(dialog, 'Obnoviť projekty'));

    expect((await within(dialog).findByText(/Skontroluj: priečinok/)).textContent).toBeDefined();
    expect(chosen(dialog, 'Priečinok')).toBe('Vyber priečinok');
    expect(button(dialog, 'Spustiť').disabled).toBe(true);
  });

  it('opens the list also from the description and the arrow', async () => {
    await app.show();
    const dialog = await openFromMail();
    choose(dialog, 'Projekt', 'Obchod');

    click(within(dialog).getByText(/Priečinky: 2/));

    expect(within(dialog).getByRole('dialog', { name: 'Možnosti: Projekt' })).toBeDefined();
    expect(document.activeElement).toBe(fieldOf(dialog, 'Projekt'));
  });

  it('filters by typing and picks with the keyboard', async () => {
    await app.show();
    const dialog = await openFromMail();
    const list = openList(dialog, 'Projekt', 'uctov');
    expect(within(list).getAllByRole('option')).toHaveLength(1);

    press(fieldOf(dialog, 'Projekt'), 'Enter');

    expect(chosen(dialog, 'Projekt')).toBe('Účtovníctvo');
    const none = openList(dialog, 'Projekt', 'xyz');
    expect(within(none).getByText('Nič sa nenašlo')).toBeDefined();
    press(fieldOf(dialog, 'Projekt'), 'Escape');
    expect(chosen(dialog, 'Projekt')).toBe('Účtovníctvo');
    expect(screen.getByRole('dialog', { name: 'Skontrolovať v kóde' })).toBe(dialog);
  });
});

describe('the agent and its model', () => {
  it('offers only the models of the chosen agent', async () => {
    await app.show();
    const dialog = await openFromMail();
    expect(optionsOf(dialog, 'Model')).toEqual(['Malý', 'Veľký']);

    const agents = fieldOf(dialog, 'Agent');
    act(() => {
      fireEvent.change(agents, { target: { value: 'two' } });
    });

    expect(chosen(dialog, 'Model')).toBe('Iný');
    expect(optionsOf(dialog, 'Model')).toEqual(['Iný']);
  });

  it('saves a default model that the next dialog preselects', async () => {
    await app.show();
    const first = await openFromMail();
    choose(first, 'Model', 'Veľký');
    click(await within(first).findByRole('button', { name: SAVE_DEFAULT }));
    await waitFor(() => {
      expect(within(first).queryByRole('button', { name: SAVE_DEFAULT })).toBeNull();
    });
    expect(first.contains(document.activeElement)).toBe(true);
    click(button(first, 'Zrušiť'));

    const second = await openFromMail();

    expect(chosen(second, 'Model')).toMatch(/^Veľký/);
    expect(app.t3.callsTo(LAUNCH)).toHaveLength(0);
  });
});

describe('a cancelled dialog', () => {
  it.each(['Zrušiť', 'Escape'])('starts nothing after %s', async (way) => {
    await app.show();
    const dialog = await openFromMail();
    choose(dialog, 'Projekt', 'Obchod');
    await waitUntilStartable(dialog);

    if (way === 'Escape') {
      press(document.activeElement ?? dialog, 'Escape');
    }
    if (way === 'Zrušiť') {
      click(button(dialog, 'Zrušiť'));
    }

    expect(screen.queryByRole('dialog')).toBeNull();
    press(document.body, 'Enter');
    await pause(50);
    expect(app.t3.callsTo(LAUNCH)).toHaveLength(0);
  });

  it('starts nothing when the lists arrive only after it closed', async () => {
    app.t3.failNext(PROJECTS, { type: 'delay', milliseconds: 150 });
    await app.show();
    const dialog = await openUnready();
    act(() => {
      fireEvent.keyDown(dialog, { key: 'Enter', metaKey: true });
    });
    click(button(dialog, 'Zrušiť'));
    expect(screen.queryByRole('dialog')).toBeNull();

    await pause(300);

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(app.t3.callsTo(LAUNCH)).toHaveLength(0);
  });
});

describe('a missing project', () => {
  it('blocks another try of the failed lists while the projects reload', async () => {
    app.t3.failNext('orchestrator_capabilities', {
      type: 'tool-error',
      code: 'orchestration_error',
      message: 'Not available',
    });
    await app.show();
    const dialog = await openUnready();
    await within(dialog).findByRole('button', { name: 'Skúsiť znova' });
    app.t3.failNext(PROJECTS, { type: 'delay', milliseconds: 100 });

    click(button(dialog, 'Obnoviť projekty'));

    await within(dialog).findByRole('button', { name: 'Obnovujem…' });
    expect(button(dialog, 'Skúsiť znova').disabled).toBe(true);
    await within(dialog).findByRole('button', { name: 'Obnoviť projekty' });
    click(button(dialog, 'Skúsiť znova'));
    await waitFor(() => {
      expect(chosen(dialog, 'Model')).toBe('Malý');
    });
  });

  it('is added in T3 Code and appears after a reload that keeps the choice', async () => {
    await app.show();
    const dialog = await openFromMail();
    choose(dialog, 'Projekt', 'Obchod');
    choose(dialog, 'Priečinok', 'api');
    expect(within(dialog).queryByRole('button', { name: 'Pridať projekt…' })).toBeNull();
    expect(within(dialog).getByText(/pridaj ako projekt v T3 Code/)).toBeDefined();
    app.t3.state.local.projects.push(fakeProject({ id: 'new', title: 'Nový sklad' }));

    click(button(dialog, 'Obnoviť projekty'));

    await within(dialog).findByRole('button', { name: 'Obnovujem…' });
    await within(dialog).findByRole('button', { name: 'Obnoviť projekty' });
    expect(optionsOf(dialog, 'Projekt')).toContain('Nový sklad');
    expect(chosen(dialog, 'Projekt')).toBe('Obchod');
    expect(chosen(dialog, 'Priečinok')).toBe('api');
  });

  it('can be added right here when the access allows it', async () => {
    await app.harness.grantFullAccess();
    app.t3.state.local.folders = { '/work/sklad': [] };
    await app.show();
    const dialog = await openFromMail();
    click(button(dialog, 'Pridať projekt…'));
    const path = within(dialog).getByLabelText('Nový projekt');
    expect(document.activeElement).toBe(path);
    act(() => {
      fireEvent.change(path, { target: { value: '/work/chyba' } });
    });
    click(button(dialog, 'Pridať'));
    await within(dialog).findByRole('alert');

    act(() => {
      fireEvent.change(path, { target: { value: '/work/sklad' } });
    });
    click(button(dialog, 'Pridať'));

    await waitFor(() => {
      expect(chosen(dialog, 'Projekt')).toBe('sklad');
    });
    expect(within(dialog).queryByLabelText('Nový projekt')).toBeNull();
    expect(app.t3.callsTo(LAUNCH)).toHaveLength(0);
  });
});
