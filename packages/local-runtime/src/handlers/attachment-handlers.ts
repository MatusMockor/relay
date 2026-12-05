import { attachmentReadLimit, type EngineServices } from '@relay/engine';
import type { UserId } from '@relay/shared/domain';
import { encodeBase64 } from '../encoding/base64';
import type { IpcInvokeHandlers } from '../ipc/invoke-router';

export const createAttachmentHandlers = (
  services: Pick<EngineServices, 'attachments'>,
  userId: UserId,
): IpcInvokeHandlers => ({
  'local.attachments.content': async ({ attachmentId, maxBytes }) => {
    const limit = maxBytes === undefined ? undefined : attachmentReadLimit(maxBytes);
    const found = await services.attachments.content(userId, attachmentId, limit);
    return {
      filename: found.filename,
      contentType: found.contentType,
      contentBase64: encodeBase64(found.content),
    };
  },
});
