// @vitest-environment jsdom
import './support/node-abort-globals';
import { type FakeProject, fakeProject } from '@relay/agent-launch/testing';
import { waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resetStores } from '../../src/renderer/test/support/render-app';
import {
  choose,
  chosen,
  click,
  type LauncherFixture,
  openFromMail,
  startLauncherFixture,
} from './support/launcher-app';

const LAUNCH = 't3_thread_launch';
const RELOAD = 'Obnoviť projekty';
const CHECK_FOLDER = /Skontroluj: priečinok\./;

const shop = (root: string, places: readonly string[]): FakeProject =>
  fakeProject({
    id: `shop:${root}`,
    title: 'Obchod',
    workspaceRoot: root,
    repositoryIdentity: null,
    trackedFolders: places.map((place) => ({
      path: `${root}/${place}`,
      name: place.split('/').at(-1) ?? place,
    })),
  });

let app: LauncherFixture;

const button = (dialog: HTMLElement, name: string): HTMLButtonElement =>
  within(dialog).getByRole<HTMLButtonElement>('button', { name });

const isStartBlocked = (dialog: HTMLElement): boolean => button(dialog, 'Spustiť').disabled;

const reload = async (dialog: HTMLElement): Promise<void> => {
  click(button(dialog, RELOAD));
  await within(dialog).findByRole('button', { name: 'Obnovujem…' });
  await within(dialog).findByRole('button', { name: RELOAD });
};

const openWith = async (folder: string): Promise<HTMLElement> => {
  await app.show();
  const dialog = await openFromMail();
  choose(dialog, 'Projekt', 'Obchod');
  choose(dialog, 'Priečinok', folder);
  return dialog;
};

const moveToMac = async (dialog: HTMLElement, project: string): Promise<void> => {
  choose(dialog, 'Kde', 'Mac');
  await waitFor(() => {
    expect(chosen(dialog, 'Kde')).toBe('Mac');
    expect(chosen(dialog, 'Projekt')).toBe(project);
  });
};

const linkMac = (projects: FakeProject[]): void => {
  app.t3.linkMachine({ environmentId: 'env-mac', label: 'Mac', projects });
};

beforeEach(async () => {
  resetStores();
  app = await startLauncherFixture();
  app.t3.state.local.projects = [shop('/work/shop', ['client/api', 'web'])];
  await app.harness.signIn({ allowEdits: true });
});

afterEach(async () => {
  resetStores();
  await app.close();
});

describe('a folder that cannot be kept', () => {
  it('blocks the start after a reload until the owner picks again', async () => {
    const dialog = await openWith('web');
    app.t3.state.local.projects = [shop('/work/shop', ['client/api', 'old/web'])];

    await reload(dialog);

    for (const _round of ['first', 'second']) {
      expect(within(dialog).getByText(CHECK_FOLDER)).toBeDefined();
      expect(chosen(dialog, 'Priečinok')).toBe('Vyber priečinok');
      expect(isStartBlocked(dialog)).toBe(true);
      await reload(dialog);
    }

    choose(dialog, 'Priečinok', 'Celý projekt');
    await waitFor(() => {
      expect(isStartBlocked(dialog)).toBe(false);
    });
    expect(within(dialog).queryByText(CHECK_FOLDER)).toBeNull();
  });

  it('blocks the start also when the project has no folders any more', async () => {
    const dialog = await openWith('web');
    app.t3.state.local.projects = [shop('/work/shop', [])];

    await reload(dialog);

    expect(isStartBlocked(dialog)).toBe(true);
    choose(dialog, 'Priečinok', 'Celý projekt');
    await waitFor(() => {
      expect(isStartBlocked(dialog)).toBe(false);
    });
  });

  it('is not replaced by a folder of the same name on another machine', async () => {
    linkMac([shop('/Users/me/shop', ['internal/api', 'web'])]);
    const dialog = await openWith('api');

    await moveToMac(dialog, 'Obchod');

    expect(within(dialog).getByText(CHECK_FOLDER)).toBeDefined();
    expect(chosen(dialog, 'Priečinok')).toBe('Vyber priečinok');
    expect(isStartBlocked(dialog)).toBe(true);
    expect(app.t3.callsTo(LAUNCH)).toHaveLength(0);
  });
});

describe('another machine', () => {
  it('keeps the folder at the same place of the project', async () => {
    linkMac([shop('/Users/me/shop', ['client/api', 'internal/api'])]);
    const dialog = await openWith('api');

    await moveToMac(dialog, 'Obchod');

    expect(chosen(dialog, 'Priečinok')).toBe('api');
    await waitFor(() => {
      expect(isStartBlocked(dialog)).toBe(false);
    });
    click(button(dialog, 'Spustiť'));
    await within(dialog).findByText(/Vlákno beží/);
    expect(JSON.stringify(app.t3.callsTo(LAUNCH)[0])).toContain('/Users/me/shop/client/api');
  });

  it('does not guess between two projects of the same name', async () => {
    linkMac([shop('/Users/me/shop', ['web']), shop('/Users/me/old/shop', ['web'])]);
    const dialog = await openWith('web');

    await moveToMac(dialog, 'Vyber projekt');

    expect(await within(dialog).findByText(/Skontroluj: projekt/)).toBeDefined();
    expect(isStartBlocked(dialog)).toBe(true);
  });
});
