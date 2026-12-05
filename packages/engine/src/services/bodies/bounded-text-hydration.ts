import type { RemoteBodyText } from '../../model/remote-mail';
import type { MailProvider } from '../../ports/mail-provider';
import type { HydratedBody, HydrationCandidate } from '../../ports/message-body-store';
import type { HistoryTarget } from '../sync/history/history-mailboxes';
import type { HydrationLimits } from './hydration-batches';
import type { HydrationParse } from './hydration-parse';
import type { HydrationRead, HydrationSource } from './hydration-source';

export class BoundedTextHydration implements HydrationSource {
  constructor(
    private readonly parse: HydrationParse,
    private readonly maxBytes: number,
  ) {}

  limits(): HydrationLimits {
    return {
      batchSize: 1,
      batchBytes: Number.POSITIVE_INFINITY,
      messageBytes: Number.POSITIVE_INFINITY,
      estimate: () => this.maxBytes,
    };
  }

  async *read(
    provider: MailProvider,
    { mailbox, state }: HistoryTarget,
    candidates: readonly HydrationCandidate[],
  ): AsyncIterable<HydrationRead> {
    const options = { uidValidity: state.uidValidity, maxBytes: this.maxBytes };
    for (const candidate of candidates) {
      const text = await provider.fetchBodyText(mailbox.path, candidate.uid, options);
      yield { candidate, bytes: text?.bytes ?? 0, body: await this.body(text, candidate) };
    }
  }

  private body(
    text: RemoteBodyText | null,
    candidate: HydrationCandidate,
  ): Promise<HydratedBody | null> {
    if (text?.kind === 'source') {
      return this.parse.parse(text.source, candidate);
    }
    if (text?.kind === 'parts' && text.complete) {
      return this.parse.parseText(text.source, candidate);
    }
    return Promise.resolve(null);
  }
}
