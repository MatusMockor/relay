import {
  buildNativeMailPage,
  inlineCidImages,
  MOBILE_CID_CAPS,
  prepareNativeMail,
  type ReadyMail,
  referencedCids,
} from '@relay/client/mail-page';
import type { Logger } from '@relay/engine';
import type { MessageBodyResult, MessageId, UserId } from '@relay/shared/domain';
import type { MailPageRequest } from '../protocol/mobile-request';
import type { CidImageSource } from './cid-image-loader';
import type { MailPageResult } from './mail-page-result';
import { MOBILE_MAIL_LOOK } from './mobile-mail-look';

export interface MessageBodies {
  get(userId: UserId, messageId: MessageId): Promise<MessageBodyResult>;
}

export interface MailPageServiceDeps {
  readonly bodies: MessageBodies;
  readonly cidImages: CidImageSource;
  readonly logger: Logger;
}

const FAILED: MailPageResult = { status: 'failed', textBody: null };

export class MailPageService {
  constructor(private readonly deps: MailPageServiceDeps) {}

  async build(userId: UserId, request: MailPageRequest): Promise<MailPageResult> {
    try {
      return await this.page(userId, request);
    } catch (error) {
      this.deps.logger.warn('A mail page could not be built', { error });
      return FAILED;
    }
  }

  private async page(userId: UserId, request: MailPageRequest): Promise<MailPageResult> {
    const body = await this.deps.bodies.get(userId, request.messageId);
    if (body.status === 'offline' || body.status === 'gone' || body.status === 'too_large') {
      return { status: body.status };
    }
    const { textBody } = body;
    const mail = prepareNativeMail(body.htmlBody, request.palette, MOBILE_MAIL_LOOK);
    if (mail.status !== 'ready') {
      return { status: mail.status, textBody };
    }
    return this.ready(userId, request, mail, textBody);
  }

  private async ready(
    userId: UserId,
    request: MailPageRequest,
    mail: ReadyMail,
    textBody: string | null,
  ): Promise<MailPageResult> {
    const referenced = referencedCids(mail.html);
    const loaded = await this.deps.cidImages.load(userId, request.inlineParts, referenced);
    const inlined = inlineCidImages(mail.html, loaded.images, MOBILE_CID_CAPS);
    const page = buildNativeMailPage(inlined.html, {
      allowRemote: request.allowRemote,
      look: mail.look,
    });
    return {
      status: 'ready',
      page,
      remote: mail.remote,
      skippedImages: inlined.skipped,
      incomplete: loaded.incomplete,
      textBody,
    };
  }
}
