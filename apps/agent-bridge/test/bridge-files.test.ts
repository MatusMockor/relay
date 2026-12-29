import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { DEFAULT_PROMPT_STYLE } from '@relay/agent-launch';
import { describe, expect, it } from 'vitest';
import { loadBotToken } from '../src/config/bot-token';
import { loadPromptStyle } from '../src/config/prompt-style';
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

describe('loadPromptStyle', () => {
  it('uses the defaults without a file', async () => {
    expect(await loadPromptStyle({})).toEqual(DEFAULT_PROMPT_STYLE);
  });

  it('replaces only the Discord style', async () => {
    const path = await fileWith('Píš jednou vetou.\n', 0o644);
    expect(await loadPromptStyle({ AGENT_BRIDGE_STYLE_FILE: path })).toEqual({
      ...DEFAULT_PROMPT_STYLE,
      discord: 'Píš jednou vetou.',
    });
  });

  it.each(['  \n', 'x'.repeat(5_000)])('refuses an empty or too long style', async (content) => {
    const path = await fileWith(content);
    await expect(loadPromptStyle({ AGENT_BRIDGE_STYLE_FILE: path })).rejects.toThrow(
      'AGENT_BRIDGE_STYLE_FILE',
    );
  });

  it('names a missing file', async () => {
    const path = join(await temporaryDirectory(), 'missing');
    await expect(loadPromptStyle({ AGENT_BRIDGE_STYLE_FILE: path })).rejects.toThrow(path);
  });
});
