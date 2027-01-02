import type {
  DiscordCheck,
  DiscordShortcut,
  LaunchAction,
  LauncherFailureReason,
} from '@relay/shared';
import type { StatusTone } from '@relay/ui';
import type { DiscordCheckState, JoinedDiscordCheck } from './discord-check-state';

export interface DiscordCheckStatus {
  readonly tone: StatusTone;
  readonly label: string;
}

const CHECK_STATUS: Readonly<Record<DiscordCheckState, DiscordCheckStatus>> = {
  working: { tone: 'busy', label: 'Pracuje' },
  needsMe: { tone: 'warn', label: 'Čaká na teba' },
  failed: { tone: 'bad', label: 'Zlyhalo' },
  done: { tone: 'ok', label: 'Hotové' },
  unknown: { tone: 'off', label: 'Stav nezistený' },
};

export const OUTDATED_LABEL = 'Staršie údaje';

const ACTION: Readonly<Record<LaunchAction, string | null>> = {
  check: null,
  propose: 'Návrh opravy',
  fix: 'Oprava vo vlastnej vetve',
};

const FAILURE: Readonly<Record<LauncherFailureReason, string>> = {
  'sign-in-required': 'Služba nebola prihlásená do T3 Code.',
  'machine-offline': 'Vybraný stroj bol offline.',
  'machine-expired': 'Prepojenie s vybraným strojom vypršalo.',
  'project-missing': 'Projekt sa na vybranom stroji nenašiel.',
  'folder-missing': 'Priečinok sa vo vybranom projekte nenašiel.',
  'folder-required': 'Projekt má viac repozitárov a chýbal výber priečinka.',
  'agent-unavailable': 'Vybraný agent alebo model nebol dostupný.',
  'access-denied': 'Prihlásenie do T3 Code nemalo oprávnenie na túto akciu.',
  uncertain: 'Nepodarilo sa potvrdiť, či vlákno vzniklo. Pozri sa do T3 Code.',
  unavailable: 'Vlákno sa nepodarilo spustiť.',
};

const channelOf = ({ channelName }: DiscordCheck): string | null =>
  channelName === null ? null : `#${channelName}`;

const placeOf = (check: DiscordCheck, shortcuts: readonly DiscordShortcut[]): string | null => {
  const onServer = shortcuts.filter(({ serverId }) => serverId === check.serverId);
  const channel = onServer.find(({ channelId }) => channelId === check.channelId);
  if (channel !== undefined) {
    return channel.label;
  }
  const server = onServer.find(({ channelId }) => channelId === null)?.label ?? null;
  return [server, channelOf(check)].filter((part) => part !== null).join(' ') || null;
};

export const checkStatus = ({ outdated, state }: JoinedDiscordCheck): DiscordCheckStatus =>
  outdated ? { ...CHECK_STATUS[state], tone: 'off' } : CHECK_STATUS[state];

export const checkTitle = ({ check, run }: JoinedDiscordCheck): string =>
  check.excerpt ?? run?.title ?? `Správa z ${channelOf(check) ?? 'Discordu'}`;

export const checkMeta = (
  { check, run }: JoinedDiscordCheck,
  shortcuts: readonly DiscordShortcut[],
): string =>
  [
    placeOf(check, shortcuts),
    ACTION[check.action],
    check.project ?? run?.project ?? null,
    check.model,
  ]
    .filter((part) => part !== null)
    .join(' · ');

export const checkFailure = ({ check, state }: JoinedDiscordCheck): string | null => {
  const { outcome } = check;
  if (outcome.status === 'started' || state !== 'failed') {
    return null;
  }
  const text = FAILURE[outcome.reason];
  return outcome.reason === 'unavailable' && outcome.detail !== ''
    ? `${text} ${outcome.detail}`
    : text;
};

export const checkUrl = ({ check, run }: JoinedDiscordCheck): string | null => {
  if (check.outcome.status === 'failed') {
    return null;
  }
  return run?.url ?? check.outcome.url;
};
