import assert from 'node:assert/strict';
import type { Locator, Page } from 'playwright';
import { closeSettings, openSettings } from '../app/settings';
import { openSidebarFolder } from '../app/sidebar';
import { takeThemed } from '../capture/themed-shots';
import { eventually } from '../greenmail/eventually';
import type { SourcesContext } from './sources-context';

const OVERVIEW = 'Prehľad agentov';

const fillForm = async (
  panel: Locator,
  name: string,
  values: Readonly<Record<string, string>>,
  submit: string,
): Promise<void> => {
  const form = panel.getByRole('form', { name, exact: true });
  for (const [label, value] of Object.entries(values)) {
    await form.getByLabel(label).fill(value);
  }
  await form.getByRole('button', { name: submit, exact: true }).click();
};

const sourceCard = (page: Page, source: string, status: string): Locator =>
  page.locator('.ag-view').getByRole('region', { name: source }).filter({ hasText: status });

const refreshUntil = async (page: Page, card: Locator): Promise<void> => {
  await page.locator('.ag-view').getByRole('button', { name: 'Obnoviť' }).click();
  await card.waitFor({ timeout: 40_000 });
};

const signInHermes = async ({ guard, page }: SourcesContext, panel: Locator): Promise<void> => {
  await panel.getByRole('button', { name: 'Prihlásiť Hermes' }).click();
  const opened = await eventually(
    () => guard.opened(),
    (urls) => urls.some((url) => url.includes('/auth/native/authorize')),
  );
  const authorize = new URL(opened.find((url) => url.includes('/auth/native/authorize')) ?? '');
  const callback = new URL(authorize.searchParams.get('redirect_uri') ?? '');
  callback.searchParams.set('code', 'code-1');
  callback.searchParams.set('state', authorize.searchParams.get('state') ?? '');
  assert.equal((await fetch(callback)).status, 200);
  await page.getByRole('button', { name: 'Odhlásiť Hermes' }).waitFor();
};

const showUnconfigured = async (context: SourcesContext): Promise<void> => {
  const { check, page } = context;
  await check.attempt('the overview without any source', async () => {
    await openSidebarFolder(page, OVERVIEW);
    for (const source of ['T3 Code', 'Hermes', 'Paperclip']) {
      await sourceCard(page, source, 'Nenastavené').waitFor();
    }
    await takeThemed(context, 'agents not configured');
  });
};

const showSignedOut = async (context: SourcesContext): Promise<void> => {
  const { agents, check, page } = context;
  await check.attempt('the overview of a configured source without a sign-in', async () => {
    const panel = await openSettings(page, 'agents');
    await fillForm(
      panel,
      'Nastaviť T3 Code',
      {
        'Adresa MCP servera': agents.t3.mcpUrl,
        'Adresa webu, kde sa otvárajú vlákna': 'https://t3.example.test/',
        'Názov stroja (nepovinné)': 'Linux',
      },
      'Uložiť',
    );
    await panel.getByRole('form', { name: 'Prihlásiť T3 Code' }).waitFor();
    await fillForm(
      panel,
      'Nastaviť Hermes',
      { Adresa: agents.hermes.url, 'Poskytovateľ prihlásenia': 'sample' },
      'Uložiť',
    );
    await panel.getByRole('button', { name: 'Prihlásiť Hermes' }).waitFor();
    await takeThemed(context, 'agents settings signed out');
    await closeSettings(page);
    await sourceCard(page, 'T3 Code', 'Treba sa prihlásiť').waitFor();
    await sourceCard(page, 'Hermes', 'Treba sa prihlásiť').waitFor();
    await takeThemed(context, 'agents sign-in needed');
  });
};

const connectSources = async (context: SourcesContext): Promise<void> => {
  const { agents, check, page } = context;
  await check.attempt('signing in to T3 Code and Hermes and adding Paperclip', async () => {
    const panel = await openSettings(page, 'agents');
    await fillForm(
      panel,
      'Prihlásiť T3 Code',
      { 'Párovací kód': agents.t3.pairingCode },
      'Prihlásiť',
    );
    await panel.getByRole('button', { name: 'Odhlásiť T3 Code' }).waitFor();
    await signInHermes(context, panel);
    await fillForm(
      panel,
      'Nastaviť Paperclip',
      { 'Adresa Paperclipu': agents.paperclip.url },
      'Uložiť',
    );
    await panel.getByRole('button', { name: 'Upraviť Paperclip' }).waitFor();
    await takeThemed(context, 'agents settings signed in');
    await closeSettings(page);
  });
  await check.attempt('the overview shows the runs of all three sources', async () => {
    for (const source of ['T3 Code', 'Hermes', 'Paperclip']) {
      await sourceCard(page, source, 'Pripojené').waitFor();
    }
    for (const title of ['Oprava exportu faktúr', 'Ranný prehľad správ', 'Úloha 1']) {
      await page.locator('.ag-row .subj', { hasText: title }).waitFor();
    }
    await takeThemed(context, 'agents connected');
  });
};

const loseSource = async (context: SourcesContext): Promise<void> => {
  const { agents, check, guard, page } = context;
  await check.attempt('a run opens its web page outside the app', async () => {
    await page.locator('.ag-row', { hasText: 'Oprava exportu faktúr' }).click();
    const opened = await eventually(
      () => guard.opened(),
      (urls) => urls.some((url) => url.startsWith('https://t3.example.test/')),
    );
    assert.ok(opened.some((url) => url.startsWith('https://t3.example.test/')));
  });
  await check.attempt('an unreachable source does not hide the others', async () => {
    agents.paperclip.status = 500;
    await refreshUntil(page, sourceCard(page, 'Paperclip', 'Nedostupné'));
    await sourceCard(page, 'T3 Code', 'Pripojené').waitFor();
    await page.locator('.ag-row .subj', { hasText: 'Oprava exportu faktúr' }).waitFor();
    await takeThemed(context, 'agents source offline');
    agents.paperclip.status = 200;
    await refreshUntil(page, sourceCard(page, 'Paperclip', 'Pripojené'));
  });
};

export const checkAgentOverview = async (context: SourcesContext): Promise<void> => {
  await showUnconfigured(context);
  await showSignedOut(context);
  await connectSources(context);
  await loseSource(context);
};
