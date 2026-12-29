import { type ChatConversationEntry, chatConversationTitle } from '@relay/client';
import {
  type ChatConnection,
  type ChatConnectionId,
  type ChatConversationId,
  parseChatConversationId,
} from '@relay/shared';
import type { SearchFilters } from '../../../state/search-filters';
import type { UiState } from '../../../state/ui-store';

export type SearchPlace =
  | { readonly kind: 'mail' }
  | { readonly kind: 'everything' }
  | { readonly kind: 'workspace'; readonly connectionId: ChatConnectionId }
  | {
      readonly kind: 'conversation';
      readonly connectionId: ChatConnectionId;
      readonly conversationId: ChatConversationId;
    };

export interface PlaceNames {
  readonly connections: readonly ChatConnection[];
  readonly entries: readonly ChatConversationEntry[];
}

type OpenPlace = Pick<UiState, 'folder' | 'openThreadId' | 'openConversationId'>;

export const MAIL_PLACE: SearchPlace = { kind: 'mail' };
const EVERYTHING: SearchPlace = { kind: 'everything' };

const conversationPlace = (conversationId: ChatConversationId): SearchPlace => {
  const { connectionId } = parseChatConversationId(conversationId);
  return { kind: 'conversation', connectionId, conversationId };
};

const openPlace = ({ folder, openThreadId, openConversationId }: OpenPlace): SearchPlace => {
  if (openConversationId !== null) {
    return conversationPlace(openConversationId);
  }
  if (folder.kind === 'chatConversation' && openThreadId === null) {
    return conversationPlace(folder.conversationId);
  }
  if (folder.kind === 'chatWorkspace') {
    return { kind: 'workspace', connectionId: folder.connectionId };
  }
  return folder.kind === 'unified' ? EVERYTHING : MAIL_PLACE;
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

export const placesFrom = (ui: OpenPlace, names: PlaceNames): readonly SearchPlace[] => {
  if (names.connections.length === 0) {
    return [MAIL_PLACE];
  }
  const start = openPlace(ui);
  const places: readonly SearchPlace[] =
    start.kind === 'conversation'
      ? [start, { kind: 'workspace', connectionId: start.connectionId }, EVERYTHING]
      : [start, start.kind === 'everything' ? MAIL_PLACE : EVERYTHING];
  return places.filter((place) => known(place, names));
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
    return 'Pošta aj Slack';
  }
  if (place.kind === 'workspace') {
    return connections.find(({ id }) => id === place.connectionId)?.workspaceName ?? 'Slack';
  }
  const entry = entries.find(({ conversation }) => conversation.id === place.conversationId);
  return entry === undefined ? 'Konverzácia' : chatConversationTitle(entry.conversation);
};

export const searchesMail = ({ kind }: SearchPlace): boolean =>
  kind === 'mail' || kind === 'everything';

export const searchesChat = ({ kind }: SearchPlace): boolean => kind !== 'mail';

export const hasMailFilters = ({ scope, field, hasAttachment, unread }: SearchFilters): boolean =>
  scope === 'folder' || field !== null || hasAttachment || unread;
