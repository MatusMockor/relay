import type { ChatMessage } from '@relay/shared';
import { rectOf } from '../../folders/rect';
import { focusThreadComposer } from '../composer/focus-composer';
import {
  type MessageMenuExtension,
  useMessageActions,
  visibleExtensions,
} from '../message/message-actions';
import { isBeingEdited } from '../state/edited-messages';
import type { MessageCommandKeys } from './use-message-focus';

export const useMessageCommandKeys = (
  inThread: boolean,
  extensions: readonly MessageMenuExtension[],
): MessageCommandKeys => {
  const { openThread } = useMessageActions();
  const open = (message: ChatMessage) => {
    if (inThread || message.isSystem) {
      return;
    }
    openThread(message);
  };
  const runs = visibleExtensions(extensions).map(
    ({ shortcut, run }) =>
      [
        shortcut.key,
        (message: ChatMessage, row: Element) => {
          if (!message.isSystem && !isBeingEdited(message.id)) {
            run(message, rectOf(row));
          }
        },
      ] as const,
  );
  return {
    ...Object.fromEntries(runs),
    Enter: open,
    r: inThread ? focusThreadComposer : open,
  };
};
