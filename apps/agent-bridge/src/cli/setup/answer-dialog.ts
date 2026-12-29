import type { Writable } from 'node:stream';
import { printLine } from '../cli-context';
import type { AnswerSource } from './answer-source';
import type { Dialog } from './dialog';

const YES = new Set(['a', 'á', 'ano', 'áno', 'y', 'yes']);
const NO = new Set(['n', 'nie', 'no']);

const readChoice = (answer: string, suggested: boolean): boolean | null => {
  const choice = answer.toLowerCase();
  if (choice === '') {
    return suggested;
  }
  if (YES.has(choice)) {
    return true;
  }
  return NO.has(choice) ? false : null;
};

export class AnswerDialog implements Dialog {
  readonly maxAttempts: number;

  constructor(
    private readonly answers: AnswerSource,
    private readonly output: Writable,
  ) {
    this.maxAttempts = answers.maxAttempts;
  }

  tell(text: string): void {
    printLine(this.output, text);
  }

  async confirm(question: string, suggested: boolean): Promise<boolean> {
    const prompt = `${question} [${suggested ? 'Á/n' : 'á/N'}] `;
    for (let attempt = 0; attempt < this.maxAttempts; attempt += 1) {
      const choice = readChoice(await this.answers.visible(prompt), suggested);
      if (choice !== null) {
        return choice;
      }
      this.tell('Odpovedz "a" (áno) alebo "n" (nie).');
    }
    return false;
  }

  ask(question: string): Promise<string> {
    return this.answers.visible(question);
  }

  askSecret(question: string): Promise<string> {
    return this.answers.hidden(question);
  }
}
