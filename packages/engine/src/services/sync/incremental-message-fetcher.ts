import type { MailboxSyncState } from '../../model/sync-state';
import type { MailboxPass } from './mailbox-synchronizer';
import type { MessageFetchSteps } from './message-fetch-steps';
import { fetchedUid, type RemoteMessageSource } from './remote-message-source';
import type { RetryPass } from './retry-pass';
import type { SyncContext } from './sync-context';
import type { SyncOptions } from './sync-options';

export interface IncrementalMessageFetcherDeps {
  readonly steps: MessageFetchSteps;
  readonly options: SyncOptions;
  readonly source: RemoteMessageSource;
  readonly retries: RetryPass;
}

export class IncrementalMessageFetcher {
  constructor(private readonly deps: IncrementalMessageFetcherDeps) {}

  async fetch(
    context: SyncContext,
    pass: MailboxPass,
    state: MailboxSyncState,
    holdCalendar: boolean,
  ): Promise<void> {
    const { steps, options, source } = this.deps;
    if (options.sourceLimit !== null) {
      await this.deps.retries.run(context, pass, holdCalendar);
    }
    const cursor = {
      uidValidity: state.uidValidity,
      lastUid: state.lastUid,
      highestModseq: state.highestModseq,
    };
    const expected = Math.max(0, pass.status.uidNext - 1 - state.lastUid);
    const mark = { highestModseq: state.highestModseq, initialWindow: null };
    const mode = { publish: true, live: true, holdCalendar };
    const failures = steps.failures(context, pass);
    let lastUid = state.lastUid;
    let processed = 0;
    for await (const item of source.since(context.provider, pass.mailbox.path, cursor)) {
      processed += 1;
      if (await steps.ingestFetched(context, pass, item, mode, failures)) {
        lastUid = Math.max(lastUid, fetchedUid(item));
      }
      if (processed % options.batchSize === 0) {
        await steps.checkpoint(context, pass, { ...mark, lastUid });
        await steps.progress(context, pass, processed, expected);
      }
    }
    await failures.finish();
    await steps.checkpoint(context, pass, { ...mark, lastUid });
    await steps.progress(context, pass, processed, Math.max(expected, processed));
  }
}
