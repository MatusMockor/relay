import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { appVariantOf } from '../app-variant.ts';
import { type E2eServers, startE2eServers } from './support/e2e-servers.ts';
import { closeDevTools } from './support/devtools-cleanup.ts';
import { deliverBeforeRotation } from './support/fix-password-mails.ts';
import { createGreenMailUser, type GreenMailUser } from './support/greenmail-user.ts';
import { deliverInboxMails } from './support/inbox-mails.ts';
import { deliverLargeAttachmentMail, LARGE_ATTACHMENT_BYTES } from './support/large-mails.ts';
import { deliverSecondAccountMail } from './support/second-account-mails.ts';
import { deliverSeedMails } from './support/seed-mails.ts';
import {
  deliverQuestionMail,
  deliverSwipeMail,
  emptyRecipientMailbox,
} from './support/send-flow-mails.ts';
import { appendOldSearchMail, deliverTaskMail } from './support/tab-flow-mails.ts';

const FLOWS = [
  'fix-password',
  'add-account-starttls',
  'add-account-starttls-imap',
  'add-account-and-sync',
  'restart-persists',
  'inbox-folders',
  'thread-html',
  'attachment-open',
  'attachment-large',
  'swipe-actions',
  'reply-archive',
  'new-mail',
  'send-undo',
  'background-send',
  'interrupted-send',
  'tasks',
  'accounts',
  'search',
] as const;
type Flow = (typeof FLOWS)[number];
const FLOWS_DIR = join(dirname(fileURLToPath(import.meta.url)), 'flows');

interface E2eUsers {
  readonly shared: GreenMailUser;
  readonly fixPassword: GreenMailUser;
  readonly recipient: GreenMailUser;
  readonly second: GreenMailUser;
}

type BeforeFlow = (users: E2eUsers) => Promise<void>;

const emptyRecipient: BeforeFlow = ({ recipient }) => emptyRecipientMailbox(recipient);

const BEFORE_FLOW: Partial<Record<Flow, BeforeFlow>> = {
  'fix-password': ({ fixPassword }) => deliverBeforeRotation(fixPassword),
  'inbox-folders': ({ shared }) => deliverInboxMails(shared),
  'attachment-large': ({ shared }) => deliverLargeAttachmentMail(shared, LARGE_ATTACHMENT_BYTES),
  'swipe-actions': ({ shared }) => deliverSwipeMail(shared),
  'reply-archive': async (users) => {
    await emptyRecipient(users);
    await deliverQuestionMail(users.shared, users.recipient);
  },
  'new-mail': emptyRecipient,
  'send-undo': emptyRecipient,
  'background-send': emptyRecipient,
  'interrupted-send': emptyRecipient,
  tasks: ({ shared }) => deliverTaskMail(shared),
  accounts: ({ second }) => deliverSecondAccountMail(second),
  search: ({ shared }) => appendOldSearchMail(shared),
};

const DeviceSchema = z.string().trim().min(1).optional().catch(undefined);
const DevServerSchema = z.string().trim().min(1).catch('http://localhost:8081');
const ScreenshotDirSchema = z.string().trim().min(1).catch(join(tmpdir(), 'relay-e2e-screenshots'));

const outputDir = (flow: Flow): string => {
  const dir = join(ScreenshotDirSchema.parse(process.env.RELAY_E2E_SCREENSHOTS), flow);
  mkdirSync(dir, { recursive: true });
  return dir;
};

const deviceArgs = (): readonly string[] => {
  const device = DeviceSchema.parse(process.env.RELAY_E2E_DEVICE);
  return device === undefined ? [] : ['--device', device];
};

const flowEnv = (
  { shared, fixPassword, recipient, second }: E2eUsers,
  servers: E2eServers,
): readonly string[] =>
  Object.entries({
    EMAIL: shared.email,
    PASSWORD: shared.password,
    EMAIL2: recipient.email,
    FIX_EMAIL: fixPassword.email,
    FIX_PASSWORD: fixPassword.password,
    SECOND_EMAIL: second.email,
    SECOND_PASSWORD: second.password,
    DEV_SERVER: DevServerSchema.parse(process.env.RELAY_E2E_DEV_SERVER),
    WEB: servers.webUrl,
    NEW_PASSWORD: servers.newPassword,
  }).flatMap(([name, value]) => ['-e', `${name}=${value}`]);

const runFlow = async (flow: Flow, users: E2eUsers, servers: E2eServers): Promise<boolean> => {
  console.log(`\n[e2e] ${flow}`);
  await BEFORE_FLOW[flow]?.(users);
  const maestro = spawn(
    'maestro',
    [
      'test',
      ...deviceArgs(),
      '--test-output-dir',
      outputDir(flow),
      ...flowEnv(users, servers),
      join(FLOWS_DIR, `${flow}.yaml`),
    ],
    { stdio: 'inherit' },
  );
  return new Promise((resolve) => {
    maestro.on('error', () => {
      resolve(false);
    });
    maestro.on('exit', (code) => {
      resolve(code === 0);
    });
  });
};

const firstFailingFlow = async (
  users: E2eUsers,
  servers: E2eServers,
): Promise<string | undefined> => {
  for (const flow of FLOWS) {
    if (!(await runFlow(flow, users, servers))) {
      return flow;
    }
  }
  return undefined;
};

const closeOurDevTools = async (): Promise<void> => {
  const closed = await closeDevTools(DevServerSchema.parse(process.env.RELAY_E2E_DEV_SERVER));
  if (closed > 0) {
    console.log(`[e2e] closed ${String(closed)} React Native DevTools window(s)`);
  }
};

const runFlows = async (users: E2eUsers): Promise<number> => {
  await closeOurDevTools();
  const servers = await startE2eServers(users);
  try {
    await deliverSeedMails(users.shared);
    const failed = await firstFailingFlow(users, servers);
    if (failed !== undefined) {
      console.error(`[e2e] ${failed} failed`);
      return 1;
    }
    console.log(`[e2e] all ${String(FLOWS.length)} flows passed`);
    return 0;
  } finally {
    await servers.close();
    await closeOurDevTools();
  }
};

const withGreenMailUser = async (
  run: (user: GreenMailUser) => Promise<number>,
): Promise<number> => {
  const created = await createGreenMailUser();
  if (!created.ok) {
    console.error(`[e2e] ${created.reason}`);
    return 1;
  }
  try {
    return await run(created.user);
  } finally {
    await created.user.remove();
  }
};

const main = async (): Promise<number> => {
  if (appVariantOf(process.env.RELAY_APP_VARIANT) !== 'e2e') {
    console.error(
      '[e2e] Set RELAY_APP_VARIANT=e2e. Only the e2e app variant trusts the GreenMail certificate.',
    );
    return 1;
  }
  return withGreenMailUser((shared) =>
    withGreenMailUser((fixPassword) =>
      withGreenMailUser((recipient) =>
        withGreenMailUser((second) => runFlows({ shared, fixPassword, recipient, second })),
      ),
    ),
  );
};

process.exitCode = await main();
