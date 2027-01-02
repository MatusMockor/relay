import { dayDiff, hm } from '@relay/client';
import type { AgentRun } from '@relay/shared';
import { dayAndTime } from './run-time';
import { RUN_STATE, type StatusMeta } from './source-meta';

export type RunNeedKind =
  | 'review'
  | 'approval'
  | 'question'
  | 'confirmation'
  | 'permission'
  | 'other';

export interface RunNeed {
  readonly kind: RunNeedKind;
  readonly text: string | null;
  readonly expiresAt: string | null;
}

export interface RunQuiet {
  readonly since: string;
  readonly level: 'suspicious' | 'critical';
}

export type RunEnding = 'finished' | 'stopped' | 'cancelled' | 'interrupted' | 'idle';

const NEED: Readonly<Record<RunNeedKind, string>> = {
  review: 'Kontrola výsledku',
  approval: 'Schválenie',
  question: 'Otázka',
  confirmation: 'Návrh na rozhodnutie',
  permission: 'Povolenie pre príkaz',
  other: 'Čaká na odpoveď alebo schválenie',
};

const ENDING: Readonly<Record<RunEnding, StatusMeta>> = {
  finished: RUN_STATE.done,
  stopped: { tone: 'off', label: 'Zastavené' },
  cancelled: { tone: 'off', label: 'Zrušené' },
  interrupted: { tone: 'off', label: 'Prerušené' },
  idle: { tone: 'off', label: 'Bez práce' },
};

const MINUTE_MS = 60_000;
const HOUR_MINUTES = 60;
const DAY_MINUTES = 24 * HOUR_MINUTES;

export const runStatus = (
  state: AgentRun['state'],
  ending: RunEnding | null | undefined,
): StatusMeta => (state === 'done' ? ENDING[ending ?? 'finished'] : RUN_STATE[state]);

export const needWords = ({ kind, text }: Pick<RunNeed, 'kind' | 'text'>): string => {
  const said = text?.replace(/\s+/g, ' ').trim() ?? '';
  if (said === '') {
    return NEED[kind];
  }
  return kind === 'other' ? said : `${NEED[kind]}: ${said}`;
};

export const deadlineWords = (expiresAt: string | null, now: Date): string | null => {
  if (expiresAt === null) {
    return null;
  }
  const end = new Date(expiresAt);
  const moment = dayDiff(end, now) === 0 ? hm(end) : dayAndTime(expiresAt, now);
  return end.getTime() > now.getTime() ? `do ${moment}` : `platilo do ${moment}`;
};

const daysWords = (days: number): string => {
  if (days === 1) {
    return '1 deň';
  }
  return days < 5 ? `${String(days)} dni` : `${String(days)} dní`;
};

export const elapsedWords = (since: string, now: Date): string => {
  const minutes = Math.floor((now.getTime() - Date.parse(since)) / MINUTE_MS);
  if (minutes < 1) {
    return 'menej ako minútu';
  }
  if (minutes < HOUR_MINUTES) {
    return `${String(minutes)} min`;
  }
  return minutes < DAY_MINUTES
    ? `${String(Math.floor(minutes / HOUR_MINUTES))} h`
    : daysWords(Math.floor(minutes / DAY_MINUTES));
};

export const quietWords = ({ since }: Pick<RunQuiet, 'since'>, now: Date): string =>
  `Ticho ${elapsedWords(since, now)}`;

export const attemptWords = (attempt: number | null): string | null =>
  attempt === null || attempt <= 1 ? null : `Pokus ${String(attempt)}`;

const CAPITAL_WORD = /^\p{Lu}\p{Ll}*(?=[\s.,]|$)/u;

export const failureWords = (reason: string | null): string => {
  const said = reason?.replace(/\s+/g, ' ').trim().replace(/\.$/, '') ?? '';
  return said === ''
    ? RUN_STATE.failed.label
    : `${RUN_STATE.failed.label}: ${said.replace(CAPITAL_WORD, (word) => word.toLowerCase())}`;
};
