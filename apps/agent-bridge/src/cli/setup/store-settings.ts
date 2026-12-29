import type { EventEmitter } from 'node:events';
import type { SaveOutcome, SettingsChange, SettingsSaver, SetupDraft } from '../../setup';
import { SecretInputCancelledError } from '../read-secret';
import type { Dialog } from './dialog';
import { interruptible, uninterrupted } from './interruption';

export interface StoreSettingsOptions {
  readonly dialog: Dialog;
  readonly saver: SettingsSaver;
  readonly signals: EventEmitter;
}

const describeChange = (change: SettingsChange): string => {
  if (change.kind === 'token') {
    return '  - token bota: nový';
  }
  return `  - ${change.name}: ${change.before ?? 'nenastavené'} -> ${change.after}`;
};

const MESSAGES: Readonly<Record<'saved' | 'unchanged', string>> = {
  saved: 'Nastavenie je uložené.',
  unchanged: 'Nastavenie je už správne, nič sa nezmenilo.',
};

export class StoreSettings {
  constructor(private readonly options: StoreSettingsOptions) {}

  async store(draft: SetupDraft): Promise<{ isStored: boolean; wasInterrupted: boolean }> {
    const { dialog, signals } = this.options;
    const first = await this.save(draft, false);
    if (first.result.status !== 'confirmation-required') {
      dialog.tell(MESSAGES[first.result.status]);
      return { isStored: true, wasInterrupted: first.wasInterrupted };
    }
    if (first.wasInterrupted) {
      throw new SecretInputCancelledError();
    }
    const { changes } = first.result;
    dialog.tell(['Zmeny v existujúcom nastavení:', ...changes.map(describeChange)].join('\n'));
    const isConfirmed = await interruptible(signals, () =>
      dialog.confirm('Prepísať existujúce nastavenie?', false),
    );
    if (!isConfirmed) {
      return { isStored: false, wasInterrupted: false };
    }
    const { wasInterrupted } = await this.save(draft, true);
    dialog.tell(`${MESSAGES.saved} Ak služba beží, reštartuj ju.`);
    return { isStored: true, wasInterrupted };
  }

  private save(
    draft: SetupDraft,
    replaceExisting: boolean,
  ): Promise<{ result: SaveOutcome; wasInterrupted: boolean }> {
    const { saver, signals } = this.options;
    return uninterrupted(signals, () => saver.save(draft, { replaceExisting }));
  }
}
