import { Icon } from '@relay/ui';
import { startNewConversation, useConversation } from './chat-store';
import type { ChatContext } from './use-chat-context';

export function ChatHeader({ context }: { readonly context: ChatContext }) {
  const started = useConversation(context.key).turns.length > 0;
  return (
    <div className="chat-ctx">
      <span
        className="ctx"
        role="group"
        title={context.label}
        aria-label={`Kontext: ${context.label}`}
      >
        <Icon name="inbox" size={13} />
        <b>{context.label}</b>
      </span>
      {started ? (
        <button
          type="button"
          className="chat-new"
          title="Začať odznova, doterajší rozhovor sa vymaže"
          onClick={() => {
            startNewConversation(context.key);
            document.getElementById('chat-q')?.focus();
          }}
        >
          Nový rozhovor
        </button>
      ) : null}
    </div>
  );
}
