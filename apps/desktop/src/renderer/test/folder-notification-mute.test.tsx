// @vitest-environment jsdom
import type { MailClient } from '@relay/client';
import { createDemoMailClient, demoIds } from '@relay/client/demo';
import type { NotificationException } from '@relay/shared';
import { act, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setUi } from '../src/state/ui-store';
import { choose, group, menuLabels, rightClick } from './support/folder-menu';
import { settle } from './features-support';
import { gate } from './support/gate';
import { renderApp, resetStores } from './support/render-app';

const MARK_ALL = 'Označiť všetko ako prečítané';
const JIRA = demoIds.label('jira');

const jiraRule = (mode: NotificationException['mode']): NotificationException => ({
  id: `folder:${JIRA}`,
  target: { kind: 'folder', labelId: JIRA },
  mode,
});

const vip: NotificationException = {
  id: 'sender:sef@firma.sk',
  target: { kind: 'sender', email: 'sef@firma.sk' },
  mode: 'always',
};

describe('muting notifications from the folder menu', () => {
  let client: MailClient;

  beforeEach(() => {
    resetStores();
    setUi({ leftUser: true });
    client = createDemoMailClient({ aiStepMs: 0 });
  });
  afterEach(() => {
    resetStores();
  });

  const jiraRow = async () => {
    renderApp({ demo: () => client });
    const efabrica = await waitFor(() => group('eFabrica'));
    return within(efabrica).findByRole('button', { name: 'Jira' });
  };

  const exceptions = async () => (await client.getSettings()).notificationExceptions;

  it('offers mark all read and muting on a non-Gmail label', async () => {
    rightClick(await jiraRow());
    expect(menuLabels()).toEqual([MARK_ALL, 'Stlmiť notifikácie']);
  });

  it('mutes and unmutes a label', async () => {
    const jira = await jiraRow();
    rightClick(jira);
    await choose('Stlmiť notifikácie');
    await waitFor(async () => {
      expect(await exceptions()).toEqual([jiraRule('never')]);
    });

    rightClick(jira);
    expect(menuLabels()).toEqual([MARK_ALL, 'Zapnúť notifikácie']);
    await choose('Zapnúť notifikácie');
    await waitFor(async () => {
      expect(await exceptions()).toEqual([]);
    });
  });

  it('keeps a settings change that landed while the menu was open', async () => {
    const jira = await jiraRow();
    rightClick(jira);
    await act(async () => {
      await client.updateSettings({ notificationExceptions: [vip] });
    });
    await choose('Stlmiť notifikácie');

    await waitFor(async () => {
      expect(await exceptions()).toEqual([vip, jiraRule('never')]);
    });
  });

  it('offers muting over an always rule and replaces it with never', async () => {
    await client.updateSettings({ notificationExceptions: [jiraRule('always')] });
    const jira = await jiraRow();
    rightClick(jira);
    expect(menuLabels()).toEqual([MARK_ALL, 'Stlmiť notifikácie']);
    await choose('Stlmiť notifikácie');

    await waitFor(async () => {
      expect(await exceptions()).toEqual([jiraRule('never')]);
    });
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('disables muting while another notification change is saving', async () => {
    const base = client;
    const save = gate();
    client = {
      ...base,
      updateSettings: async (patch) => {
        await save.wait();
        return base.updateSettings(patch);
      },
    };
    const jira = await jiraRow();
    rightClick(jira);
    await choose('Stlmiť notifikácie');
    await settle();

    rightClick(jira);
    const item = within(screen.getByRole('menu')).getByRole('menuitem', {
      name: 'Ukladám notifikácie…',
    });
    expect(item.getAttribute('aria-disabled')).toBe('true');

    await act(async () => {
      save.open();
      await Promise.resolve();
    });
    await waitFor(async () => {
      expect(await exceptions()).toEqual([jiraRule('never')]);
    });
  });
});
