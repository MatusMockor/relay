import type { ChatDeps, ChatServices } from '../../ports/chat';
import { KeyedSerializer } from '../shared/keyed-serializer';
import { ChatConnections } from './connections/chat-connections';
import { ChatConnector } from './connections/chat-connector';
import { ChatConversations } from './connections/chat-conversations';
import { ChatDisconnector } from './connections/chat-disconnector';
import { ChatFileCache } from './files/chat-file-cache';
import { ChatFileReader } from './files/chat-file-reader';
import { ChatAttentionReader } from './messages/chat-attention-reader';
import { ChatContextReader } from './messages/chat-context-reader';
import { ChatDeliveryCheck } from './messages/chat-delivery-check';
import { ChatFollowingHistory } from './messages/chat-following-history';
import { ChatMessageEditor } from './messages/chat-message-editor';
import { ChatMessages } from './messages/chat-messages';
import { ChatNewerReader } from './messages/chat-newer-reader';
import { ChatPageReader } from './messages/chat-page-reader';
import { ChatReadMarker } from './messages/chat-read-marker';
import { ChatRemoteSearcher } from './messages/chat-remote-searcher';
import { ChatSearcher } from './messages/chat-searcher';
import { ChatSender } from './messages/chat-sender';
import { ChatThreadReader } from './messages/chat-thread-reader';
import { ChatActivity } from './shared/chat-activity';
import { ChatGateway } from './shared/chat-gateway';
import { ChatIngest } from './shared/chat-ingest';
import { ChatLookup } from './shared/chat-lookup';
import { ChatMemberDirectory } from './shared/chat-member-directory';
import { ChatReachability } from './shared/chat-reachability';
import { ChatRunState } from './shared/chat-run-state';
import { type ChatSessionControl, NO_CHAT_SESSIONS } from './shared/chat-session-control';
import type { ChatTimers } from './shared/chat-timers';
import { ChatConversationSync } from './sync/chat-conversation-sync';
import { ChatDirectorySync } from './sync/chat-directory-sync';
import { ChatLiveApplier } from './sync/chat-live-applier';
import { ChatRetention } from './sync/chat-retention';
import { type ChatSync, ChatSyncService } from './sync/chat-sync';

export interface ChatEngineDeps extends ChatDeps {
  readonly timers: ChatTimers;
  readonly sessions?: ChatSessionControl;
}

export interface ChatEngine {
  readonly services: ChatServices;
  readonly sync: ChatSync;
}

export const createChatEngine = (deps: ChatEngineDeps): ChatEngine => {
  const { repositories, timers } = deps;
  const sessions = deps.sessions ?? NO_CHAT_SESSIONS;
  const reachability = new ChatReachability(deps, timers);
  const run = new ChatRunState();
  const gateway = new ChatGateway(deps, reachability, run);
  reachability.probeWith((id) =>
    gateway.call(id, (provider, access) => provider.member(access, access.selfMemberId)),
  );
  const members = new ChatMemberDirectory(deps, gateway);
  const activity = new ChatActivity(deps);
  const ingest = new ChatIngest(deps, members, activity);
  const lookup = new ChatLookup(deps, gateway, members);
  const reads = new ChatReadMarker(deps, { gateway, lookup, activity, timers });
  const files = new ChatFileCache(deps.clock);
  const serializer = new KeyedSerializer();
  const conversationSync = new ChatConversationSync(deps, gateway, ingest, activity);
  const directory = new ChatDirectorySync(deps, gateway, members, activity);
  const delivery = new ChatDeliveryCheck(deps, gateway, timers);
  const pages = new ChatPageReader(deps, {
    gateway,
    lookup,
    ingest,
    sync: conversationSync,
    sessions,
  });
  const newer = new ChatNewerReader(deps, {
    following: new ChatFollowingHistory(deps, gateway),
    ingest,
  });
  return {
    services: {
      connections: new ChatConnections(deps, {
        connector: new ChatConnector(deps, { gateway, sessions, serializer, reachability }),
        disconnector: new ChatDisconnector(deps, {
          gateway,
          sessions,
          serializer,
          reads,
          files,
          reachability,
        }),
        sessions,
        reachability,
      }),
      conversations: new ChatConversations(deps, sessions),
      messages: new ChatMessages({
        gateway,
        pages,
        context: new ChatContextReader({ lookup, pages, newer }),
        attention: new ChatAttentionReader(deps),
        threads: new ChatThreadReader(deps, { gateway, lookup, ingest }),
        searcher: new ChatSearcher(deps, {
          gateway,
          remote: new ChatRemoteSearcher(deps, { gateway, ingest }),
        }),
        sender: new ChatSender(deps, { gateway, lookup, ingest, delivery }),
        editor: new ChatMessageEditor(deps, { gateway, lookup, ingest, members }),
        reads,
        ingest,
      }),
      members: { list: ({ connectionId }) => repositories.members.listByConnection(connectionId) },
      emoji: { list: ({ connectionId }) => repositories.emoji.listByConnection(connectionId) },
      files: new ChatFileReader({ gateway, lookup, cache: files }),
    },
    sync: new ChatSyncService(deps, {
      gateway,
      conversations: conversationSync,
      directory,
      live: new ChatLiveApplier(deps, gateway, ingest, members, directory),
      retention: new ChatRetention(deps, activity),
      reads,
      files,
      reachability,
      run,
    }),
  };
};

export const createChatServices = (deps: ChatEngineDeps): ChatServices =>
  createChatEngine(deps).services;
