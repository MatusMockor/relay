import type { RawMessage } from '../../model/remote-mail';
import type { MailProvider } from '../../ports/mail-provider';
import type { HydratedBody, HydrationCandidate } from '../../ports/message-body-store';
import type { HistoryTarget } from '../sync/history/history-mailboxes';
import type { HydrationLimits } from './hydration-batches';
import type { HydrationParse } from './hydration-parse';
import { attachmentBytes, type HydrationRead, type HydrationSource } from './hydration-source';
import type { OfflineBodyOptions } from './offline-body-options';

export class FullSourceHydration implements HydrationSource {
  constructor(
    private readonly parse: HydrationParse,
    private readonly maxMessageBytes: number,
  ) {}

  limits(options: OfflineBodyOptions): HydrationLimits {
    return {
      batchSize: options.hydrateFetchBatch,
      batchBytes: options.hydrateBatchBytes,
      messageBytes: options.hydrateMaxMessageBytes,
      estimate: attachmentBytes,
    };
  }

  async *read(
    provider: MailProvider,
    { mailbox, state }: HistoryTarget,
    candidates: readonly HydrationCandidate[],
  ): AsyncIterable<HydrationRead> {
    const byUid = new Map(candidates.map((candidate) => [candidate.uid, candidate]));
    for await (const raw of provider.fetchUids(mailbox.path, state.uidValidity, [
      ...byUid.keys(),
    ])) {
      const candidate = byUid.get(raw.uid);
      if (candidate === undefined) {
        continue;
      }
      yield { candidate, bytes: raw.source.byteLength, body: await this.body(raw, candidate) };
    }
  }

  private body(raw: RawMessage, candidate: HydrationCandidate): Promise<HydratedBody | null> {
    if (raw.source.byteLength > this.maxMessageBytes) {
      return Promise.resolve(null);
    }
    return this.parse.parse(raw.source, candidate);
  }
}
