import type { SettingsChange, SettingsRepository, SetupDraft } from './settings-repository';

export type SaveOutcome =
  | { readonly status: 'saved' | 'unchanged' }
  | { readonly status: 'confirmation-required'; readonly changes: readonly SettingsChange[] };

export interface SettingsSaver {
  save(draft: SetupDraft, options: { replaceExisting: boolean }): Promise<SaveOutcome>;
}

export class SaveSettings implements SettingsSaver {
  constructor(private readonly repository: SettingsRepository) {}

  async save(
    draft: SetupDraft,
    { replaceExisting }: { replaceExisting: boolean },
  ): Promise<SaveOutcome> {
    const prepared = await this.repository.prepare(draft);
    if (prepared.changes.length === 0) {
      return { status: 'unchanged' };
    }
    if (prepared.replacesExisting && !replaceExisting) {
      return { status: 'confirmation-required', changes: prepared.changes };
    }
    await prepared.commit();
    return { status: 'saved' };
  }
}
