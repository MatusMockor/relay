import {
  type AgentRun,
  agentRunKeyOf,
  type AgentRunNeed,
  type AgentRunState,
  type AgentSourceKind,
} from '@relay/shared/domain';
import type { MailNotification } from '../new-mail-notifier';

const SOURCE_NAME: Readonly<Record<AgentSourceKind, string>> = {
  t3: 'T3 Code',
  hermes: 'Hermes',
  paperclip: 'Paperclip',
};

const NEED: Readonly<Record<AgentRunNeed['kind'], string>> = {
  review: 'Kontrola výsledku',
  approval: 'Schválenie',
  question: 'Otázka',
  confirmation: 'Potvrdenie',
  permission: 'Povolenie',
  other: 'Čaká na teba',
};

const STATE: Readonly<Record<AgentRunState, string>> = {
  needsMe: NEED.other,
  failed: 'Zlyhalo',
  done: 'Hotové',
  working: 'Pracuje',
};

const kindOf = ({ state, need }: AgentRun): string =>
  state === 'needsMe' && need !== null ? NEED[need.kind] : STATE[state];

const isFew = (count: number): boolean => count >= 2 && count <= 4;

const COUNTED: readonly (readonly [AgentRunState, (count: number) => string])[] = [
  ['needsMe', (count) => (isFew(count) ? 'čakajú na teba' : 'čaká na teba')],
  ['failed', (count) => (isFew(count) ? 'zlyhali' : 'zlyhalo')],
  ['done', () => 'hotové'],
];

const placeOf = ({ code, project, machine }: AgentRun): string =>
  [code, project ?? machine].filter((part) => part !== null).join(' · ');

const single = (run: AgentRun): MailNotification => ({
  title: `${SOURCE_NAME[run.source]} · ${kindOf(run)}`,
  body: placeOf(run),
  threadId: null,
  agentRun: { run: agentRunKeyOf(run), work: run.work },
  agentSources: [run.source],
});

const joined = (runs: readonly AgentRun[]): MailNotification => {
  const sources = [...new Set(runs.map((run) => run.source))];
  const [source, ...others] = sources;
  const counts = COUNTED.flatMap(([state, words]) => {
    const count = runs.filter((run) => run.state === state).length;
    return count === 0 ? [] : [`${String(count)} ${words(count)}`];
  });
  return {
    title: source === undefined || others.length > 0 ? 'Agenti' : SOURCE_NAME[source],
    body: counts.join(', '),
    threadId: null,
    agentRun: { run: null, work: null },
    agentSources: sources,
  };
};

export const agentNotification = (
  first: AgentRun,
  others: readonly AgentRun[],
): MailNotification => (others.length === 0 ? single(first) : joined([first, ...others]));
