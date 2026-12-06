import {
  type AttachmentId,
  type AttachmentMeta,
  isBodyLocal,
  type MailAccount,
  type Message,
  type UserId,
} from '@relay/shared/domain';
import type { AttachmentContent, StreamedAttachment } from '../../model/attachment';
import type { AttachmentReadLimit } from '../../model/attachment-read-limit';
import type { AttachmentChunkSink, RawMessage } from '../../model/remote-mail';
import type { AccountRepository } from '../../ports/account-repository';
import type { AttachmentExtractor } from '../../ports/attachment-extractor';
import type { MailProvider } from '../../ports/mail-provider';
import type { MessageAttachmentLookup } from '../../ports/message-attachment-lookup';
import type { MessageParser } from '../../ports/message-parser';
import type { SyncStateRepository } from '../../ports/sync-state-repository';
import type { MailProviderSessions } from '../shared/mail-provider-sessions';
import type { PlacementLocations } from '../shared/placement-locations';
import {
  copyLocationOf,
  type RemoteCopyLocation,
  readVerifiedMessage,
  sameMessageId,
} from '../shared/verified-message-read';
import { collectingSink, countingSink, joined, sendInSlices } from './attachment-chunks';
import { type PartTarget, streamPartsFirst } from './attachment-part-read';
import { requireContentWithin, requireSourceWithin } from './attachment-size-check';
import { findAttachment, requireUnambiguous, sameAttachment } from './remote-attachment-pick';

type Located = { readonly kind: 'part' } | { readonly kind: 'source'; readonly raw: RawMessage };

interface ReadTarget extends PartTarget {
  readonly account: MailAccount;
}

export interface ReceivedAttachmentReaderDeps {
  readonly lookup: MessageAttachmentLookup;
  readonly extractor: AttachmentExtractor;
  readonly accounts: AccountRepository;
  readonly locations: PlacementLocations;
  readonly syncStates: SyncStateRepository;
  readonly sessions: MailProviderSessions;
  readonly parser: MessageParser;
}

export class ReceivedAttachmentReader {
  constructor(private readonly deps: ReceivedAttachmentReaderDeps) {}

  async read(
    userId: UserId,
    attachmentId: AttachmentId,
    limit?: AttachmentReadLimit,
  ): Promise<AttachmentContent | null> {
    const target = await this.target(userId, attachmentId);
    if (target === null) {
      return null;
    }
    const chunks: Uint8Array[] = [];
    const located = await this.locateIn(target, limit, collectingSink(chunks));
    if (located?.kind === 'part') {
      const { filename, contentType } = target.meta;
      return { filename, contentType, content: joined(chunks) };
    }
    return located === null ? null : this.extracted(target, located.raw, limit);
  }

  async stream(
    userId: UserId,
    attachmentId: AttachmentId,
    limit: AttachmentReadLimit,
    sink: AttachmentChunkSink,
  ): Promise<StreamedAttachment | null> {
    const target = await this.target(userId, attachmentId);
    if (target === null) {
      return null;
    }
    const counting = countingSink(sink);
    const located = await this.locateIn(target, limit, counting.sink);
    if (located?.kind === 'part') {
      const { filename, contentType } = target.meta;
      return { filename, contentType, bytes: counting.bytes() };
    }
    const extracted = located === null ? null : await this.extracted(target, located.raw, limit);
    if (extracted === null) {
      return null;
    }
    await sendInSlices(extracted.content, sink);
    const { filename, contentType, content } = extracted;
    return { filename, contentType, bytes: content.byteLength };
  }

  private async target(userId: UserId, attachmentId: AttachmentId): Promise<ReadTarget | null> {
    const message = await this.deps.lookup.findByAttachmentId(userId, attachmentId);
    if (message === null) {
      return null;
    }
    const index = message.attachments.findIndex((attachment) => attachment.id === attachmentId);
    const meta = message.attachments[index];
    const account = await this.deps.accounts.findById(userId, message.accountId);
    const locations = await this.copyLocations(message);
    if (meta === undefined || account === null || locations.length === 0) {
      return null;
    }
    return { account, message, meta, index, locations };
  }

  private locateIn(
    target: ReadTarget,
    limit: AttachmentReadLimit | undefined,
    sink: AttachmentChunkSink,
  ): Promise<Located | null> {
    return this.deps.sessions.with(target.account, (provider) =>
      this.locate(provider, target, limit, sink),
    );
  }

  private async extracted(
    target: ReadTarget,
    raw: RawMessage,
    limit: AttachmentReadLimit | undefined,
  ): Promise<AttachmentContent | null> {
    const { message, index, meta } = target;
    const extracted = await this.extract(message, raw.source, index, meta);
    if (extracted === null) {
      return null;
    }
    requireContentWithin(extracted.content, limit);
    return {
      filename: meta.filename ?? extracted.filename,
      contentType: meta.contentType,
      content: extracted.content,
    };
  }

  private async locate(
    provider: MailProvider,
    target: PartTarget,
    limit: AttachmentReadLimit | undefined,
    sink: AttachmentChunkSink,
  ): Promise<Located | null> {
    if (limit === undefined) {
      return this.sourceAt(provider, target.message, target.locations, undefined);
    }
    const byPart = await streamPartsFirst(provider, target, limit, sink);
    if (byPart.kind === 'read') {
      return { kind: 'part' };
    }
    if (byPart.unmatched.length === 0) {
      return null;
    }
    requireUnambiguous(target.message.attachments, target.meta);
    return this.sourceAt(provider, target.message, byPart.unmatched, limit);
  }

  private async sourceAt(
    provider: MailProvider,
    message: Message,
    locations: readonly RemoteCopyLocation[],
    limit: AttachmentReadLimit | undefined,
  ): Promise<Located | null> {
    const raw = await this.firstSource(provider, message, locations, limit);
    return raw === null ? null : { kind: 'source', raw };
  }

  private async firstSource(
    provider: MailProvider,
    message: Message,
    locations: readonly RemoteCopyLocation[],
    limit: AttachmentReadLimit | undefined,
  ): Promise<RawMessage | null> {
    const options = limit === undefined ? undefined : { maxSourceBytes: limit.maxSourceBytes };
    for (const location of locations) {
      const raw = await readVerifiedMessage(provider, location, options);
      if (raw === null) {
        continue;
      }
      requireSourceWithin(raw.source, limit);
      if (await this.isSameMessage(message, raw)) {
        return raw;
      }
    }
    return null;
  }

  private async isSameMessage(message: Message, raw: RawMessage): Promise<boolean> {
    if (message.messageIdHeader === null) {
      return true;
    }
    const parsed = await this.deps.parser.parse(raw.source).catch(() => null);
    return parsed !== null && sameMessageId(message, parsed);
  }

  private async copyLocations(message: Message): Promise<RemoteCopyLocation[]> {
    const located = await this.deps.locations.of(message);
    const locations = await Promise.all(
      located.map((placement) => copyLocationOf(this.deps.syncStates, placement)),
    );
    return locations.filter((location): location is RemoteCopyLocation => location !== null);
  }

  private async extract(
    message: Message,
    source: Uint8Array,
    index: number,
    meta: AttachmentMeta,
  ): Promise<AttachmentContent | null> {
    const indexed = await this.deps.extractor.extract(source, index);
    if (indexed !== null && sameAttachment(indexed, meta)) {
      return indexed;
    }
    const candidates = await this.deps.extractor.extractAll(source);
    const named = findAttachment(candidates, meta);
    if (named !== null) {
      return named;
    }
    const aligned = message.attachments.length === candidates.length;
    return isBodyLocal(message) && aligned ? indexed : null;
  }
}
