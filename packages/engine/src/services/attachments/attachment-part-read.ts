import type { AccountId, AttachmentMeta, Message } from '@relay/shared/domain';
import { AttachmentTooLargeError } from '../../errors';
import type { AttachmentReadLimit } from '../../model/attachment-read-limit';
import type {
  AttachmentChunkSink,
  AttachmentPartRequest,
  RemoteAttachmentParts,
} from '../../model/remote-mail';
import type { MailProvider } from '../../ports/mail-provider';
import {
  readReachable,
  type RemoteCopyLocation,
  sameMessageId,
} from '../shared/verified-message-read';
import { pickAttachmentPart } from './remote-attachment-pick';
import type { RemotePartsCache } from './remote-parts-cache';

export type PartReadOutcome = 'read' | 'unmatched' | 'gone';

export interface PartReadContext {
  readonly accountId: AccountId;
  readonly partsCache?: RemotePartsCache;
}

const partsAt = async (
  provider: MailProvider,
  location: RemoteCopyLocation,
  context?: PartReadContext,
): Promise<RemoteAttachmentParts | null> => {
  const cached = context?.partsCache?.get(context.accountId, location) ?? null;
  if (cached !== null) {
    return cached;
  }
  const { path, uid, uidValidity } = location;
  const listed = await readReachable(provider, () =>
    provider.fetchAttachmentParts(path, uid, { uidValidity }),
  );
  if (listed !== null) {
    context?.partsCache?.set(context.accountId, location, listed);
  }
  return listed;
};

export const readAttachmentByPart = async (
  provider: MailProvider,
  location: RemoteCopyLocation,
  message: Message,
  meta: AttachmentMeta,
  index: number,
  limit: AttachmentReadLimit | undefined,
  sink: AttachmentChunkSink,
  context?: PartReadContext,
): Promise<PartReadOutcome> => {
  const { path, uid, uidValidity } = location;
  const listed = await partsAt(provider, location, context);
  if (listed === null || !sameMessageId(message, listed)) {
    return 'gone';
  }
  const part = pickAttachmentPart(listed.parts, meta, index);
  if (part === null) {
    return 'unmatched';
  }
  const request: AttachmentPartRequest = {
    uidValidity,
    section: part.section,
    maxBytes: limit?.maxContentBytes ?? Number.POSITIVE_INFINITY,
    encoding: part.encoding,
    ...(part.encodedBytes === undefined ? {} : { encodedBytes: part.encodedBytes }),
  };
  const read = await provider.readAttachmentPart(path, uid, request, sink);
  if (read === null) {
    context?.partsCache?.delete(context.accountId, location);
    return 'gone';
  }
  if (read.kind === 'too_large') {
    throw new AttachmentTooLargeError(limit?.maxContentBytes ?? 0, 'content');
  }
  return 'read';
};

export interface PartTarget {
  readonly message: Message;
  readonly meta: AttachmentMeta;
  readonly index: number;
  readonly locations: readonly RemoteCopyLocation[];
}

export type PartsFirstRead =
  | { readonly kind: 'read' }
  | { readonly kind: 'missed'; readonly unmatched: readonly RemoteCopyLocation[] };

export const streamPartsFirst = async (
  provider: MailProvider,
  target: PartTarget,
  limit: AttachmentReadLimit | undefined,
  sink: AttachmentChunkSink,
  context?: PartReadContext,
): Promise<PartsFirstRead> => {
  const unmatched: RemoteCopyLocation[] = [];
  const { message, meta, index } = target;
  for (const location of target.locations) {
    const outcome = await readAttachmentByPart(
      provider,
      location,
      message,
      meta,
      index,
      limit,
      sink,
      context,
    );
    if (outcome === 'read') {
      return { kind: 'read' };
    }
    if (outcome === 'unmatched') {
      unmatched.push(location);
    }
  }
  return { kind: 'missed', unmatched };
};
