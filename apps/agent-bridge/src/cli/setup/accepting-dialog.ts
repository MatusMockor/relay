import type { Dialog } from './dialog';

export class AcceptingDialog implements Dialog {
  readonly maxAttempts = 1;

  constructor(private readonly dialog: Dialog) {}

  tell(text: string): void {
    this.dialog.tell(text);
  }

  confirm(question: string): Promise<boolean> {
    this.tell(`${question} áno (--yes)`);
    return Promise.resolve(true);
  }

  ask(): Promise<string> {
    this.tell('S prepínačom --yes sa setup nepýta. Spusti ho bez neho.');
    return Promise.resolve('');
  }

  askSecret(question: string): Promise<string> {
    return this.dialog.askSecret(question);
  }
}
