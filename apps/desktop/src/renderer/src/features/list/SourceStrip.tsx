import { useChatConnections } from '@relay/client/react';
import type { ChatConnectionId } from '@relay/shared';
import { Button } from '@relay/ui';
import type { SourceFailure } from '../mail/use-folder-items';
import type { SourceId } from '../sources/merge-sources';
import { useChatOutage } from '../sources/use-chat-outage';

const FAILED: Readonly<Record<SourceId, string>> = {
  mail: 'Poštu sa nepodarilo načítať.',
  chat: 'Slack sa nepodarilo načítať.',
};

export function ChatOutageStrip({ connectionId }: { readonly connectionId: ChatConnectionId }) {
  const connection = useChatConnections().data?.find(({ id }) => id === connectionId);
  const outage = useChatOutage(connection);
  return outage === null ? null : (
    <div className="src-strip" role="status">
      <span>{outage}</span>
    </div>
  );
}

export function SourceStrips({ failures }: { readonly failures: readonly SourceFailure[] }) {
  return failures.map(({ id, retry }) => (
    <div key={id} className="src-strip" role="status">
      <span>{FAILED[id]}</span>
      <Button onClick={retry}>Skúsiť znova</Button>
    </div>
  ));
}
