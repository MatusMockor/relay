import type { AgentRun, AgentSourceKind } from '@relay/shared';
import { isOutdated } from './outdated-runs';
import {
  attemptWords,
  deadlineWords,
  elapsedWords,
  failureWords,
  needWords,
  quietWords,
  runStatus,
} from './run-words';
import { RUN_STATE } from './source-meta';

export interface RunNote {
  readonly text: string;
  readonly rest: readonly string[];
  readonly quiet: 'suspicious' | 'critical' | null;
}

const KNOWS_START: Readonly<Record<AgentSourceKind, boolean>> = {
  t3: false,
  hermes: false,
  paperclip: true,
};

const present = (parts: readonly (string | null)[]): string[] =>
  parts.filter((part) => part !== null && part !== '').map(String);

export const runReason = ({ detail, agent }: AgentRun): string | null => {
  if (detail === null || agent === null) {
    return detail;
  }
  if (detail === agent) {
    return null;
  }
  const named = `${agent} - `;
  return detail.startsWith(named) ? detail.slice(named.length) : detail;
};

const workingSince = ({ source, startedAt }: AgentRun, now: Date): string =>
  startedAt === null || !KNOWS_START[source]
    ? ''
    : `${RUN_STATE.working.label} ${elapsedWords(startedAt, now)}`;

const workingNote = (run: AgentRun, now: Date): RunNote => {
  if (isOutdated(run)) {
    return { text: '', rest: present([run.agent]), quiet: null };
  }
  const { quiet } = run;
  return {
    text: quiet === null ? workingSince(run, now) : quietWords(quiet, now),
    rest: present([attemptWords(run.attempt), runReason(run), run.agent]),
    quiet: quiet?.level ?? null,
  };
};

const waitingNote = (run: AgentRun, now: Date): RunNote => ({
  text: run.need === null ? (runReason(run) ?? '') : needWords(run.need),
  rest: present([deadlineWords(run.need?.expiresAt ?? null, now), run.agent]),
  quiet: null,
});

export const runNote = (run: AgentRun, now: Date): RunNote => {
  if (run.state === 'needsMe') {
    return waitingNote(run, now);
  }
  if (run.state === 'working') {
    return workingNote(run, now);
  }
  if (run.state === 'failed') {
    return { text: failureWords(runReason(run)), rest: present([run.agent]), quiet: null };
  }
  const { tone, label } = runStatus(run.state, run.ending);
  return { text: tone === 'ok' ? '' : label, rest: present([run.agent]), quiet: null };
};
