import type { ChatMessage, ContextMenuItem } from '@relay/shared';
import { editableText } from './editable-text';
import type { MessageMenuExtension } from './message-actions';

export type MessageMenuId =
  | 'reply'
  | 'react'
  | 'copy'
  | 'open'
  | 'edit'
  | 'editInProvider'
  | 'remove';

export interface MessageMenuInput {
  readonly message: ChatMessage;
  readonly canWrite: boolean;
  readonly inThread: boolean;
  readonly extensions: readonly MessageMenuExtension[];
}

const EXTENSION_PREFIX = 'ext:';
const SEPARATOR: ContextMenuItem = { type: 'separator' };

const entry = (id: string, label: string): ContextMenuItem => ({
  type: 'item',
  id,
  label,
  enabled: true,
});

export const extensionMenuId = (extension: MessageMenuExtension): string =>
  `${EXTENSION_PREFIX}${extension.id}`;

export const threadLabel = (message: ChatMessage, canWrite: boolean): string | null => {
  if (message.isSystem) {
    return null;
  }
  if (canWrite) {
    return 'Odpovedať vo vlákne';
  }
  return message.replyCount > 0 || message.threadTs !== null ? 'Zobraziť vlákno' : null;
};

const isManageable = (message: ChatMessage, canWrite: boolean): boolean =>
  canWrite && message.isOwn && !message.isSystem;

const editEntry = (message: ChatMessage): ContextMenuItem =>
  editableText(message) === null
    ? entry('editInProvider', 'Upraviť v Slacku')
    : entry('edit', 'Upraviť');

const group = (items: readonly (ContextMenuItem | null)[]): readonly ContextMenuItem[] =>
  items.filter((item) => item !== null);

const withSeparators = (
  groups: readonly (readonly ContextMenuItem[])[],
): readonly ContextMenuItem[] =>
  groups
    .filter((items) => items.length > 0)
    .flatMap((items, index) => (index === 0 ? items : [SEPARATOR, ...items]));

export const messageMenuItems = ({
  message,
  canWrite,
  inThread,
  extensions,
}: MessageMenuInput): readonly ContextMenuItem[] => {
  const thread = inThread ? null : threadLabel(message, canWrite);
  return withSeparators([
    group([
      thread === null ? null : entry('reply', thread),
      canWrite && !message.isSystem ? entry('react', 'Pridať reakciu') : null,
    ]),
    group([
      message.text === '' ? null : entry('copy', 'Kopírovať'),
      entry('open', 'Otvoriť v Slacku'),
    ]),
    message.isSystem
      ? []
      : extensions.map((extension) => entry(extensionMenuId(extension), extension.label)),
    isManageable(message, canWrite) ? [editEntry(message), entry('remove', 'Vymazať…')] : [],
  ]);
};
