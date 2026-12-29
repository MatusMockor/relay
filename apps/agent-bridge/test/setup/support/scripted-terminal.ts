import { PassThrough } from 'node:stream';
import { stripVTControlCharacters } from 'node:util';
import { MemoryOutput } from '@relay/discord-bridge/testing';
import { expect, vi } from 'vitest';

export const CTRL_C = '\u0003';

export class ScriptedTerminal {
  readonly input = Object.assign(new PassThrough(), {
    isTTY: true,
    setRawMode: (enabled: boolean) => {
      this.isRaw = enabled;
    },
  });
  readonly output = new MemoryOutput();
  isRaw = false;
  private seen = 0;

  get text(): string {
    return stripVTControlCharacters(this.output.text);
  }

  async waitFor(prompt: string): Promise<void> {
    await vi.waitFor(
      () => {
        expect(this.output.text.slice(this.seen)).toContain(prompt);
      },
      { timeout: 5_000, interval: 5 },
    );
    this.seen = this.output.text.indexOf(prompt, this.seen) + prompt.length;
  }

  async type(prompt: string, keys: string): Promise<void> {
    await this.waitFor(prompt);
    this.input.write(keys);
  }

  async answer(...replies: readonly (readonly [prompt: string, reply: string])[]): Promise<void> {
    for (const [prompt, reply] of replies) {
      await this.type(prompt, `${reply}\r`);
    }
  }
}
