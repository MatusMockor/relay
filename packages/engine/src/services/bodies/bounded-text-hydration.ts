import type { RemoteBodyText } from '../../model/remote-mail';
import type { MailProvider } from '../../ports/mail-provider';
import type { HydratedBody, HydrationCandidate } from '../../ports/message-body-store';
import type { HistoryTarget } from '../sync/history/history-mailboxes';
import type { HydrationRead, HydrationSource } from './hydration-source';

const textBytes = (text: RemoteBodyText | null): number =>
  text?.kind === 'body' ? (text.textBody?.length ?? 0) + (text.htmlBody?.length ?? 0) : 0;

const bodyOf = (
  text: RemoteBodyText | null,
  candidate: HydrationCandidate,
): HydratedBody | null => {
  if (text?.kind !== 'body') {
    return null;
  }
  if (candidate.messageIdHeader !== null && text.messageIdHeader !== candidate.messageIdHeader) {
    return null;
  }
  return {
    textBody: text.textBody,
    htmlBody: text.htmlBody,
    snippet: candidate.snippet,
    attachments: candidate.attachments,
  };
};

export class BoundedTextHydration implements HydrationSource {
  constructor(private readonly maxBytes: number) {}

  estimate(): number {
    return 0;
  }

  async *read(
    provider: MailProvider,
    { mailbox, state }: HistoryTarget,
    candidates: readonly HydrationCandidate[],
  ): AsyncIterable<HydrationRead> {
    const status = await provider.status(mailbox.path);
    if (status.uidValidity !== state.uidValidity) {
      return;
    }
    for (const candidate of candidates) {
      const options = { maxBytes: this.maxBytes };
      const text = await provider.fetchBodyText(mailbox.path, candidate.uid, options);
      yield { candidate, bytes: textBytes(text), body: bodyOf(text, candidate) };
    }
  }
}
