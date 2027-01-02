import { type ChatConversationEntry, chatConversationTitle } from '@relay/client';
import {
  type ChatConnection,
  type ChatConnectionId,
  type ChatConversationId,
  parseChatConversationId,
} from '@relay/shared';
import type { SearchFilters } from '../../../state/search-filters';
import type { UiState } from '../../../state/ui-store';
import { type SearchSources, searchesBeyondMail } from '../search-sources';

export type SearchPlace =
  | { readonly kind: 'mail' }
  | { readonly kind: 'everything' }
  | { readonly kind: 'agents' }
  | { readonly kind: 'workspace'; readonly connectionId: ChatConnectionId }
  | {
      readonly kind: 'conversation';
      readonly connectionId: ChatConnectionId;
      readonly conversationId: ChatConversationId;
    };

type ChatPlace = Exclude<SearchPlace, { readonly kind: 'mail' | 'everything' | 'agents' }>;

export interface PlaceNames {
  readonly connections: readonly ChatConnection[];
  readonly entries: readonly ChatConversationEntry[];
}

type OpenPlace = Pick<UiState, 'folder' | 'openThreadId' | 'openConversationId'>;

export const MAIL_PLACE: SearchPlace = { kind: 'mail' };
const EVERYTHING: SearchPlace = { kind: 'everything' };
const AGENTS_PLACE: SearchPlace = { kind: 'agents' };

const conversationPlace = (conversationId: ChatConversationId): ChatPlace => {
  const { connectionId } = parseChatConversationId(conversationId);
  return { kind: 'conversation', connectionId, conversationId };
};

const openPlace = ({ folder, openThreadId, openConversationId }: OpenPlace): ChatPlace | null => {
  if (openConversationId !== null) {
    return conversationPlace(openConversationId);
  }
  if (folder.kind === 'chatConversation' && openThreadId === null) {
    return conversationPlace(folder.conversationId);
  }
  if (folder.kind === 'chatWorkspace') {
    return { kind: 'workspace', connectionId: folder.connectionId };
  }
  return null;
};

const known = (place: SearchPlace, { connections, entries }: PlaceNames): boolean => {
  if (place.kind === 'workspace') {
    return connections.some(({ id }) => id === place.connectionId);
  }
  return (
    place.kind !== 'conversation' ||
    entries.some(({ conversation }) => conversation.id === place.conversationId)
  );
};

const chatPlaces = (ui: OpenPlace, names: PlaceNames): readonly SearchPlace[] => {
  const start = openPlace(ui);
  if (start === null) {
    return [];
  }
  const places: readonly SearchPlace[] =
    start.kind === 'conversation'
      ? [start, { kind: 'workspace', connectionId: start.connectionId }]
      : [start];
  return places.filter((place) => known(place, names));
};

const searchesMoreThanAgents = ({ mail, chat, discord, agents }: SearchSources): boolean =>
  agents.length > 0 && (mail || chat || discord);

export const placesFrom = (
  ui: OpenPlace,
  names: PlaceNames,
  sources: SearchSources,
): readonly SearchPlace[] => {
  if (!searchesBeyondMail(sources)) {
    return [sources.mail ? MAIL_PLACE : EVERYTHING];
  }
  const chat = chatPlaces(ui, names);
  const agents = searchesMoreThanAgents(sources) ? [AGENTS_PLACE] : [];
  if (chat.length > 0) {
    return [...chat, EVERYTHING, ...agents];
  }
  return [EVERYTHING, ...agents, ...(sources.mail ? [MAIL_PLACE] : [])];
};

export const placeKey = (place: SearchPlace): string => {
  if (place.kind === 'conversation') {
    return `conversation:${place.conversationId}`;
  }
  return place.kind === 'workspace' ? `workspace:${place.connectionId}` : place.kind;
};

const RANKS: Readonly<Record<SearchPlace['kind'], number>> = {
  conversation: 0,
  mail: 1,
  agents: 1,
  workspace: 1,
  everything: 2,
};

export const widerPlace = (
  place: SearchPlace,
  places: readonly SearchPlace[],
): SearchPlace | null => places.find(({ kind }) => RANKS[kind] > RANKS[place.kind]) ?? null;

export const placeLabel = (place: SearchPlace, { connections, entries }: PlaceNames): string => {
  if (place.kind === 'mail') {
    return 'Pošta';
  }
  if (place.kind === 'everything') {
    return 'Všade';
  }
  if (place.kind === 'agents') {
    return 'Agenti';
  }
  if (place.kind === 'workspace') {
    return connections.find(({ id }) => id === place.connectionId)?.workspaceName ?? 'Slack';
  }
  const entry = entries.find(({ conversation }) => conversation.id === place.conversationId);
  return entry === undefined ? 'Konverzácia' : chatConversationTitle(entry.conversation);
};

export const searchesMail = ({ kind }: SearchPlace): boolean =>
  kind === 'mail' || kind === 'everything';

export const searchesChat = ({ kind }: SearchPlace): boolean =>
  kind !== 'mail' && kind !== 'agents';

export const searchesAgents = ({ kind }: SearchPlace): boolean =>
  kind === 'agents' || kind === 'everything';

export const hasMailFilters = ({ scope, field, hasAttachment, unread }: SearchFilters): boolean =>
  scope === 'folder' || field !== null || hasAttachment || unread;
