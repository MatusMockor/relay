import type { MailScheme } from '@relay/client/mail-html';
import {
  type InlinePart,
  InlinePartSchema,
  type MailPageRequest,
  type MailPageResult,
} from '@relay/mobile-core';
import type { Message, MessageId } from '@relay/shared';
import { keepPreviousData, queryOptions, useQuery } from '@tanstack/react-query';
import { useAppServices } from '../../app/app-services';
import { NATIVE_MAIL_PALETTE } from '../../theme/mail-palette';
import type { MailPages } from './mail-pages';

const MAX_INLINE_PARTS = 50;
const PAGE_GC_MS = 5 * 60_000;
const REFETCHED: ReadonlySet<string> = new Set(['offline', 'too_large']);

export const MAIL_PAGE_ROOT = ['mail', 'messages', 'page'] as const;

const partKeysOf = (parts: readonly InlinePart[]): string[] =>
  parts.map(({ contentId, attachmentId }) => `${contentId} ${attachmentId}`).sort();

const mailPageKey = (
  messageId: MessageId,
  scheme: MailScheme,
  allowRemote: boolean,
  parts: readonly InlinePart[],
) => [...MAIL_PAGE_ROOT, messageId, scheme, allowRemote, partKeysOf(parts)] as const;

const inlinePartsOf = (message: Message): InlinePart[] =>
  message.attachments
    .flatMap(({ id, contentId, contentType }) => {
      const part = InlinePartSchema.safeParse({ attachmentId: id, contentId, contentType });
      return part.success ? [part.data] : [];
    })
    .slice(0, MAX_INLINE_PARTS);

export const mailPageRequest = (message: Message, allowRemote: boolean): MailPageRequest => ({
  kind: 'mail.page',
  messageId: message.id,
  allowRemote,
  palette: NATIVE_MAIL_PALETTE,
  inlineParts: inlinePartsOf(message),
});

export const mailPageQueryOptions = (pages: MailPages, message: Message, allowRemote: boolean) => {
  const request = mailPageRequest(message, allowRemote);
  return queryOptions<MailPageResult>({
    queryKey: mailPageKey(message.id, request.palette.scheme, allowRemote, request.inlineParts),
    queryFn: () => pages.page(request),
    staleTime: (query) => (REFETCHED.has(query.state.data?.status ?? '') ? 0 : Infinity),
    gcTime: PAGE_GC_MS,
    retry: false,
    networkMode: 'always',
    refetchOnReconnect: true,
    placeholderData: keepPreviousData,
  });
};

export const useMailPage = (message: Message, allowRemote: boolean) => {
  const { pages } = useAppServices();
  return useQuery(mailPageQueryOptions(pages, message, allowRemote));
};
