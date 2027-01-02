import { capitalize } from '@relay/client';
import type { AgentRun } from '@relay/shared';
import { isOutdated } from './outdated-runs';
import { runNote, runReason } from './run-note';
import { dayAndTime } from './run-time';
import { PROJECT_LABEL } from './source-meta';

export type RunFact = readonly [string, string];

const moment = (iso: string, now: Date): string => capitalize(dayAndTime(iso, now));

export const runStory = (run: AgentRun, now: Date): readonly string[] => {
  const { text } = runNote(run, now);
  const reason = run.state === 'failed' ? null : runReason(run);
  return [...new Set([text, reason ?? ''])].filter((part) => part !== '');
};

export const runFacts = (run: AgentRun, now: Date): readonly RunFact[] => {
  const expiresAt = run.need?.expiresAt ?? null;
  const attempt = run.attempt === null || run.attempt <= 1 ? null : String(run.attempt);
  const facts: readonly (readonly [string, string | null])[] = [
    ['Agent', run.agent],
    [PROJECT_LABEL[run.source], run.project],
    ['Stroj', run.machine],
    ['Platí do', expiresAt === null ? null : moment(expiresAt, now)],
    ['Pokus', isOutdated(run) ? null : attempt],
    ['Aktualizácia', moment(run.updatedAt, now)],
  ];
  return facts.flatMap(([label, value]) => (value === null ? [] : [[label, value] as const]));
};
