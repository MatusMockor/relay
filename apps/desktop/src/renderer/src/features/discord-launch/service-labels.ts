import type { DiscordLaunchService, DiscordLaunchServiceState } from '@relay/shared';

const TIME = new Intl.DateTimeFormat('sk-SK', { dateStyle: 'medium', timeStyle: 'short' });

export const timeText = (value: string): string => TIME.format(new Date(value));

export const SERVICE_STATES: Readonly<Record<DiscordLaunchServiceState, string>> = {
  off: 'Vypnuté',
  stopping: 'Vypína sa',
  connecting: 'Pripája sa',
  running: 'Beží',
  'waiting-limit': 'Čaká na denný limit',
  'sign-in-required': 'Treba nové prihlásenie',
  error: 'Chyba',
};

const describeRetry = (retryAt: string | null): string =>
  retryAt === null
    ? 'Služba sa sama znova nespustí. Odstráň príčinu a skús to znova.'
    : `Ďalší pokus: ${timeText(retryAt)}.`;

const describeLimit = (waitsUntil: string | null): string => {
  const limit = 'Discord povolí iba obmedzený počet nových spojení za deň.';
  return waitsUntil === null ? limit : `${limit} Služba sa pripojí sama: ${timeText(waitsUntil)}.`;
};

export const serviceDescription = ({
  retryAt,
  state,
  waitsUntil,
}: DiscordLaunchService): string => {
  const texts: Readonly<Record<DiscordLaunchServiceState, string>> = {
    off: 'Príkazy v Discorde neodpovedajú.',
    stopping: 'Dokončuje sa rozbehnuté spustenie vlákna.',
    connecting: 'Služba sa pripája k Discordu.',
    running: 'Príkazy v Discorde odpovedajú.',
    'waiting-limit': describeLimit(waitsUntil),
    'sign-in-required': 'Prihlás sa nižšie do T3 Code, inak sa vlákna nedajú spustiť.',
    error: describeRetry(retryAt),
  };
  return texts[state];
};
