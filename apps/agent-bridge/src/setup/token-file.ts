import { randomUUID } from 'node:crypto';
import { basename, dirname, join } from 'node:path';
import type { SetupPaths } from './setup-paths';

const CREATED_NAME = /^discord-token-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export const newTokenFile = ({ envFile }: SetupPaths): string =>
  join(dirname(envFile), `discord-token-${randomUUID()}`);

export const isCreatedTokenFile = ({ envFile }: SetupPaths, path: string): boolean =>
  dirname(path) === dirname(envFile) && CREATED_NAME.test(basename(path));
