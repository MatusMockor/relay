import { randomBytes } from 'node:crypto';
import type { FromCore } from '@relay/mobile-core';
import { type AttachmentMeta, AttachmentIdSchema, type RelayBridge } from '@relay/shared';
import type {
  AttachmentOpener,
  OpenableAttachment,
} from '../../src/features/thread/attachment-opening';
import { type AttachmentCache, ExpoAttachmentCache } from '../../src/platform/attachment-cache';
import { createAttachmentOpener, type ShareFile } from '../../src/platform/attachment-opener';
import { recordingShare } from './recording-share';
import type { TappedCore } from './tapped-in-process-core';

export const OPEN_NONCE = 'open-1';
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

export interface OpenerOptions {
  readonly share?: ShareFile;
  readonly maxBytes?: number;
  readonly cache?: AttachmentCache;
  readonly bridge?: Pick<RelayBridge, 'invoke'>;
}

type ContentReply = (data: unknown) => unknown;

export const rewritingContent = (
  core: TappedCore,
  rewrite: ContentReply,
  requests: string[] = [],
): Pick<RelayBridge, 'invoke'> => ({
  invoke: async (channel, ...args) => {
    requests.push(channel);
    const result = await core.connection.bridge.invoke(channel, ...args);
    if (!result.ok || channel !== 'local.attachments.content') {
      return result;
    }
    return { ok: true, data: rewrite(result.data) } as typeof result;
  },
});

export const openerOver = (core: TappedCore, options: OpenerOptions = {}): AttachmentOpener =>
  createAttachmentOpener({
    bridge: options.bridge ?? core.connection.bridge,
    cache: options.cache ?? new ExpoAttachmentCache({ nonce: () => OPEN_NONCE }),
    share: options.share ?? recordingShare().share,
    maxBytes: options.maxBytes,
  });

const isContentReply = (message: FromCore): boolean =>
  message.type === 'invoke.result' &&
  message.result.ok &&
  typeof message.result.data === 'object' &&
  message.result.data !== null &&
  'contentBase64' in message.result.data;

export const carriedContent = (messages: readonly FromCore[]): boolean =>
  messages.some(isContentReply);

export const contentReplies = (messages: readonly FromCore[]): number =>
  messages.filter(isContentReply).length;

export const invokeErrors = (messages: readonly FromCore[]): string[] =>
  messages.flatMap((message) =>
    message.type === 'invoke.result' && !message.result.ok ? [message.result.error.code] : [],
  );
