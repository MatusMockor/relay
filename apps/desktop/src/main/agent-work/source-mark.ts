import { createHash } from 'node:crypto';
import type { SourceWorkDetail } from '@relay/agent-overview';
import type { AgentWorkDetail } from '@relay/shared/domain';

const MARK_LENGTH = 16;
const MARKED = /^([0-9a-f]{16})\.([\s\S]+)$/;
const UNMARKED = 'unmarked';

export interface ShownKey {
  readonly shownFrom: string;
  readonly key: string;
}

export const sourceIdentityOf = (config: unknown): string =>
  createHash('sha256').update(JSON.stringify(config)).digest('hex').slice(0, MARK_LENGTH);

export const markKey = (identity: string, key: string): string => `${identity}.${key}`;

export const readMarkedKey = (marked: string): ShownKey => {
  const [, shownFrom, key] = MARKED.exec(marked) ?? [];
  return shownFrom === undefined || key === undefined
    ? { shownFrom: UNMARKED, key: marked }
    : { shownFrom, key };
};

export const markDetail = (identity: string, detail: SourceWorkDetail): AgentWorkDetail => ({
  ...detail,
  sourceKey: identity,
  replyKey: markKey(identity, detail.replyKey),
  stopKey: detail.stopKey === null ? null : markKey(identity, detail.stopKey),
  retry:
    detail.retry === null ? null : { ...detail.retry, key: markKey(identity, detail.retry.key) },
  requests: detail.requests.map((request) => ({ ...request, id: markKey(identity, request.id) })),
});
