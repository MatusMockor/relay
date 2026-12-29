import type { ChatMessage } from '@relay/shared';
import type { AnchorRect } from '@relay/ui';
import { useAppContext } from '../../../data/hooks/services-context';
import { useMessenger } from '../state/messenger-context';
import { type MessageMenuExtension, useMessageActions } from './message-actions';
import { extensionMenuId, messageMenuItems, type MessageMenuId } from './message-menu-items';

export interface MessageMenuOptions {
  readonly message: ChatMessage;
  readonly inThread: boolean;
  readonly extensions: readonly MessageMenuExtension[];
  readonly onEdit: () => void;
}

export type OpenMessageMenu = (anchor: AnchorRect, selection: string) => void;

export const useMessageMenu = ({
  message,
  inThread,
  extensions,
  onEdit,
}: MessageMenuOptions): OpenMessageMenu => {
  const { platform } = useAppContext();
  const { connection } = useMessenger();
  const actions = useMessageActions();
  return (anchor, selection) => {
    const handlers: Readonly<Record<MessageMenuId, () => void>> = {
      reply: () => {
        actions.openThread(message);
      },
      react: () => {
        actions.pickReaction(message, anchor);
      },
      copy: () => {
        actions.copy(selection === '' ? message.text : selection);
      },
      open: () => {
        actions.openInProvider(message);
      },
      edit: onEdit,
      editInProvider: () => {
        actions.openInProvider(message);
      },
      remove: () => {
        actions.remove(message);
      },
    };
    const extensionHandlers = extensions.map(
      (extension) =>
        [
          extensionMenuId(extension),
          () => {
            extension.run(message, anchor);
          },
        ] as const,
    );
    const runs = new Map<string, () => void>([...Object.entries(handlers), ...extensionHandlers]);
    const items = messageMenuItems({
      message,
      canWrite: connection.canWrite,
      inThread,
      extensions,
    });
    void platform
      .showContextMenu({
        items: [...items],
        x: Math.round(anchor.left),
        y: Math.round(anchor.bottom),
      })
      .then((id) => {
        if (id === null) {
          return;
        }
        runs.get(id)?.();
      });
  };
};
