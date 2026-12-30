import type { EventEmitter } from 'node:events';
import type {
  PreviousValue,
  SaveOutcome,
  SettingsChange,
  SettingsSaver,
  SetupDraft,
} from '@relay/discord-bridge';
import { SecretInputCancelledError } from '../read-secret';
import type { Dialog } from './dialog';
import { interruptible, uninterrupted } from './interruption';

export interface StoreSettingsOptions {
  readonly dialog: Dialog;
  readonly saver: SettingsSaver;
  readonly signals: EventEmitter;
}

export interface StoreResult {
  readonly isStored: boolean;
  readonly wasInterrupted: boolean;
}

interface SaveAttempt {
  readonly result: SaveOutcome;
  readonly wasInterrupted: boolean;
}

const PREVIOUS: Readonly<Record<'missing' | 'invalid', string>> = {
  missing: 'nenastavené',
  invalid: 'neplatná hodnota',
};

const describePrevious = (previous: PreviousValue): string =>
  previous.state === 'valid' ? previous.value : PREVIOUS[previous.state];

const describeChange = (change: SettingsChange): string => {
  if (change.kind === 'token') {
    return '  - token bota: nový';
  }
  return `  - ${change.name}: ${describePrevious(change.before)} -> ${change.after}`;
};

const MESSAGES: Readonly<Record<'saved' | 'unchanged', string>> = {
  saved: 'Nastavenie je uložené.',
  unchanged: 'Nastavenie je už správne, nič sa nezmenilo.',
};

export class StoreSettings {
  constructor(private readonly options: StoreSettingsOptions) {}

  async store(draft: SetupDraft): Promise<StoreResult> {
    const { dialog } = this.options;
    let attempt = await this.save(draft);
    let isReplacing = false;
    while (attempt.result.status === 'confirmation-required') {
      const { changes } = attempt.result;
      if (attempt.wasInterrupted) {
        throw new SecretInputCancelledError();
      }
      if (!(await this.confirm(changes))) {
        return { isStored: false, wasInterrupted: false };
      }
      isReplacing = true;
      attempt = await this.save(draft, changes);
    }
    dialog.tell(MESSAGES[attempt.result.status]);
    if (isReplacing) {
      dialog.tell('Ak služba beží, reštartuj ju.');
    }
    return { isStored: true, wasInterrupted: attempt.wasInterrupted };
  }

  private confirm(changes: readonly SettingsChange[]): Promise<boolean> {
    const { dialog, signals } = this.options;
    dialog.tell(['Zmeny v existujúcom nastavení:', ...changes.map(describeChange)].join('\n'));
    return interruptible(signals, () => dialog.confirm('Prepísať existujúce nastavenie?', false));
  }

  private save(draft: SetupDraft, confirmed?: readonly SettingsChange[]): Promise<SaveAttempt> {
    const { saver, signals } = this.options;
    return uninterrupted(signals, () => saver.save(draft, confirmed));
  }
}
