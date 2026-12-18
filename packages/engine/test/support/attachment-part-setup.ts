import type { AttachmentId, AttachmentMeta, Message } from '@relay/shared/domain';
import {
  attachmentReadLimit,
  type AttachmentReadOptions,
  type RemoteAttachmentPart,
} from '../../src';
import { deliverMail, seedAccount } from './fixtures';
import { attachmentHeader, HeaderAttachmentExtractor } from './mail/header-attachment-extractor';
import type { FakeMailServer } from './mail/fake-mail-server';
import { storedByHeader } from './remote-bodies';
import { createTestEngine, type TestEngine, USER_ID } from './test-engine';

export const PART_READ_LIMIT = attachmentReadLimit(1_000);

export interface Payload {
  readonly filename: string;
  readonly contentType: string;
  readonly content: string;
  readonly contentId?: string;
}

export interface PartSetup {
  readonly engine: TestEngine;
  readonly server: FakeMailServer;
  readonly ids: readonly AttachmentId[];
}

export type StoredOverrides = Partial<Pick<Message, 'messageIdHeader' | 'bodyState'>>;

const metaOf = (payload: Payload, index: number): AttachmentMeta => ({
  id: `att_part_${String(index)}` as AttachmentId,
  filename: payload.filename,
  contentType: payload.contentType,
  size: 10,
  contentId: payload.contentId ?? null,
  inline: payload.contentId !== undefined,
});

export const setupParts = async (
  payloads: readonly Payload[],
  stored: StoredOverrides = {},
  storedPayloads: readonly Payload[] = payloads,
  extractor: HeaderAttachmentExtractor = new HeaderAttachmentExtractor(),
  attachmentReads?: Partial<AttachmentReadOptions>,
): Promise<PartSetup> => {
  const engine = createTestEngine({
    receivedAttachments: true,
    attachmentExtractor: extractor,
    ...(attachmentReads === undefined ? {} : { attachmentReads }),
  });
  const { server, account } = await seedAccount(engine);
  const headers = Object.fromEntries(
    payloads.map((payload, index) => [
      `X-Test-Attachment-${String(index + 1)}`,
      attachmentHeader(payload.filename, payload.contentType, payload.content, payload.contentId),
    ]),
  );
  deliverMail(server, 'INBOX', { id: 'parts', headers });
  await engine.services.sync.syncAccount(USER_ID, account.id);
  const message = storedByHeader(engine, 'parts', 'INBOX');
  const attachments = storedPayloads.map(metaOf);
  engine.db.tables.messages.set(message.id, { ...message, ...stored, attachments });
  return { engine, server, ids: attachments.map((attachment) => attachment.id) };
};

export const pdf = (content: string): Payload => ({
  filename: 'a.pdf',
  contentType: 'application/pdf',
  content,
});

export const logo = (content: string, contentId?: string): Payload => ({
  filename: 'logo.png',
  contentType: 'image/png',
  content,
  ...(contentId === undefined ? {} : { contentId }),
});

export const readPart = ({ engine, ids }: PartSetup, index: number) =>
  engine.services.attachments.content(
    USER_ID,
    ids[index] ?? ('att_none' as AttachmentId),
    PART_READ_LIMIT,
  );

export const repositioned =
  (positions: readonly number[]) =>
  (parts: readonly RemoteAttachmentPart[]): RemoteAttachmentPart[] =>
    parts.map((part, index) => ({ ...part, position: positions[index] ?? part.position }));
