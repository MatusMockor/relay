import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import { invokeRelay } from '../app/relay-bridge';

export const DRAFT = {
  subject: 'Rozpísaná ponuka pre Žofiu',
  body: 'Ahoj Žofia,\n\nponuku pošlem zajtra. Ľubomír ešte dopĺňa ceny.',
} as const;

export const RULE_NAME = 'Faktúry označiť ako prečítané';

const DEVICE = { theme: 'paper', offlineWindow: '1y', panelWidths: { sidebar: 260, list: 470 } };

const USER = {
  notifications: 'digest',
  density: 'compact',
  ai: {
    defaultModel: { runner: 'codex', model: null, effort: 'high' },
    backgroundModel: { runner: 'claude', model: null, effort: 'low' },
    features: { oneLiners: false, summaries: false, replySuggestions: false, jiraTriage: false },
  },
};

const READS = {
  accounts: 'local.accounts.list',
  user: 'local.settings.get',
  device: 'settings.device.get',
  automations: 'local.automations.list',
  drafts: 'local.drafts.list',
} as const;

export type ProfileContent = Readonly<Record<string, unknown>>;

const ruleOf = (accountId: string) => ({
  accountId,
  name: RULE_NAME,
  enabled: true,
  order: 0,
  match: 'any',
  conditions: [{ type: 'subjectContains', value: 'faktúra' }],
  exceptions: [{ type: 'hasAttachment' }],
  ai: { runner: 'claude', model: null, effort: null, instructions: null },
  actions: [{ type: 'markRead' }],
});

const accountIdOf = async (page: Page): Promise<string> => {
  const [account] = (await invokeRelay(page, READS.accounts)) as { readonly id: string }[];
  assert.ok(account, 'the profile has an account');
  return account.id;
};

export const fillProfile = async (
  page: Page,
  features: Readonly<Record<string, boolean>>,
): Promise<void> => {
  const accountId = await accountIdOf(page);
  await invokeRelay(page, 'settings.device.set', { ...DEVICE, features });
  await invokeRelay(page, 'local.settings.update', USER);
  await invokeRelay(page, 'local.automations.replace', { automations: [ruleOf(accountId)] });
  await invokeRelay(page, 'local.drafts.create', {
    accountId,
    to: [{ name: 'Žofia Kováčová', email: 'zofia@relay.test' }],
    cc: [],
    bcc: [],
    ...DRAFT,
    inReplyToThreadId: null,
    inReplyToMessageId: null,
    attachments: [],
  });
};

export const readProfile = async (
  page: Page,
  sourceReads: Readonly<Record<string, string>>,
): Promise<ProfileContent> => {
  const content: Record<string, unknown> = {};
  for (const [name, channel] of Object.entries({ ...READS, ...sourceReads })) {
    content[name] = await invokeRelay(page, channel);
  }
  return content;
};
