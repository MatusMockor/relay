import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { appVariantOf } from '../app-variant.ts';
import { type E2eServers, PASSWORD_GATE_PORT, startE2eServers } from './support/e2e-servers.ts';
import { createGreenMailUser, type GreenMailUser } from './support/greenmail-user.ts';
import { deliverInboxMails } from './support/inbox-mails.ts';
import { deliverSeedMails } from './support/seed-mails.ts';

const FLOWS = [
  'add-account-starttls',
  'add-account-and-sync',
  'restart-persists',
  'inbox-folders',
  'thread-html',
  'attachment-open',
  'fix-password',
] as const;
type Flow = (typeof FLOWS)[number];
const FLOWS_DIR = join(dirname(fileURLToPath(import.meta.url)), 'flows');

const BEFORE_FLOW: Partial<Record<Flow, (user: GreenMailUser) => Promise<void>>> = {
  'inbox-folders': deliverInboxMails,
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

const flowEnv = (user: GreenMailUser, servers: E2eServers): readonly string[] =>
  Object.entries({
    EMAIL: user.email,
    PASSWORD: user.password,
    DEV_SERVER: DevServerSchema.parse(process.env.RELAY_E2E_DEV_SERVER),
    WEB: servers.webUrl,
    GATE_PORT: String(PASSWORD_GATE_PORT),
    NEW_PASSWORD: servers.newPassword,
  }).flatMap(([name, value]) => ['-e', `${name}=${value}`]);

const runFlow = async (flow: Flow, user: GreenMailUser, servers: E2eServers): Promise<boolean> => {
  console.log(`\n[e2e] ${flow}`);
  await BEFORE_FLOW[flow]?.(user);
  const maestro = spawn(
    'maestro',
    [
      'test',
      ...deviceArgs(),
      '--test-output-dir',
      outputDir(flow),
      ...flowEnv(user, servers),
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
  user: GreenMailUser,
  servers: E2eServers,
): Promise<string | undefined> => {
  for (const flow of FLOWS) {
    if (!(await runFlow(flow, user, servers))) {
      return flow;
    }
  }
  return undefined;
};

const runFlows = async (user: GreenMailUser): Promise<number> => {
  const servers = await startE2eServers(user);
  try {
    await deliverSeedMails(user);
    const failed = await firstFailingFlow(user, servers);
    if (failed !== undefined) {
      console.error(`[e2e] ${failed} failed`);
      return 1;
    }
    console.log(`[e2e] all ${String(FLOWS.length)} flows passed`);
    return 0;
  } finally {
    await servers.close();
  }
};

const main = async (): Promise<number> => {
  if (appVariantOf(process.env.RELAY_APP_VARIANT) !== 'e2e') {
    console.error(
      '[e2e] Set RELAY_APP_VARIANT=e2e. Only the e2e app variant trusts the GreenMail certificate.',
    );
    return 1;
  }
  const created = await createGreenMailUser();
  if (!created.ok) {
    console.error(`[e2e] ${created.reason}`);
    return 1;
  }
  try {
    return await runFlows(created.user);
  } finally {
    await created.user.remove();
  }
};

process.exitCode = await main();
