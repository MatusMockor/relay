import { PassThrough } from 'node:stream';
import { MemoryOutput } from '@relay/discord-bridge/testing';
import { describe, expect, it } from 'vitest';
import { type SecretInput, SecretInputCancelledError, readSecret } from '../src/cli/read-secret';

const PROMPT = 'Kód: ';

const terminal = (): { input: SecretInput; rawModes: boolean[] } => {
  const rawModes: boolean[] = [];
  const input = Object.assign(new PassThrough(), {
    isTTY: true,
    setRawMode: (enabled: boolean) => rawModes.push(enabled),
  });
  return { input, rawModes };
};

describe('readSecret', () => {
  it('reads the first line of a pipe without a prompt', async () => {
    const input = new PassThrough();
    const output = new MemoryOutput();
    input.end('  test-code \nrest\n');
    expect(await readSecret(input, output, PROMPT)).toBe('test-code');
    expect(output.text).toBe('');
  });

  it('returns an empty value for an empty pipe', async () => {
    const input = new PassThrough();
    input.end();
    expect(await readSecret(input, new MemoryOutput(), PROMPT)).toBe('');
  });

  it('never echoes what is typed into a terminal', async () => {
    const { input, rawModes } = terminal();
    const output = new MemoryOutput();
    const secret = readSecret(input, output, PROMPT);
    input.push('tesX\u007f');
    input.push('t-code\r');

    expect(await secret).toBe('test-code');
    expect(output.text).toBe(`${PROMPT}\n`);
    expect(rawModes).toEqual([true, false]);
  });

  it('reads one secret after another', async () => {
    const { input } = terminal();
    const first = readSecret(input, new MemoryOutput(), PROMPT);
    input.push('first\r');
    expect(await first).toBe('first');

    const second = readSecret(input, new MemoryOutput(), PROMPT);
    input.push('second\r');
    expect(await second).toBe('second');
  });

  it('restores the terminal after Ctrl+C', async () => {
    const { input, rawModes } = terminal();
    const secret = readSecret(input, new MemoryOutput(), PROMPT);
    input.push('tes\u0003');

    await expect(secret).rejects.toBeInstanceOf(SecretInputCancelledError);
    expect(rawModes).toEqual([true, false]);
  });
});
