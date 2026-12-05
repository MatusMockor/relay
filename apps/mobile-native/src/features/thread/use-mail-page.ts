import {
  type InlinePart,
  InlinePartSchema,
  type MailPageRequest,
  type MailPageResult,
} from '@relay/mobile-core';
import type { Message } from '@relay/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useAppServices } from '../../app/app-services';
import { NATIVE_MAIL_PALETTE } from '../../theme/mail-palette';

const MAX_INLINE_PARTS = 50;
const PAGE_GC_MS = 5 * 60_000;

export const inlinePartsOf = (message: Message): InlinePart[] =>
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

export const useMailPage = (message: Message, allowRemote: boolean) => {
  const { pages } = useAppServices();
  return useQuery<MailPageResult>({
    queryKey: ['mail', 'messages', 'page', message.id, allowRemote],
    queryFn: () => pages.page(mailPageRequest(message, allowRemote)),
    staleTime: (query) => (query.state.data?.status === 'offline' ? 0 : Infinity),
    gcTime: PAGE_GC_MS,
    retry: false,
    networkMode: 'always',
    refetchOnReconnect: true,
    placeholderData: keepPreviousData,
  });
};
