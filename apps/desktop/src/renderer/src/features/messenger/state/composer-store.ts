import type { ChatConnectionId, ChatConversationId } from '@relay/shared';
import { type MentionText, NO_MENTIONS } from '../mentions/mention-text';
import { type ComposerDraft, localComposerDrafts } from './composer-drafts';
import { createDraftStore } from './keyed-drafts';

export interface ComposerTarget {
  readonly conversationId: ChatConversationId;
  readonly threadTs: string | null;
}

export type SendState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'sending' }
  | { readonly kind: 'uncertain' }
  | { readonly kind: 'failed'; readonly message: string };

export interface ComposerState extends MentionText {
  readonly alsoInChannel: boolean;
  readonly send: SendState;
}

export const EMPTY_COMPOSER: ComposerState = {
  text: '',
  mentions: NO_MENTIONS,
  alsoInChannel: false,
  send: { kind: 'idle' },
};

const isUnconfirmed = ({ send }: ComposerState): boolean =>
  send.kind === 'sending' || send.kind === 'uncertain';

const draftOf = (state: ComposerState): ComposerDraft | null =>
  state.text === ''
    ? null
    : {
        text: state.text,
        mentions: [...state.mentions],
        alsoInChannel: state.alsoInChannel,
        uncertain: isUnconfirmed(state),
      };

const composers = createDraftStore<ComposerState, ComposerDraft>({
  empty: EMPTY_COMPOSER,
  storage: localComposerDrafts,
  isBlank: (state) => state.text === '' && !state.alsoInChannel && state.send.kind === 'idle',
  toDraft: draftOf,
  fromDraft: ({ uncertain, ...draft }) => ({
    ...draft,
    send: { kind: uncertain ? 'uncertain' : 'idle' },
  }),
});

export const composerKey = ({ conversationId, threadTs }: ComposerTarget): string =>
  threadTs === null ? conversationId : `${conversationId}#${threadTs}`;

export const composerOf = (target: ComposerTarget): ComposerState =>
  composers.of(composerKey(target));

export const patchComposer = (target: ComposerTarget, patch: Partial<ComposerState>): void => {
  composers.patch(composerKey(target), patch);
};

export const clearComposer = (target: ComposerTarget): void => {
  patchComposer(target, EMPTY_COMPOSER);
};

export const keepComposersOf = (connectionIds: readonly ChatConnectionId[]): void => {
  composers.keepOnly((key) => connectionIds.some((id) => key.startsWith(`${id}:`)));
};

export const useComposer = (target: ComposerTarget): ComposerState =>
  composers.use(composerKey(target));

export const resetComposers = composers.reset;
