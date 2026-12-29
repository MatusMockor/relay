import { createInterface } from 'node:readline';
import type { Readable, Writable } from 'node:stream';

export interface SecretInput extends Readable {
  readonly isTTY?: boolean;
  setRawMode?(enabled: boolean): unknown;
}

const INTERRUPT = '\u0003';
const END_OF_INPUT = '\u0004';
const ERASE = new Set(['\u007f', '\b']);
const SUBMIT = new Set(['\r', '\n', END_OF_INPUT]);

export class SecretInputCancelledError extends Error {
  override readonly name = 'SecretInputCancelledError';
}

const readPipedLine = async (input: SecretInput): Promise<string> => {
  const lines = createInterface({ input, crlfDelay: Infinity });
  try {
    for await (const line of lines) {
      return line.trim();
    }
    return '';
  } finally {
    lines.close();
  }
};

const readHiddenLine = (input: SecretInput): Promise<string> =>
  new Promise((resolve, reject) => {
    const typed: string[] = [];
    const onData = (chunk: Buffer | string): void => {
      for (const character of chunk.toString()) {
        if (character === INTERRUPT) {
          input.off('data', onData);
          reject(new SecretInputCancelledError());
          return;
        }
        if (SUBMIT.has(character)) {
          input.off('data', onData);
          resolve(typed.join('').trim());
          return;
        }
        if (ERASE.has(character)) {
          typed.pop();
          continue;
        }
        typed.push(character);
      }
    };
    input.on('data', onData);
    input.resume();
  });

export const readSecret = async (
  input: SecretInput,
  output: Writable,
  prompt: string,
): Promise<string> => {
  if (input.isTTY !== true || input.setRawMode === undefined) {
    return readPipedLine(input);
  }
  input.setRawMode(true);
  output.write(prompt);
  try {
    return await readHiddenLine(input);
  } finally {
    input.setRawMode(false);
    input.pause();
    output.write('\n');
  }
};
