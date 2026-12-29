import type {
  ChatAccess,
  ChatAccount,
  ChatConnectionEpoch,
  ChatEditRequest,
  ChatFileRequest,
  ChatHistoryRequest,
  ChatLiveListener,
  ChatLiveSession,
  ChatMessageLocation,
  ChatMessageTarget,
  ChatProvider,
  ChatReactRequest,
  ChatRemoteSearchRequest,
  ChatRepliesRequest,
  ChatSendRequest,
  RemoteChatConversation,
  RemoteChatEmoji,
  RemoteChatMember,
  RemoteChatMessage,
  RemoteChatMessagePage,
  RemoteChatSearchPage,
} from '@relay/engine';
import type {
  ChatCredentials,
  ChatExternalId,
  ChatFileContent,
  ChatProviderKind,
} from '@relay/shared/domain';
import { SlackWebClient, type SlackWebClientOptions } from '../api/slack-web-client';
import { SlackDirectoryLoader } from '../directory/slack-directory-loader';
import { SlackFileDownloader } from '../files/slack-file-downloader';
import { SlackLiveConnector } from '../live/slack-live-connector';
import type { SocketModeOptions } from '../live/socket-mode-session';
import { SlackMessageReader } from '../messages/slack-message-reader';
import { SlackMessageSearcher } from '../messages/slack-message-searcher';
import { SlackMessageTranslator } from '../messages/slack-message-translator';
import { SlackMessageWriter } from '../messages/slack-message-writer';
import { SLACK_NETWORK_POLICY, type SlackNetworkPolicy } from '../network-policy';
import { toCustomEmoji } from './custom-emoji-mapper';
import { SlackAccountVerifier } from './slack-account-verifier';

export interface SlackChatProviderOptions {
  readonly network?: SlackNetworkPolicy;
  readonly web?: SlackWebClientOptions;
  readonly socket?: SocketModeOptions;
}

export class SlackChatProvider implements ChatProvider {
  readonly kind: ChatProviderKind = 'slack';
  private readonly api: SlackWebClient;
  private readonly verifier: SlackAccountVerifier;
  private readonly directories: SlackDirectoryLoader;
  private readonly reader: SlackMessageReader;
  private readonly searcher: SlackMessageSearcher;
  private readonly writer: SlackMessageWriter;
  private readonly files: SlackFileDownloader;
  private readonly live: SlackLiveConnector;

  constructor(options: SlackChatProviderOptions = {}) {
    const network = options.network ?? SLACK_NETWORK_POLICY;
    const api = new SlackWebClient(network, options.web);
    const directories = new SlackDirectoryLoader(api);
    const translator = new SlackMessageTranslator(api, directories);
    this.api = api;
    this.directories = directories;
    this.verifier = new SlackAccountVerifier(api);
    this.reader = new SlackMessageReader({ api, directories, translator });
    this.searcher = new SlackMessageSearcher({ api, directories });
    this.writer = new SlackMessageWriter({ api, reader: this.reader, translator });
    this.files = new SlackFileDownloader(network);
    this.live = new SlackLiveConnector(
      { api, network, options: options.socket ?? {} },
      { directories, translator },
    );
  }

  verify(credentials: ChatCredentials): Promise<ChatAccount> {
    return this.verifier.verify(credentials);
  }

  conversations(access: ChatAccess): Promise<RemoteChatConversation[]> {
    return this.directories.conversations(access);
  }

  conversation(
    access: ChatAccess,
    externalId: ChatExternalId,
  ): Promise<RemoteChatConversation | null> {
    return this.directories.conversation(access, externalId);
  }

  history(access: ChatAccess, request: ChatHistoryRequest): Promise<RemoteChatMessagePage> {
    return this.reader.history(access, request);
  }

  replies(access: ChatAccess, request: ChatRepliesRequest): Promise<RemoteChatMessagePage> {
    return this.reader.replies(access, request);
  }

  send(access: ChatAccess, request: ChatSendRequest): Promise<RemoteChatMessage> {
    return this.writer.send(access, request);
  }

  edit(access: ChatAccess, request: ChatEditRequest): Promise<RemoteChatMessage> {
    return this.writer.edit(access, request);
  }

  remove(access: ChatAccess, target: ChatMessageLocation): Promise<void> {
    return this.writer.remove(access, target);
  }

  react(access: ChatAccess, request: ChatReactRequest): Promise<void> {
    return this.writer.react(access, request);
  }

  markRead(access: ChatAccess, target: ChatMessageTarget): Promise<void> {
    return this.writer.markRead(access, target);
  }

  members(access: ChatAccess): Promise<RemoteChatMember[]> {
    return this.directories.members(access);
  }

  member(access: ChatAccess, memberId: ChatExternalId): Promise<RemoteChatMember | null> {
    return this.directories.member(access, memberId);
  }

  async customEmoji(access: ChatAccess): Promise<RemoteChatEmoji[]> {
    const { emoji } = await this.api.call(
      access.credentials,
      'emoji.list',
      {},
      { priority: 'background' },
    );
    return toCustomEmoji(emoji);
  }

  search(access: ChatAccess, request: ChatRemoteSearchRequest): Promise<RemoteChatSearchPage> {
    return this.searcher.search(access, request);
  }

  permalink(access: ChatAccess, target: ChatMessageTarget): Promise<string> {
    return this.reader.permalink(access, target);
  }

  async readFile(access: ChatAccess, request: ChatFileRequest): Promise<ChatFileContent> {
    const { credentials } = access;
    const { file } = await this.api.call(credentials, 'files.info', { file: request.fileId });
    const bytes = await this.files.download({
      file,
      token: credentials.userToken,
      maxBytes: request.maxBytes,
      signal: this.api.signal,
    });
    return { mimeType: file.mimetype ?? 'application/octet-stream', bytes };
  }

  openLive(access: ChatAccess, listener: ChatLiveListener): Promise<ChatLiveSession> {
    return this.live.open(access, listener);
  }

  release(connection: ChatConnectionEpoch): void {
    this.directories.release(connection);
  }

  halt(): void {
    this.api.halt();
  }

  resume(): void {
    this.api.resume();
  }
}
