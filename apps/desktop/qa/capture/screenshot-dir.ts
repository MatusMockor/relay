import { mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { readQaEnv } from '../config/qa-env';
import { qaPaths } from '../config/qa-paths';

export const freshScenarioDir = async (scenario: string): Promise<string> => {
  const { QA_SCREENSHOT_SET: set, QA_SCREENSHOT_ROOT: root } = readQaEnv();
  const dir = join(root ?? qaPaths.screenshotRoot, ...(set === undefined ? [] : [set]), scenario);
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  return dir;
};
