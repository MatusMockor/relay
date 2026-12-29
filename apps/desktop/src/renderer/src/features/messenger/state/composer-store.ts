import type { ChatConversationId } from '@relay/shared';
import { create } from 'zustand';

export interface ComposerTarget {
  readonly conversationId: ChatConversationId;
  readonly threadTs: string | null;
}

export type SendState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'sending' }
  | { readonly kind: 'uncertain' }
  | { readonly kind: 'failed'; readonly message: string };

export interface ComposerState {
  readonly text: string;
  readonly alsoInChannel: boolean;
  readonly send: SendState;
}

export const EMPTY_COMPOSER: ComposerState = {
  text: '',
  alsoInChannel: false,
  send: { kind: 'idle' },
};

interface ComposerStore {
  readonly composers: Readonly<Record<string, ComposerState>>;
}

const useComposerStore = create<ComposerStore>(() => ({ composers: {} }));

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

export const useComposer = (target: ComposerTarget): ComposerState => {
  const key = composerKey(target);
  return useComposerStore((state) => state.composers[key] ?? EMPTY_COMPOSER);
};

export const resetComposers = (): void => {
  useComposerStore.setState({ composers: {} });
};
