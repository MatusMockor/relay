import type { ChatFile, ChatMessage } from '@relay/shared';
import type { AnchorRect, StrokeIconName } from '@relay/ui';
import { createContext, useContext } from 'react';

export interface MessageShortcut {
  readonly label: string;
  readonly icon: StrokeIconName;
  readonly key: string;
}

export interface MessageMenuExtension {
  readonly id: string;
  readonly label: string;
  readonly shortcut?: MessageShortcut;
  readonly run: (message: ChatMessage, anchor: AnchorRect) => void;
}

export interface VisibleExtension extends MessageMenuExtension {
  readonly shortcut: MessageShortcut;
}

export const visibleExtensions = (
  extensions: readonly MessageMenuExtension[],
): readonly VisibleExtension[] =>
  extensions.filter(
    (extension): extension is VisibleExtension => extension.shortcut !== undefined,
  );

export interface MessageActions {
  readonly openThread: (message: ChatMessage) => void;
  readonly pickReaction: (message: ChatMessage, anchor: AnchorRect) => void;
  readonly react: (message: ChatMessage, name: string, active: boolean) => void;
  readonly copy: (text: string) => void;
  readonly openInProvider: (message: ChatMessage) => void;
  readonly saveEdit: (message: ChatMessage, text: string) => Promise<void>;
  readonly remove: (message: ChatMessage) => void;
  readonly downloadFile: (message: ChatMessage, file: ChatFile) => Promise<void>;
}

export const MessageActionsContext = createContext<MessageActions | null>(null);

export const useMessageActions = (): MessageActions => {
  const value = useContext(MessageActionsContext);
  if (value === null) {
    throw new Error('MessageActionsContext chýba');
  }
  return value;
};
