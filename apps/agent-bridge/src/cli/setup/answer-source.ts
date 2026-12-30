import { createInterface } from 'node:readline';
import type { Writable } from 'node:stream';
import { type SecretInput, SecretInputCancelledError, readSecret } from '../read-secret';

export interface AnswerSource {
  readonly maxAttempts: number;
  visible(prompt: string): Promise<string>;
  hidden(prompt: string): Promise<string>;
  close(): void;
}

const NO_ANSWER =
  'Vstup sa skončil bez odpovede. Spusti setup v termináli alebo pridaj prepínač --yes.';

class TerminalAnswers implements AnswerSource {
  readonly maxAttempts = 3;

  constructor(
    private readonly input: SecretInput,
    private readonly output: Writable,
  ) {}

  visible(prompt: string): Promise<string> {
    const { input, output } = this;
    const lines = createInterface({ input, output, terminal: true, historySize: 0 });
    return new Promise((resolve, reject) => {
      lines.on('SIGINT', () => {
        lines.close();
      });
      lines.on('close', () => {
        reject(new SecretInputCancelledError());
      });
      lines.question(prompt, (answer) => {
        resolve(answer.trim());
        lines.close();
      });
    });
  }

  hidden(prompt: string): Promise<string> {
    return readSecret(this.input, this.output, prompt);
  }

  close(): void {
    this.input.pause();
  }
}

class PipedAnswers implements AnswerSource {
  readonly maxAttempts = 1;
  private readonly lines;
  private readonly answers;

  constructor(
    input: SecretInput,
    private readonly output: Writable,
  ) {
    this.lines = createInterface({ input, crlfDelay: Infinity });
    this.answers = this.lines[Symbol.asyncIterator]();
  }

  async visible(prompt: string): Promise<string> {
    this.output.write(`${prompt}\n`);
    const next = await this.answers.next();
    if (next.done === true) {
      this.output.write(`${NO_ANSWER}\n`);
      throw new SecretInputCancelledError();
    }
    return next.value.trim();
  }

  hidden(prompt: string): Promise<string> {
    return this.visible(prompt);
  }

  close(): void {
    this.lines.close();
  }
}

export const openAnswers = (input: SecretInput, output: Writable): AnswerSource => {
  if (input.isTTY === true && input.setRawMode !== undefined) {
    return new TerminalAnswers(input, output);
  }
  return new PipedAnswers(input, output);
};
