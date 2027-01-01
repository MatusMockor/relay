import type { ChatMessage } from '@relay/shared';
import { type KeyboardEvent, type RefObject, useCallback, useRef } from 'react';
import type { ConversationEntry } from '../entries/conversation-entries';
import { type FeedFocus, hasModifier, useFeedFocus } from './use-feed-focus';

export type MessageCommandKeys = Readonly<
  Record<string, (message: ChatMessage, row: Element) => void>
>;

export interface MessageFocusOptions {
  readonly entries: readonly ConversationEntry[];
  readonly active: string | null;
  readonly setActive: (key: string) => void;
  readonly container: RefObject<HTMLElement | null>;
  readonly reveal: (index: number) => void;
  readonly commands: MessageCommandKeys;
}

export interface MessageFocus extends Pick<FeedFocus, 'tabStop' | 'focus'> {
  readonly onKey: (event: KeyboardEvent, message: ChatMessage) => void;
}

export const useMessageFocus = ({
  entries,
  active,
  setActive,
  container,
  reveal,
  commands,
}: MessageFocusOptions): MessageFocus => {
  const latest = useRef(commands);
  latest.current = commands;
  const {
    tabStop,
    focus,
    onKey: move,
  } = useFeedFocus({
    keys: entries.filter((entry) => entry.kind === 'message').map(({ key }) => key),
    active,
    setActive,
    container,
    reveal: (key) => {
      reveal(entries.findIndex((entry) => entry.key === key));
    },
  });
  const onKey = useCallback(
    (event: KeyboardEvent, message: ChatMessage) => {
      const command = latest.current[event.key.length === 1 ? event.key.toLowerCase() : event.key];
      if (command === undefined || event.shiftKey || hasModifier(event)) {
        move(event, message.id);
        return;
      }
      event.preventDefault();
      command(message, event.currentTarget);
    },
    [move],
  );
  return { tabStop, onKey, focus };
};
