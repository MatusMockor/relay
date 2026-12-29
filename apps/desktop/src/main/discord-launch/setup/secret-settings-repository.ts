import type {
  PreparedSettings,
  SettingsChange,
  SettingsRepository,
  SetupDraft,
  StoredSettings,
} from '@relay/discord-bridge';
import type { DiscordSettingsStore } from './discord-settings-store';
import type { SettingsWriter } from './settings-writer';

const valueChange = (name: string, before: string | null, after: string): SettingsChange[] => {
  if (before === after) {
    return [];
  }
  return [
    {
      kind: 'value',
      name,
      before: before === null ? { state: 'missing' } : { state: 'valid', value: before },
      after,
    },
  ];
};

export class SecretSettingsRepository implements SettingsRepository {
  constructor(
    private readonly store: DiscordSettingsStore,
    private readonly applicationName: string,
    private readonly writer: SettingsWriter,
  ) {}

  async load(): Promise<StoredSettings | null> {
    return this.store.load();
  }

  async rename(): Promise<void> {
    const stored = await this.store.load();
    const { applicationName } = this;
    if (stored !== null && stored.applicationName !== applicationName) {
      await this.store.save({ ...stored, applicationName });
    }
  }

  async prepare(draft: SetupDraft): Promise<PreparedSettings> {
    const stored = await this.store.load();
    const { applicationName, writer } = this;
    return {
      replacesExisting: stored !== null,
      changes: [
        ...valueChange('Aplikácia', stored?.applicationId ?? null, draft.applicationId),
        ...valueChange('Vlastník', stored?.ownerId ?? null, draft.ownerId),
        ...(stored?.botToken === draft.botToken ? [] : [{ kind: 'token' as const }]),
      ],
      commit: () => writer.write({ ...draft, applicationName }, stored),
    };
  }
}
