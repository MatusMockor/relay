import type {
  PreparedSettings,
  SettingsChange,
  SettingsRepository,
  SetupDraft,
  StoredSettings,
} from '@relay/discord-bridge';
import type { DiscordSettings, DiscordSettingsStore } from './discord-settings-store';

export type SettingsExtras = Pick<DiscordSettings, 'applicationName'> &
  Partial<Pick<DiscordSettings, 'replyStyle' | 'terminalDataDir'>>;

type Save = () => Promise<void>;

const saveDirectly = (save: Save): Promise<void> => save();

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
    private readonly extras: SettingsExtras,
    private readonly around: (save: Save) => Promise<void> = saveDirectly,
  ) {}

  async load(): Promise<StoredSettings | null> {
    return this.store.load();
  }

  async rename(): Promise<void> {
    const stored = await this.store.load();
    const { applicationName } = this.extras;
    if (stored !== null && stored.applicationName !== applicationName) {
      await this.store.save({ ...stored, applicationName });
    }
  }

  async prepare(draft: SetupDraft): Promise<PreparedSettings> {
    const stored = await this.store.load();
    const {
      applicationName,
      replyStyle = stored?.replyStyle ?? null,
      terminalDataDir = stored?.terminalDataDir ?? null,
    } = this.extras;
    const settings = { ...draft, applicationName, replyStyle, terminalDataDir };
    return {
      replacesExisting: stored !== null,
      changes: [
        ...valueChange('Aplikácia', stored?.applicationId ?? null, draft.applicationId),
        ...valueChange('Vlastník', stored?.ownerId ?? null, draft.ownerId),
        ...(stored?.botToken === draft.botToken ? [] : [{ kind: 'token' as const }]),
      ],
      commit: () => this.around(() => this.store.save(settings)),
    };
  }
}
