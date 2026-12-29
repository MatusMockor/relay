import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { openBridgeDatabase, SqliteDefaultModelRepository } from '@relay/discord-bridge';
import { APPLICATION_ID, OWNER_ID } from '@relay/discord-bridge/testing';
import { DISCORD_TOKEN } from './discord-service';
import type { TempDir } from './temp-dir';

export const TERMINAL_MODEL = {
  instanceId: 'agent-1',
  driverKind: 'codex',
  model: 'model-1',
};

export interface TerminalFiles {
  readonly configDir: string;
  readonly dataDir: string;
}

export const createTerminalSetup = async (
  dir: TempDir,
  mcpUrl: string,
  data = 'home/bridge-data',
): Promise<TerminalFiles> => {
  const configDir = dir.file('home/.config/agent-bridge');
  const dataDir = dir.file(data);
  await mkdir(configDir, { recursive: true, mode: 0o700 });
  const tokenFile = join(configDir, 'discord-token');
  await writeFile(tokenFile, `${DISCORD_TOKEN}\n`, { mode: 0o600 });
  const lines = [
    `DISCORD_APPLICATION_ID=${APPLICATION_ID}`,
    `DISCORD_OWNER_ID=${OWNER_ID}`,
    `DISCORD_BOT_TOKEN_FILE=${tokenFile}`,
    `AGENT_BRIDGE_DATA_DIR=${dataDir}`,
    `T3_MCP_URL=${mcpUrl}`,
  ];
  await writeFile(join(configDir, 'env'), `${lines.join('\n')}\n`, { mode: 0o600 });
  const database = await openBridgeDatabase(dataDir);
  await new SqliteDefaultModelRepository(database.db).save(TERMINAL_MODEL);
  database.close();
  return { configDir, dataDir };
};

export const originalsOf = async ({
  configDir,
  dataDir,
}: TerminalFiles): Promise<Record<string, string>> => {
  const files = [
    join(configDir, 'env'),
    join(configDir, 'discord-token'),
    ...(await readdir(dataDir))
      .filter((name) => name.startsWith('agent-bridge.sqlite'))
      .map((name) => join(dataDir, name)),
  ];
  return Object.fromEntries(
    await Promise.all(files.map(async (path) => [path, await readFile(path, 'base64')] as const)),
  );
};
