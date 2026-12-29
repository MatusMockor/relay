import { chatConversationUrl, isChatUnread } from '@relay/client';
import { Icon, TooltipButton } from '@relay/ui';
import { useAppContext } from '../../data/hooks/services-context';
import type { ConversationItem } from '../mail/list-items';
import { useMailCommands } from '../mail/MailActionsProvider';

export function ConversationActions({ item }: { readonly item: ConversationItem }) {
  const { platform } = useAppContext();
  const { conversation } = useMailCommands();
  const readable = item.connection.canWrite && isChatUnread(item.conversation);
  return (
    <>
      {readable ? (
        <TooltipButton
          className="act"
          tip="Označiť ako prečítané"
          shortcut={['E']}
          aria-label="Označiť ako prečítané"
          data-action="read"
          onClick={(event) => {
            event.stopPropagation();
            conversation.markRead(item);
          }}
        >
          <Icon name="check" />
        </TooltipButton>
      ) : null}
      <TooltipButton
        className="act"
        tip="Otvoriť v Slacku"
        aria-label="Otvoriť v Slacku"
        data-action="external"
        onClick={(event) => {
          event.stopPropagation();
          platform.openExternal(chatConversationUrl(item));
        }}
      >
        <Icon name="external" />
      </TooltipButton>
    </>
  );
}
