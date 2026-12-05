import type {
  LimitedFetch,
  RawMessage,
  RemoteSyncCursor,
  SourceFetchLimit,
} from '../../model/remote-mail';
import type { MailProvider } from '../../ports/mail-provider';

export interface RemoteMessageSource {
  since(
    provider: MailProvider,
    path: string,
    cursor: RemoteSyncCursor | null,
  ): AsyncIterable<LimitedFetch>;
  uids(
    provider: MailProvider,
    path: string,
    uidValidity: number,
    uids: readonly number[],
  ): AsyncIterable<LimitedFetch>;
}

export const fetchedUid = (item: LimitedFetch): number => {
  if (item.kind === 'source') {
    return item.message.uid;
  }
  if (item.kind === 'summary') {
    return item.summary.uid;
  }
  return item.uid;
};

async function* asSources(messages: AsyncIterable<RawMessage>): AsyncIterable<LimitedFetch> {
  for await (const message of messages) {
    yield { kind: 'source', message };
  }
}

const FULL_SOURCES: RemoteMessageSource = {
  since: (provider, path, cursor) => asSources(provider.fetchSince(path, cursor)),
  uids: (provider, path, uidValidity, uids) =>
    asSources(provider.fetchUids(path, uidValidity, uids)),
};

const limitedSources = (limit: SourceFetchLimit): RemoteMessageSource => ({
  since: (provider, path, cursor) =>
    provider.fetchWithinLimit(path, { kind: 'since', cursor }, limit),
  uids: (provider, path, uidValidity, uids) =>
    provider.fetchWithinLimit(path, { kind: 'uids', uidValidity, uids }, limit),
});

export const remoteMessageSourceOf = (limit: SourceFetchLimit | null): RemoteMessageSource =>
  limit === null ? FULL_SOURCES : limitedSources(limit);
