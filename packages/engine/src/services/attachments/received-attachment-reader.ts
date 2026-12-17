import {
  type AttachmentId,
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
import type { SyncStateRepository } from '../../ports/sync-state-repository';
import type { LingeringSessions } from '../shared/lingering-sessions';
import type { PlacementLocations } from '../shared/placement-locations';
import { SingleFlight } from '../shared/single-flight';
import { copyLocationOf, type RemoteCopyLocation } from '../shared/verified-message-read';
import { collectingSink, countingSink, joined, sendInSlices } from './attachment-chunks';
import { type PartReadContext, type PartTarget, streamPartsFirst } from './attachment-part-read';
import { requireContentWithin } from './attachment-size-check';
import { readSourceWithin } from './bounded-source-read';
import type { ReceivedAttachmentCache } from './received-attachment-cache';
import { requireUnambiguous } from './remote-attachment-pick';
import type { RemotePartsCache } from './remote-parts-cache';
import { pickSourcePosition } from './source-attachment-pick';
import type { SourceFallbackLimit } from './source-fallback-limit';

type Located =
  | { readonly kind: 'part' }
  | {
      readonly kind: 'source';
      readonly raw: RawMessage;
      readonly limit: AttachmentReadLimit | undefined;
    };

interface ReadTarget extends PartTarget {
  readonly account: MailAccount;
}

export interface ReceivedAttachmentReaderDeps {
  readonly lookup: MessageAttachmentLookup;
  readonly extractor: AttachmentExtractor;
  readonly accounts: AccountRepository;
  readonly locations: PlacementLocations;
  readonly syncStates: SyncStateRepository;
  readonly sessions: Pick<LingeringSessions, 'with'>;
  readonly sourceFallback: SourceFallbackLimit;
  readonly cache?: ReceivedAttachmentCache;
  readonly partsCache?: RemotePartsCache;
}

const flightKey = (userId: UserId, attachmentId: AttachmentId): string =>
  `${userId}:${attachmentId}`;

export class ReceivedAttachmentReader {
  private readonly flights = new SingleFlight<string, AttachmentContent | null>();

  constructor(private readonly deps: ReceivedAttachmentReaderDeps) {}

  async read(
    userId: UserId,
    attachmentId: AttachmentId,
    limit?: AttachmentReadLimit,
  ): Promise<AttachmentContent | null> {
    const message = await this.deps.lookup.findByAttachmentId(userId, attachmentId);
    if (message === null) {
      return null;
    }
    if (limit !== undefined) {
      return this.readFromMessage(userId, message, attachmentId, limit);
    }
    const cached = this.deps.cache?.get(userId, attachmentId) ?? null;
    if (cached !== null) {
      return cached;
    }
    return this.flights.run(flightKey(userId, attachmentId), async () => {
      const content = await this.readFromMessage(userId, message, attachmentId, undefined);
      if (content !== null) {
        this.deps.cache?.set(userId, attachmentId, content);
      }
      return content;
    });
  }

  async stream(
    userId: UserId,
    attachmentId: AttachmentId,
    limit: AttachmentReadLimit,
    sink: AttachmentChunkSink,
  ): Promise<StreamedAttachment | null> {
    const message = await this.deps.lookup.findByAttachmentId(userId, attachmentId);
    if (message === null) {
      return null;
    }
    const target = await this.targetFor(userId, message, attachmentId);
    if (target === null) {
      return null;
    }
    const counting = countingSink(sink);
    const located = await this.locateIn(target, limit, counting.sink);
    if (located?.kind === 'part') {
      const { filename, contentType } = target.meta;
      return { filename, contentType, bytes: counting.bytes() };
    }
    const extracted =
      located === null ? null : await this.extracted(target, located.raw, located.limit);
    if (extracted === null) {
      return null;
    }
    await sendInSlices(extracted.content, sink);
    const { filename, contentType, content } = extracted;
    return { filename, contentType, bytes: content.byteLength };
  }

  private async readFromMessage(
    userId: UserId,
    message: Message,
    attachmentId: AttachmentId,
    limit: AttachmentReadLimit | undefined,
  ): Promise<AttachmentContent | null> {
    const target = await this.targetFor(userId, message, attachmentId);
    if (target === null) {
      return null;
    }
    const chunks: Uint8Array[] = [];
    const located = await this.locateIn(target, limit, collectingSink(chunks));
    if (located?.kind === 'part') {
      const { filename, contentType } = target.meta;
      return { filename, contentType, content: joined(chunks) };
    }
    return located === null ? null : this.extracted(target, located.raw, located.limit);
  }

  private async targetFor(
    userId: UserId,
    message: Message,
    attachmentId: AttachmentId,
  ): Promise<ReadTarget | null> {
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
    const position = pickSourcePosition({
      candidates: await this.deps.extractor.describe(raw.source),
      attachments: message.attachments,
      meta,
      index,
      bodyLocal: isBodyLocal(message),
    });
    const extracted =
      position === null ? null : await this.deps.extractor.extract(raw.source, position);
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
    target: ReadTarget,
    limit: AttachmentReadLimit | undefined,
    sink: AttachmentChunkSink,
  ): Promise<Located | null> {
    const partContext = this.partContext(target, limit);
    const byPart = await streamPartsFirst(provider, target, limit, sink, partContext);
    if (byPart.kind === 'read') {
      return { kind: 'part' };
    }
    if (byPart.unmatched.length === 0) {
      return null;
    }
    if (limit === undefined) {
      return this.sourceAt(provider, target.message, byPart.unmatched, undefined);
    }
    requireUnambiguous(target.message.attachments, target.meta);
    const fallback = this.deps.sourceFallback.limitFor(limit);
    return this.sourceAt(provider, target.message, byPart.unmatched, fallback);
  }

  private partContext(
    target: ReadTarget,
    limit: AttachmentReadLimit | undefined,
  ): PartReadContext | undefined {
    if (limit !== undefined || this.deps.partsCache === undefined) {
      return undefined;
    }
    return { accountId: target.account.id, partsCache: this.deps.partsCache };
  }

  private async sourceAt(
    provider: MailProvider,
    message: Message,
    locations: readonly RemoteCopyLocation[],
    limit: AttachmentReadLimit | undefined,
  ): Promise<Located | null> {
    const raw = await this.firstSource(provider, message, locations, limit);
    return raw === null ? null : { kind: 'source', raw, limit };
  }

  private async firstSource(
    provider: MailProvider,
    message: Message,
    locations: readonly RemoteCopyLocation[],
    limit: AttachmentReadLimit | undefined,
  ): Promise<RawMessage | null> {
    for (const location of locations) {
      const raw = await readSourceWithin(provider, location, limit);
      if (raw === null) {
        continue;
      }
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
    const messageIdHeader = await this.deps.extractor.messageIdOf(raw.source).catch(() => null);
    return messageIdHeader === message.messageIdHeader;
  }

  private async copyLocations(message: Message): Promise<RemoteCopyLocation[]> {
    const located = await this.deps.locations.of(message);
    const locations = await Promise.all(
      located.map((placement) => copyLocationOf(this.deps.syncStates, placement)),
    );
    return locations.filter((location): location is RemoteCopyLocation => location !== null);
  }
}
