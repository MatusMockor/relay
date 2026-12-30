import type { ChatConnectionId, ChatConversationId } from '@relay/shared';
import { create } from 'zustand';
import { type MentionText, NO_MENTIONS } from '../mentions/mention-text';
import { type ComposerDraft, type ComposerDrafts, localComposerDrafts } from './composer-drafts';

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

type Composers = Readonly<Record<string, ComposerState>>;

interface ComposerStore {
  readonly composers: Composers;
}

const isUnconfirmed = ({ send }: ComposerState): boolean =>
  send.kind === 'sending' || send.kind === 'uncertain';

const draftsOf = (composers: Composers): ComposerDrafts =>
  Object.fromEntries(
    Object.entries(composers)
      .filter(([, state]) => state.text !== '')
      .map(([key, state]): [string, ComposerDraft] => [
        key,
        {
          text: state.text,
          mentions: [...state.mentions],
          alsoInChannel: state.alsoInChannel,
          uncertain: isUnconfirmed(state),
        },
      ]),
  );

const restored = (drafts: ComposerDrafts): Composers =>
  Object.fromEntries(
    Object.entries(drafts).map(([key, { uncertain, ...draft }]) => [
      key,
      { ...draft, send: { kind: uncertain ? 'uncertain' : 'idle' } },
    ]),
  );

const useComposerStore = create<ComposerStore>(() => ({
  composers: restored(localComposerDrafts.read()),
}));

useComposerStore.subscribe(({ composers }, previous) => {
  if (composers === previous.composers) {
    return;
  }
  localComposerDrafts.write(draftsOf(composers));
});

export const composerKey = ({ conversationId, threadTs }: ComposerTarget): string =>
  threadTs === null ? conversationId : `${conversationId}#${threadTs}`;

const isBlank = (state: ComposerState): boolean =>
  state.text === '' && !state.alsoInChannel && state.send.kind === 'idle';

export const composerOf = (target: ComposerTarget): ComposerState =>
  useComposerStore.getState().composers[composerKey(target)] ?? EMPTY_COMPOSER;

export const patchComposer = (target: ComposerTarget, patch: Partial<ComposerState>): void => {
  const key = composerKey(target);
  useComposerStore.setState(({ composers }) => {
    const { [key]: current = EMPTY_COMPOSER, ...rest } = composers;
    const next = { ...current, ...patch };
    return { composers: isBlank(next) ? rest : { ...rest, [key]: next } };
  });
};

export const clearComposer = (target: ComposerTarget): void => {
  patchComposer(target, EMPTY_COMPOSER);
};

export const keepComposersOf = (connectionIds: readonly ChatConnectionId[]): void => {
  const { composers } = useComposerStore.getState();
  const kept = Object.entries(composers).filter(([key]) =>
    connectionIds.some((id) => key.startsWith(`${id}:`)),
  );
  if (kept.length === Object.keys(composers).length) {
    return;
  }
  useComposerStore.setState({ composers: Object.fromEntries(kept) });
};

export const useComposer = (target: ComposerTarget): ComposerState => {
  const key = composerKey(target);
  return useComposerStore((state) => state.composers[key] ?? EMPTY_COMPOSER);
};

export const resetComposers = (): void => {
  useComposerStore.setState({ composers: {} });
};
