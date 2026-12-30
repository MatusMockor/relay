import { chatConversationTitle, chatEntryMatches, describeError } from '@relay/client';
import { useChatConversations, useSetChatConversationVisible } from '@relay/client/react';
import type { ChatConnection, ChatConversation } from '@relay/shared';
import { Field, Switch } from '@relay/ui';
import { useState } from 'react';
import { ConversationName } from '../../sources/ConversationName';
import { showToast } from '../../../state/toast-store';

const byTitle = (left: ChatConversation, right: ChatConversation): number =>
  chatConversationTitle(left).localeCompare(chatConversationTitle(right), 'sk');

export function ConversationPicker({ connection }: { readonly connection: ChatConnection }) {
  const conversations = useChatConversations();
  const setVisible = useSetChatConversationVisible();
  const [query, setQuery] = useState('');
  const own = (conversations.data ?? []).filter(
    (conversation) => conversation.connectionId === connection.id && !conversation.archived,
  );
  const found = own
    .filter((conversation) => chatEntryMatches({ connection, conversation }, query))
    .sort(byTitle);
  return (
    <div className="chat-pick">
      <Field
        label="Hľadať konverzáciu"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
        }}
      />
      <ul aria-label={`Zobrazené konverzácie, ${connection.workspaceName}`}>
        {found.map((conversation) => {
          const title = chatConversationTitle(conversation);
          return (
            <li key={conversation.id}>
              <ConversationName conversation={conversation} />
              <Switch
                label={`Zobraziť ${title}`}
                checked={conversation.visible}
                onChange={(visible) => {
                  setVisible.mutate(
                    { id: conversation.id, visible },
                    {
                      onError: (error) => {
                        showToast(describeError(error));
                      },
                    },
                  );
                }}
              />
            </li>
          );
        })}
      </ul>
      {found.length === 0 ? <p className="src-note">Nič sa nenašlo.</p> : null}
    </div>
  );
}
