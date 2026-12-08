import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { z } from 'zod';

const DeviceSchema = z.string().trim().min(1).optional().catch(undefined);
const ScreenshotDirSchema = z.string().trim().min(1).catch(join(tmpdir(), 'relay-e2e-screenshots'));

const outputDir = (flow: string): string => {
  const dir = join(ScreenshotDirSchema.parse(process.env.RELAY_E2E_SCREENSHOTS), flow);
  mkdirSync(dir, { recursive: true });
  return dir;
};

const deviceArgs = (): readonly string[] => {
  const device = DeviceSchema.parse(process.env.RELAY_E2E_DEVICE);
  return device === undefined ? [] : ['--device', device];
};

export const envArgs = (env: Readonly<Record<string, string>>): readonly string[] =>
  Object.entries(env).flatMap(([name, value]) => ['-e', `${name}=${value}`]);

export const runMaestroFlow = (
  flow: string,
  file: string,
  env: readonly string[],
): Promise<boolean> => {
  const maestro = spawn(
    'maestro',
    ['test', ...deviceArgs(), '--test-output-dir', outputDir(flow), ...env, file],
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
