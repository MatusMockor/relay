import type { MailProvider } from '../../ports/mail-provider';
import type { HydratedBody, HydrationCandidate } from '../../ports/message-body-store';
import type { HistoryTarget } from '../sync/history/history-mailboxes';

export interface HydrationRead {
  readonly candidate: HydrationCandidate;
  readonly bytes: number;
  readonly body: HydratedBody | null;
}

export interface HydrationSource {
  estimate(candidate: HydrationCandidate): number;
  read(
    provider: MailProvider,
    target: HistoryTarget,
    candidates: readonly HydrationCandidate[],
  ): AsyncIterable<HydrationRead>;
}

export const attachmentBytes = (candidate: HydrationCandidate): number =>
  candidate.attachments.reduce((total, attachment) => total + attachment.size, 0);
