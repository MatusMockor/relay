import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadBotToken } from '../src/config/bot-token';
import { loadReplyStyles } from '../src/config/reply-styles';
import { temporaryDirectory } from './support/temporary-directory';

const TOKEN = 'test-bot-token';

const fileWith = async (content: string, mode = 0o600): Promise<string> => {
  const path = join(await temporaryDirectory(), 'content');
  await writeFile(path, content, { mode });
  return path;
};

describe('loadBotToken', () => {
  it('reads the token from the environment or from a file', async () => {
    expect(await loadBotToken({ DISCORD_BOT_TOKEN: TOKEN })).toBe(TOKEN);
    const path = await fileWith(`${TOKEN}\n`);
    expect(await loadBotToken({ DISCORD_BOT_TOKEN_FILE: path })).toBe(TOKEN);
  });

  it('refuses a file that other users can read', async () => {
    const path = await fileWith(TOKEN, 0o644);
    await expect(loadBotToken({ DISCORD_BOT_TOKEN_FILE: path })).rejects.toThrow('chmod 600');
  });

  it('names a missing file', async () => {
    const path = join(await temporaryDirectory(), 'missing');
    await expect(loadBotToken({ DISCORD_BOT_TOKEN_FILE: path })).rejects.toThrow('neexistuje');
  });

  it.each(['', '  \n', 'test-bot token'])('refuses the content %j', async (content) => {
    const path = await fileWith(content);
    await expect(loadBotToken({ DISCORD_BOT_TOKEN_FILE: path })).rejects.toThrow(
      /^(?!.*test-bot).*prázdny/,
    );
  });
});

describe('loadReplyStyles', () => {
  it('uses the defaults without a file', async () => {
    expect(await loadReplyStyles({})).toEqual({});
  });

  it('reads the Discord style', async () => {
    const path = await fileWith('Píš jednou vetou.\n', 0o644);
    expect(await loadReplyStyles({ AGENT_BRIDGE_STYLE_FILE: path })).toEqual({
      discord: 'Píš jednou vetou.',
    });
  });

  it.each(['  \n', 'x'.repeat(5_000)])('refuses an empty or too long style', async (content) => {
    const path = await fileWith(content);
    await expect(loadReplyStyles({ AGENT_BRIDGE_STYLE_FILE: path })).rejects.toThrow(
      'AGENT_BRIDGE_STYLE_FILE',
    );
  });

  it('names a missing file', async () => {
    const path = join(await temporaryDirectory(), 'missing');
    await expect(loadReplyStyles({ AGENT_BRIDGE_STYLE_FILE: path })).rejects.toThrow(path);
  });
});
