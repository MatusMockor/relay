import type { MailClient } from '@relay/client';
import { installMailDom } from '@relay/client/mail-dom';
import { buildNativeMailPage, prepareNativeMail } from '@relay/client/mail-html';
import { MOBILE_MAIL_LOOK, type MailPageRequest, type MailPageResult } from '@relay/mobile-core';
import { hasMessageBody } from '@relay/shared';
import type { MailPages } from '../../src/features/thread/mail-pages';

export const demoMailPages = (client: MailClient, requests: MailPageRequest[] = []): MailPages => ({
  page: async (request): Promise<MailPageResult> => {
    requests.push(request);
    const body = await client.getMessageBody(request.messageId);
    if (!hasMessageBody(body)) {
      return { status: body.status };
    }
    installMailDom();
    const mail = prepareNativeMail(body.htmlBody, request.palette, MOBILE_MAIL_LOOK);
    if (mail.status !== 'ready') {
      return { status: mail.status, textBody: body.textBody };
    }
    const page = buildNativeMailPage(mail.html, {
      allowRemote: request.allowRemote,
      look: mail.look,
    });
    return {
      status: 'ready',
      page,
      remote: mail.remote,
      skippedImages: 0,
      incomplete: false,
      textBody: body.textBody,
    };
  },
});
