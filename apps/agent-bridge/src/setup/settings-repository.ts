export interface SetupDraft {
  readonly applicationId: string;
  readonly ownerId: string;
  readonly botToken: string;
}

export interface StoredSettings {
  readonly applicationId: string | null;
  readonly ownerId: string | null;
  readonly botToken: string | null;
}

export type PreviousValue =
  | { readonly state: 'missing' | 'invalid' }
  | { readonly state: 'valid'; readonly value: string };

export type SettingsChange =
  | { readonly kind: 'token' }
  | {
      readonly kind: 'value';
      readonly name: string;
      readonly before: PreviousValue;
      readonly after: string;
    };

export interface PreparedSettings {
  readonly replacesExisting: boolean;
  readonly changes: readonly SettingsChange[];
  readonly commit: () => Promise<void>;
}

export interface SettingsRepository {
  load(): Promise<StoredSettings | null>;
  prepare(draft: SetupDraft): Promise<PreparedSettings>;
}
