import type { AgentRun } from '@relay/shared/domain';
import { eventKeyOf } from './work-reading';

export const withNewEvents = (run: AgentRun, heard: ReadonlySet<string>): AgentRun | null => {
  const all = run.events ?? [];
  const events = all.filter((event) => !heard.has(eventKeyOf(run.state, event)));
  if (events.length === 0) {
    return null;
  }
  return { ...run, events, need: all.length === 1 ? run.need : null };
};

export const joinedNews = (earlier: AgentRun | undefined, run: AgentRun): AgentRun => {
  if (earlier?.state !== run.state || !earlier.events?.length || !run.events?.length) {
    return run;
  }
  return { ...run, events: [...new Set([...earlier.events, ...run.events])], need: null };
};
