import { chmod, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ConfigurationError } from '../src/config/configuration-error';
import { loadEnvironment } from '../src/config/env-file';
import { temporaryDirectory } from './support/temporary-directory';

const envFile = async (lines: readonly string[]): Promise<string> => {
  const path = join(await temporaryDirectory(), 'env');
  await writeFile(path, lines.join('\n'), { mode: 0o600 });
  return path;
};

describe('loadEnvironment', () => {
  it('takes only supported variables from the file and lets the process win', async () => {
    const path = await envFile([
      '# nastavenie',
      'DISCORD_OWNER_ID="1"',
      'T3_MCP_URL=http://127.0.0.1:1/mcp',
      'NODE_OPTIONS=--require=/tmp/x.js',
      'NODE_TLS_REJECT_UNAUTHORIZED=0',
      'PATH=/tmp',
      'AGENT_BRIDGE_ENV_FILE=/tmp/other',
    ]);
    const env = { AGENT_BRIDGE_ENV_FILE: path, T3_MCP_URL: 'http://127.0.0.1:2/mcp' };

    expect(await loadEnvironment(env)).toEqual({ ...env, DISCORD_OWNER_ID: '1' });
  });

  it('changes nothing without a file', async () => {
    const env = { DISCORD_OWNER_ID: '1' };
    expect(await loadEnvironment(env)).toEqual(env);
  });

  it('refuses a relative path and a file open to others', async () => {
    await expect(loadEnvironment({ AGENT_BRIDGE_ENV_FILE: 'env' })).rejects.toThrow(
      ConfigurationError,
    );
    const path = await envFile(['DISCORD_OWNER_ID=1']);
    await chmod(path, 0o644);
    await expect(loadEnvironment({ AGENT_BRIDGE_ENV_FILE: path })).rejects.toThrow('chmod 600');
  });
});
