import { createHash } from 'node:crypto';
import type { AgentAction, SourceKind } from '../contract';

export interface RequestKeyParts {
  kind: SourceKind;
  messageIds: readonly string[];
  action: AgentAction;
  draftId: string;
}

export const createRequestKey = (parts: RequestKeyParts): string =>
  createHash('sha256')
    .update(JSON.stringify([parts.kind, parts.messageIds.toSorted(), parts.action, parts.draftId]))
    .digest('hex');
