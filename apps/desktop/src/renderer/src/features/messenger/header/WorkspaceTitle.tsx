import type { ChatConnection } from '@relay/shared';
import { Status } from '@relay/ui';
import { useChatOutage } from '../../sources/use-chat-outage';
import { connectionState } from './connection-state';
import { SlackLogo } from './SlackLogo';

export function WorkspaceTitle({ connection }: { readonly connection: ChatConnection }) {
  const { tone, label } = connectionState(connection, useChatOutage(connection));
  return (
    <span className="cm-ws">
      <SlackLogo />
      <span className="cm-ws-n" title={connection.workspaceName}>
        {connection.workspaceName}
      </span>
      <Status tone={tone} label={label} />
    </span>
  );
}
