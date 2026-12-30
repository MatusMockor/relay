import { describeError } from '@relay/client';
import { useChatConnections, useChatEnabled, useDisconnectChat } from '@relay/client/react';
import type { ChatConnection } from '@relay/shared';
import { Button, ConfirmDialog } from '@relay/ui';
import { useState } from 'react';
import { useServices } from '../../../data/hooks/services-context';
import { showToast } from '../../../state/toast-store';
import { ConnectSlackForm } from '../messenger/ConnectSlackForm';
import { SlackConnectionCard } from '../messenger/SlackConnectionCard';
import { SectionHeader } from '../SectionHeader';
import { SettingsGroup } from '../SettingsGroup';
import { SourceOff } from '../SourceOff';

function SlackSettings() {
  const connections = useChatConnections();
  const disconnect = useDisconnectChat();
  const [connecting, setConnecting] = useState(false);
  const [removing, setRemoving] = useState<ChatConnection | null>(null);
  const list = connections.data ?? [];
  const empty = connections.isSuccess && list.length === 0;
  const close = () => {
    setConnecting(false);
  };
  const confirmRemove = (target: ChatConnection) => {
    setRemoving(null);
    disconnect.mutate(target.id, {
      onSuccess: () => {
        showToast(`Workspace ${target.workspaceName} je odpojený`);
      },
      onError: (error) => {
        showToast(describeError(error));
      },
    });
  };
  return (
    <>
      <SectionHeader title="Slack">
        Kanály, súkromné kanály a priame správy z tvojich workspace priamo v Relay.
      </SectionHeader>
      {connections.isError ? (
        <p className="ts-err" role="alert">
          {describeError(connections.error)}
        </p>
      ) : null}
      {list.length === 0 ? null : <SettingsGroup title="Pripojené workspace" />}
      {list.map((connection) => (
        <SlackConnectionCard
          key={connection.id}
          connection={connection}
          onReconnect={() => {
            setConnecting(true);
          }}
          onDisconnect={setRemoving}
        />
      ))}
      <SettingsGroup title="Pripojiť workspace" />
      {connecting || empty ? (
        <ConnectSlackForm onDone={close} onCancel={empty ? undefined : close} />
      ) : (
        <Button
          variant="primary"
          onClick={() => {
            setConnecting(true);
          }}
        >
          Pripojiť workspace
        </Button>
      )}
      {removing === null ? null : (
        <ConfirmDialog
          title={`Odpojiť ${removing.workspaceName}?`}
          text="Konverzácie z tohto workspace zmiznú z Relay a uložené tokeny sa vymažú. V Slacku sa nič nezmení."
          confirmLabel="Odpojiť"
          onCancel={() => {
            setRemoving(null);
          }}
          onConfirm={() => {
            confirmRemove(removing);
          }}
        />
      )}
    </>
  );
}

export function MessengerSection() {
  const { chat } = useServices();
  const enabled = useChatEnabled();
  if (chat === undefined) {
    return (
      <SectionHeader title="Slack">
        Slack funguje len v lokálnom režime. V režime so serverom ho Relay nečíta.
      </SectionHeader>
    );
  }
  return enabled ? <SlackSettings /> : <SourceOff title="Slack" sources={['slack']} />;
}
