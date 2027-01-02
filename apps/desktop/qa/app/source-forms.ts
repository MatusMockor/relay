import assert from 'node:assert/strict';
import type { Locator } from 'playwright';
import { type AgentWorld, LAUNCH_CODE } from '../agents/agent-world';
import { eventually } from '../greenmail/eventually';
import type { GuardClient } from '../guard/guard-client';

export type FieldValues = Readonly<Record<string, string>>;

export const T3_WEB = 'https://t3.example.test/';

const SIGN_IN_PATH = '/auth/native/authorize';

export const fillForm = async (
  panel: Locator,
  name: string,
  values: FieldValues,
  submit: string,
): Promise<void> => {
  const form = panel.getByRole('form', { name, exact: true });
  for (const [label, value] of Object.entries(values)) {
    await form.getByLabel(label).fill(value);
  }
  await form.getByRole('button', { name: submit, exact: true }).click();
};

export const submitTokens = (panel: Locator, userToken: string, appToken: string): Promise<void> =>
  fillForm(
    panel,
    'Pripojiť Slack',
    { 'Používateľský token': userToken, 'Token aplikácie': appToken },
    'Pripojiť',
  );

export const setUpT3 = async (panel: Locator, { t3 }: AgentWorld): Promise<void> => {
  await fillForm(
    panel,
    'Nastaviť T3 Code',
    {
      'Adresa MCP servera': t3.mcpUrl,
      'Adresa webu, kde sa otvárajú vlákna': T3_WEB,
      'Názov stroja (nepovinné)': 'Linux',
    },
    'Uložiť',
  );
  await panel.getByRole('form', { name: 'Prihlásiť T3 Code' }).waitFor();
};

export const signInT3 = async (panel: Locator, { t3 }: AgentWorld): Promise<void> => {
  await fillForm(panel, 'Prihlásiť T3 Code', { 'Párovací kód': t3.pairingCode }, 'Prihlásiť');
  await panel.getByRole('button', { name: 'Odhlásiť T3 Code' }).waitFor();
};

export const setUpHermes = async (panel: Locator, { hermes }: AgentWorld): Promise<void> => {
  await fillForm(
    panel,
    'Nastaviť Hermes',
    { Adresa: hermes.url, 'Poskytovateľ prihlásenia': 'sample' },
    'Uložiť',
  );
  await panel.getByRole('button', { name: 'Prihlásiť Hermes' }).waitFor();
};

export const signInHermes = async (panel: Locator, guard: GuardClient): Promise<void> => {
  const signIns = async (): Promise<string[]> =>
    (await guard.opened()).filter((url) => url.includes(SIGN_IN_PATH));
  const before = (await signIns()).length;
  await panel.getByRole('button', { name: 'Prihlásiť Hermes' }).click();
  const opened = await eventually(signIns, (urls) => urls.length > before);
  const authorize = new URL(opened.at(-1) ?? '');
  const callback = new URL(authorize.searchParams.get('redirect_uri') ?? '');
  callback.searchParams.set('code', 'code-1');
  callback.searchParams.set('state', authorize.searchParams.get('state') ?? '');
  assert.equal((await fetch(callback)).status, 200);
  await panel.getByRole('button', { name: 'Odhlásiť Hermes' }).waitFor();
};

export const setUpPaperclip = async (panel: Locator, { paperclip }: AgentWorld): Promise<void> => {
  await fillForm(panel, 'Nastaviť Paperclip', { 'Adresa Paperclipu': paperclip.url }, 'Uložiť');
  await panel.getByRole('button', { name: 'Upraviť Paperclip' }).waitFor();
};

export const movePaperclip = async (panel: Locator, url: string): Promise<void> => {
  const edit = panel.getByRole('button', { name: 'Upraviť Paperclip' });
  await edit.click();
  await fillForm(panel, 'Nastaviť Paperclip', { 'Adresa Paperclipu': url }, 'Uložiť');
  await edit.waitFor();
};

export const signInLauncher = async (panel: Locator, { launcher }: AgentWorld): Promise<void> => {
  const name = 'Prihlásenie do T3 Code';
  await fillForm(
    panel,
    name,
    { 'Adresa T3 servera': launcher.origin, 'Párovací kód': LAUNCH_CODE },
    'Prihlásiť',
  );
  await panel.getByRole('form', { name }).waitFor({ state: 'detached' });
};
