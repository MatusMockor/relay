import { AgentSourceError } from '../core/agent-source-error';
import type { PaperclipClient } from './paperclip-client';
import { LIVE_STATUSES, type PaperclipFinishedRun } from './paperclip-schemas';

const READS_AT_ONCE = 10;

export interface RunLookup {
  readonly id: string;
  readonly run: PaperclipFinishedRun | null;
  readonly isOpen: boolean;
}

export const isOpenStatus = (status: string): boolean =>
  LIVE_STATUSES.has(status) || status === 'scheduled_retry';

const lookUp = async (client: PaperclipClient, id: string): Promise<RunLookup> => {
  try {
    const run = await client.run(id);
    return { id, run, isOpen: run !== null && isOpenStatus(run.status) };
  } catch (error) {
    if (error instanceof AgentSourceError) {
      return { id, run: null, isOpen: error.status === 'offline' };
    }
    throw error;
  }
};

export const lookUpRuns = async (
  client: PaperclipClient,
  ids: readonly string[],
): Promise<RunLookup[]> => {
  const lookups: RunLookup[] = [];
  for (let start = 0; start < ids.length; start += READS_AT_ONCE) {
    const batch = ids.slice(start, start + READS_AT_ONCE);
    lookups.push(...(await Promise.all(batch.map((id) => lookUp(client, id)))));
  }
  return lookups;
};
