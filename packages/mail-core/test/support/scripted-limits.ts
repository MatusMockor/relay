import { attachmentReadLimit } from '@relay/engine';
import { MAX_ATTACHMENT_BYTES } from '@relay/shared/domain';
import type { ImapResponseLimits } from '../../src';

const maxLiteralBytes = attachmentReadLimit(MAX_ATTACHMENT_BYTES).maxSourceBytes;

export const MOBILE_LIKE_LIMITS: ImapResponseLimits = {
  maxLiteralBytes,
  maxResponseBytes: maxLiteralBytes + 1_048_576,
};
