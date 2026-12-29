import type { ChatMessage } from '@relay/shared';
import { type AnchorRect, ConfirmDialog } from '@relay/ui';
import { type ReactNode, useMemo, useState } from 'react';
import { EmojiPicker } from '../../emoji/EmojiPicker';
import { useMessenger } from '../state/messenger-context';
import { type MessageActions, MessageActionsContext } from './message-actions';
import { useMessageCommands } from './use-message-commands';

interface ReactionPick {
  readonly message: ChatMessage;
  readonly anchor: AnchorRect;
}

export interface MessageActionsProviderProps {
  readonly onOpenThread: (message: ChatMessage) => void;
  readonly children: ReactNode;
}

const hasOwnReaction = (message: ChatMessage, name: string): boolean =>
  message.reactions.some((reaction) => reaction.name === name && reaction.mine);

export function MessageActionsProvider({ onOpenThread, children }: MessageActionsProviderProps) {
  const { customEmoji } = useMessenger();
  const commands = useMessageCommands();
  const [picking, setPicking] = useState<ReactionPick | null>(null);
  const [removing, setRemoving] = useState<ChatMessage | null>(null);
  const actions = useMemo<MessageActions>(
    () => ({
      ...commands,
      openThread: onOpenThread,
      pickReaction: (message, anchor) => {
        setPicking({ message, anchor });
      },
      remove: setRemoving,
    }),
    [commands, onOpenThread],
  );
  return (
    <MessageActionsContext value={actions}>
      {children}
      {picking === null ? null : (
        <EmojiPicker
          anchor={picking.anchor}
          customEmoji={customEmoji}
          onPick={(name) => {
            if (!hasOwnReaction(picking.message, name)) {
              commands.react(picking.message, name, true);
            }
          }}
          onClose={() => {
            setPicking(null);
          }}
        />
      )}
      {removing === null ? null : (
        <ConfirmDialog
          title="Vymazať správu?"
          text="Správa zmizne zo Slacku všetkým. Nedá sa to vrátiť."
          confirmLabel="Vymazať"
          onConfirm={() => {
            setRemoving(null);
            commands.remove(removing);
          }}
          onCancel={() => {
            setRemoving(null);
          }}
        />
      )}
    </MessageActionsContext>
  );
}
