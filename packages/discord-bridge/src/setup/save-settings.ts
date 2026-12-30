import { isDeepStrictEqual } from 'node:util';
import type { SettingsChange, SettingsRepository, SetupDraft } from './settings-repository';

export type SaveOutcome =
  | { readonly status: 'saved' | 'unchanged' }
  | { readonly status: 'confirmation-required'; readonly changes: readonly SettingsChange[] };

export interface SettingsSaver {
  save(draft: SetupDraft, confirmed?: readonly SettingsChange[]): Promise<SaveOutcome>;
}

export class SaveSettings implements SettingsSaver {
  constructor(private readonly repository: SettingsRepository) {}

  async save(draft: SetupDraft, confirmed?: readonly SettingsChange[]): Promise<SaveOutcome> {
    const { changes, replacesExisting, commit } = await this.repository.prepare(draft);
    if (changes.length === 0) {
      return { status: 'unchanged' };
    }
    if (replacesExisting && !isDeepStrictEqual(changes, confirmed)) {
      return { status: 'confirmation-required', changes };
    }
    await commit();
    return { status: 'saved' };
  }
}
