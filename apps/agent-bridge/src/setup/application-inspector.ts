export type ApplicationSetting =
  | 'user-install'
  | 'guild-install'
  | 'public-bot'
  | 'privileged-intents'
  | 'interactions-endpoint';

export interface SettingConcern {
  readonly setting: ApplicationSetting;
  readonly state: 'wrong' | 'unverified';
}

export type ApplicationOwner =
  | { readonly kind: 'user'; readonly id: string; readonly name: string }
  | { readonly kind: 'team'; readonly name: string }
  | { readonly kind: 'unknown' };

export interface InspectedApplication {
  readonly id: string;
  readonly name: string;
  readonly owner: ApplicationOwner;
  readonly concerns: readonly SettingConcern[];
}

export type InspectionFailure = 'invalid-token' | 'unreachable' | 'unexpected-response';

export type ApplicationInspection =
  | { readonly status: 'found'; readonly application: InspectedApplication }
  | { readonly status: InspectionFailure };

export interface ApplicationInspector {
  inspect(botToken: string): Promise<ApplicationInspection>;
}
