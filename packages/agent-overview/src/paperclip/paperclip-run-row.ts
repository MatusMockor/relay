import { type AgentRun, NO_RUN_FACTS } from '@relay/shared/domain';
import { eventListOf, runEventOf } from '../core/run-event';
import { titleOf } from '../core/text';
import { toIso } from '../core/timestamp';
import type { PaperclipActivity, PaperclipRunContext } from './paperclip-activity';
import { codeOf } from './paperclip-code';
import { endedAt, endingOf } from './paperclip-endings';
import { liveFactsOf } from './paperclip-live-facts';
import type { PaperclipFinishedRun, PaperclipLiveRun } from './paperclip-schemas';
import { webLink } from './paperclip-web-link';
import { paperclipWorkOf } from './paperclip-work-ref';

const NOTES: Readonly<Record<string, string>> = {
  timed_out: 'Vypršal čas',
  scheduled_retry: 'Čaká na ďalší pokus',
};
const BLOCKED = 'Úloha je zablokovaná.';

const baseRow = (
  run: { readonly id: string; readonly agentId: string; readonly issueId?: string | null },
  { company, agentNames, issues }: PaperclipActivity,
  { webUrl }: PaperclipRunContext,
): Omit<AgentRun, 'state' | 'detail' | 'updatedAt'> => {
  const issue = issues.find(({ id }) => id === run.issueId);
  return {
    ...NO_RUN_FACTS,
    source: 'paperclip',
    id: `${company.id}/run/${run.id}`,
    title: titleOf(issue?.title, run.issueId ? 'Úloha bez názvu' : 'Beh bez úlohy'),
    code: codeOf(issue?.identifier),
    project: company.name,
    machine: null,
    url: webLink(
      company.issuePrefix ? `/${company.issuePrefix}/agents/${run.agentId}/runs/${run.id}` : null,
      webUrl,
    ),
    work: paperclipWorkOf(company.id, run.issueId),
    agent: agentNames.get(run.agentId) ?? null,
  };
};

export const toLiveRun = (
  run: PaperclipLiveRun,
  activity: PaperclipActivity,
  context: PaperclipRunContext,
): AgentRun => {
  const row = baseRow(run, activity, context);
  return {
    ...row,
    ...liveFactsOf(run),
    agent: run.agentName ?? row.agent,
    updatedAt: toIso(run.lastEventAt ?? run.lastOutputAt ?? run.startedAt ?? run.createdAt),
  };
};

const noteOf = (run: PaperclipFinishedRun): string | null =>
  NOTES[run.status] ?? (run.status === 'failed' ? run.error : null);

export interface FinishedRowOptions {
  readonly state: AgentRun['state'];
  readonly issueStatus: string | null | undefined;
}

export const toFinishedRun = (
  run: PaperclipFinishedRun,
  { state, issueStatus }: FinishedRowOptions,
  activity: PaperclipActivity,
  context: PaperclipRunContext,
): AgentRun => {
  const row = {
    ...baseRow(run, activity, context),
    state,
    updatedAt: toIso(endedAt(run)),
    startedAt: run.startedAt ? toIso(run.startedAt) : null,
  };
  if (state === 'needsMe') {
    return {
      ...row,
      events: [],
      detail: BLOCKED,
      need: { kind: 'other', text: BLOCKED, expiresAt: null },
    };
  }
  if (state === 'done') {
    return { ...row, detail: null, ending: endingOf(issueStatus, run.status) };
  }
  return {
    ...row,
    detail: noteOf(run),
    events: state === 'failed' ? eventListOf(runEventOf('run', run.id)) : null,
  };
};
