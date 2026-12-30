import type { ChatMessage } from '@relay/shared';
import { type KeyboardEvent, type RefObject, useCallback, useLayoutEffect, useRef } from 'react';
import type { ConversationEntry, MessageEntry } from '../entries/conversation-entries';

const STEPS: Readonly<Record<string, number>> = { ArrowDown: 1, ArrowUp: -1 };

const messagesOf = (entries: readonly ConversationEntry[]): readonly MessageEntry[] =>
  entries.filter((entry) => entry.kind === 'message');

const targetOf = (
  key: string,
  messages: readonly MessageEntry[],
  current: string,
): MessageEntry | undefined => {
  if (key === 'Home') {
    return messages[0];
  }
  if (key === 'End') {
    return messages.at(-1);
  }
  const step = STEPS[key];
  if (step === undefined) {
    return undefined;
  }
  const index = messages.findIndex((entry) => entry.key === current);
  return messages[Math.min(Math.max(index + step, 0), messages.length - 1)];
};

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

export interface MessageFocus {
  readonly tabStop: string | null;
  readonly onKey: (event: KeyboardEvent, message: ChatMessage) => void;
  readonly focus: (key: string) => void;
}

export const useMessageFocus = (options: MessageFocusOptions): MessageFocus => {
  const latest = useRef(options);
  latest.current = options;
  const { entries, container, active } = options;
  const pending = useRef<string | null>(null);
  const messages = messagesOf(entries);
  const known = messages.some((entry) => entry.key === active);
  const tabStop = known ? active : (messages.at(-1)?.key ?? null);
  useLayoutEffect(() => {
    const key = pending.current;
    if (key === null) {
      return;
    }
    const target = [
      ...(container.current?.querySelectorAll<HTMLElement>('[data-message]') ?? []),
    ].find((element) => element.dataset.message === key);
    if (target === undefined) {
      return;
    }
    pending.current = null;
    target.focus({ preventScroll: true });
  });
  const onKey = useCallback((event: KeyboardEvent, message: ChatMessage) => {
    if (event.metaKey || event.ctrlKey || event.altKey) {
      return;
    }
    const { entries: all, setActive, reveal, commands } = latest.current;
    const command = commands[event.key.length === 1 ? event.key.toLowerCase() : event.key];
    if (command !== undefined && !event.shiftKey) {
      event.preventDefault();
      command(message, event.currentTarget);
      return;
    }
    const target = targetOf(event.key, messagesOf(all), message.id);
    if (target === undefined) {
      return;
    }
    event.preventDefault();
    pending.current = target.key;
    setActive(target.key);
    reveal(all.indexOf(target));
  }, []);
  const focus = useCallback((key: string) => {
    pending.current = key;
    latest.current.setActive(key);
  }, []);
  return { tabStop, onKey, focus };
};
