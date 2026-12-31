import {
  useChatAttention,
  useChatConnections,
  useChatConversations,
  useChatEnabled,
  useShownChatEntries,
  useThreadList,
} from '@relay/client/react';
import type { ChatConversationEntry } from '@relay/client';
import {
  type AgentOverview,
  type AgentRun,
  type ChatAttentionItem,
  type ChatConnection,
  type ThreadSummary,
  visibleAgentSources,
} from '@relay/shared';
import { useMemo } from 'react';
import { useSourceVisibility } from '../../data/hooks/use-source-visibility';
import { INBOX, listParamsOf } from '../../state/folders';
import { useAgentOverviewQuery, useVisibleAgentClient } from '../agents/use-agent-overview';
import type { SourceStatus } from '../sources/merge-sources';
import { sourceStatusOf } from '../sources/source-status';
import { useMailPresence } from '../sources/use-mail-presence';

export const NEXT_MAIL_LIMIT = 50;

const NEXT_MAIL_PARAMS = {
  ...listParamsOf(INBOX, 'all', ''),
  unread: true,
  limit: NEXT_MAIL_LIMIT,
};

const NO_ATTENTION: readonly ChatAttentionItem[] = [];
const NO_CONNECTIONS: readonly ChatConnection[] = [];
const NO_OVERVIEW: AgentOverview = [];
const NO_THREADS: readonly ThreadSummary[] = [];

interface NextSource {
  readonly status: SourceStatus;
  readonly updatedAt: number;
  readonly retry: () => void;
}

export interface NextMessages extends NextSource {
  readonly attention: readonly ChatAttentionItem[];
  readonly entries: readonly ChatConversationEntry[];
  readonly connections: readonly ChatConnection[];
}

export const useNextMessages = (): NextMessages => {
  const enabled = useChatEnabled();
  const attention = useChatAttention();
  const connections = useChatConnections();
  const conversations = useChatConversations();
  const entries = useShownChatEntries();
  return {
    attention: attention.data ?? NO_ATTENTION,
    entries,
    connections: connections.data ?? NO_CONNECTIONS,
    status: enabled ? sourceStatusOf([attention, connections, conversations]) : 'ready',
    updatedAt: attention.dataUpdatedAt,
    retry: () => {
      [attention, connections, conversations]
        .filter(({ isError }) => isError)
        .forEach(({ refetch }) => {
          void refetch();
        });
    },
  };
};

export interface NextAgents extends NextSource {
  readonly overview: AgentOverview;
  readonly runs: readonly AgentRun[];
}

const lastReadOf = (overview: AgentOverview): number =>
  Math.max(
    0,
    ...overview
      .filter(({ status }) => status === 'ok')
      .map(({ checkedAt }) => Date.parse(checkedAt)),
  );

export const useNextAgents = (): NextAgents => {
  const client = useVisibleAgentClient();
  const visibility = useSourceVisibility();
  const query = useAgentOverviewQuery(client);
  const data = client === null ? NO_OVERVIEW : (query.data ?? NO_OVERVIEW);
  const overview = useMemo(() => {
    const visible = visibleAgentSources(visibility);
    return data.filter(({ source }) => visible.includes(source));
  }, [data, visibility]);
  const runs = useMemo(() => overview.flatMap((snapshot) => snapshot.runs), [overview]);
  const isWaiting = client !== null && query.data?.length === 0;
  const settled = client === null ? 'ready' : sourceStatusOf([query]);
  return {
    overview,
    runs,
    status: isWaiting ? 'loading' : settled,
    updatedAt: lastReadOf(overview),
    retry: () => {
      void query.refetch();
    },
  };
};

export interface NextMail extends NextSource {
  readonly threads: readonly ThreadSummary[];
  readonly hasMore: boolean;
}

const NO_MAIL: Omit<NextMail, 'status'> = {
  threads: NO_THREADS,
  hasMore: false,
  updatedAt: 0,
  retry: () => undefined,
};

export const useNextMail = (): NextMail => {
  const presence = useMailPresence();
  const list = useThreadList(NEXT_MAIL_PARAMS, presence === 'shown');
  if (presence !== 'shown') {
    return {
      ...NO_MAIL,
      status: presence === 'loading' ? 'loading' : 'ready',
    };
  }
  return {
    threads: list.data?.items ?? NO_THREADS,
    hasMore: (list.data?.nextCursor ?? null) !== null,
    status: sourceStatusOf([list]),
    updatedAt: list.dataUpdatedAt,
    retry: () => {
      void list.refetch();
    },
  };
};
