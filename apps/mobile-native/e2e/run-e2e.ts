import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startStartTlsServer } from '@relay/react-native-node/testing';
import { z } from 'zod';
import { appVariantOf } from '../app-variant.ts';
import { createGreenMailUser, type GreenMailUser } from './support/greenmail-user.ts';
import { deliverSeedMails } from './support/seed-mails.ts';

const FLOWS = ['add-account-starttls', 'add-account-and-sync', 'restart-persists'] as const;
const STARTTLS_SMTP_PORT = 3587;
const FLOWS_DIR = join(dirname(fileURLToPath(import.meta.url)), 'flows');

const DeviceSchema = z.string().trim().min(1).optional().catch(undefined);
const DevServerSchema = z.string().trim().min(1).catch('http://localhost:8081');

const deviceArgs = (): readonly string[] => {
  const device = DeviceSchema.parse(process.env.RELAY_E2E_DEVICE);
  return device === undefined ? [] : ['--device', device];
};

const runFlow = (flow: string, user: GreenMailUser): Promise<boolean> => {
  console.log(`\n[e2e] ${flow}`);
  const maestro = spawn(
    'maestro',
    [
      'test',
      ...deviceArgs(),
      '-e',
      `EMAIL=${user.email}`,
      '-e',
      `PASSWORD=${user.password}`,
      '-e',
      `DEV_SERVER=${DevServerSchema.parse(process.env.RELAY_E2E_DEV_SERVER)}`,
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

const firstFailingFlow = async (user: GreenMailUser): Promise<string | undefined> => {
  for (const flow of FLOWS) {
    if (!(await runFlow(flow, user))) {
      return flow;
    }
  }
  return undefined;
};

const runFlows = async (user: GreenMailUser): Promise<number> => {
  const server = await startStartTlsServer({ protocol: 'smtp', port: STARTTLS_SMTP_PORT });
  try {
    await deliverSeedMails(user);
    const failed = await firstFailingFlow(user);
    if (failed !== undefined) {
      console.error(`[e2e] ${failed} failed`);
      return 1;
    }
    console.log(`[e2e] all ${String(FLOWS.length)} flows passed`);
    return 0;
  } finally {
    await server.close();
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
