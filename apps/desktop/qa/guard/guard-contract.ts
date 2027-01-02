export interface GuardRoute {
  readonly domain: string;
  readonly port: number;
}

export interface GuardConfig {
  readonly routes: readonly GuardRoute[];
  readonly discordPage: string;
}

export interface GuardMenu {
  readonly labels: readonly string[];
  choose(label: string): boolean;
  dismiss(): void;
}

export interface GuardNotice {
  readonly title: string;
  readonly body: string;
  click(): void;
}

export interface GuardState {
  readonly opened: string[];
  readonly blocked: string[];
  readonly discordRequests: string[];
  readonly notices: GuardNotice[];
  discordOnline: boolean;
  showMenus: boolean;
  menu: GuardMenu | null;
}

export type GuardedGlobal = typeof globalThis & { relayQa: GuardState };

export const GUARD_ENV = 'RELAY_QA_GUARD';
