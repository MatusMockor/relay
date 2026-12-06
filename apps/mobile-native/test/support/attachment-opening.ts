import { randomBytes } from 'node:crypto';
import type { CoreConnection, FromCore } from '@relay/mobile-core';
import { type AttachmentMeta, AttachmentIdSchema } from '@relay/shared';
import type {
  AttachmentOpener,
  OpenableAttachment,
} from '../../src/features/thread/attachment-opening';
import { createAttachmentOpener, type ShareFile } from '../../src/platform/attachment-opener';
import { recordingShare } from './recording-share';

export const OPEN_NONCE = 'open-nonce-1';
export const NO_ROOT = '/var/empty/relay-attachments';
export const PDF = Buffer.concat([Buffer.from('%PDF-1.7\n'), randomBytes(50_000)]);

export const pdfMail = {
  subject: 'Zmluva',
  text: 'Posielam zmluvu.',
  attachments: [{ filename: 'zmluva.pdf', content: PDF, contentType: 'application/pdf' }],
};

export const openableOf = (
  attachments: readonly AttachmentMeta[],
  filename?: string,
): OpenableAttachment => {
  const attachment = attachments.find(
    (candidate) => filename === undefined || candidate.filename === filename,
  );
  expect(attachment).toBeDefined();
  return {
    id: attachment?.id ?? AttachmentIdSchema.parse('att_missing'),
    filename: attachment?.filename ?? null,
    contentType: attachment?.contentType ?? 'application/octet-stream',
    size: attachment?.size ?? 0,
  };
};

export interface OpenerTarget {
  readonly connection: Pick<CoreConnection, 'request'>;
  readonly root?: string;
}

export interface OpenerOptions {
  readonly share?: ShareFile;
  readonly maxBytes?: number;
  readonly request?: CoreConnection['request'];
}

export const sequentialNonces = (): (() => string) => {
  let sequence = 0;
  return () => {
    sequence += 1;
    return `open-nonce-${String(sequence)}`;
  };
};

export const openerOver = (target: OpenerTarget, options: OpenerOptions = {}): AttachmentOpener =>
  createAttachmentOpener({
    request: options.request ?? target.connection.request,
    share: options.share ?? recordingShare().share,
    root: target.root ?? NO_ROOT,
    nonce: sequentialNonces(),
    maxBytes: options.maxBytes,
  });

export const mobileResults = (messages: readonly FromCore[]): number =>
  messages.filter((message) => message.type === 'mobile.result').length;

export const mobileErrors = (messages: readonly FromCore[]): string[] =>
  messages.flatMap((message) =>
    message.type === 'mobile.result' && !message.result.ok ? [message.result.error.code] : [],
  );

export const largestReply = (messages: readonly FromCore[]): number =>
  Math.max(
    0,
    ...messages
      .filter((message) => message.type === 'mobile.result' || message.type === 'invoke.result')
      .map((message) => JSON.stringify(message).length),
  );
