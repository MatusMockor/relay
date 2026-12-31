import { describeError } from '@relay/client';
import { useChatConnections, useDisconnectChat } from '@relay/client/react';
import type { ChatConnection } from '@relay/shared';
import { Button, ConfirmDialog } from '@relay/ui';
import { useState } from 'react';
import { useServices } from '../../../data/hooks/services-context';
import { useSourceVisible } from '../../../data/hooks/use-source-visibility';
import { showToast } from '../../../state/toast-store';
import { openSourceSettings, openSourceSetup } from '../../connect/source-connection';
import { SLACK_LOCAL_ONLY } from '../../connect/use-source-states';
import { ConnectSlackForm } from '../messenger/ConnectSlackForm';
import { SlackConnectionCard } from '../messenger/SlackConnectionCard';
import { SectionHeader } from '../SectionHeader';
import { SettingsGroup } from '../SettingsGroup';
import { SourceOff } from '../SourceOff';

function SlackSettings({ adding }: { readonly adding: boolean }) {
  const connections = useChatConnections();
  const disconnect = useDisconnectChat();
  const [reconnecting, setReconnecting] = useState<ChatConnection | null>(null);
  const [removing, setRemoving] = useState<ChatConnection | null>(null);
  const [closed, setClosed] = useState(false);
  const list = connections.data ?? [];
  const empty = connections.isSuccess && list.length === 0;
  const close = () => {
    setReconnecting(null);
    setClosed(true);
    openSourceSettings('slack');
  };
  const confirmRemove = (target: ChatConnection) => {
    setRemoving(null);
    disconnect.mutate(target.id, {
      onSuccess: () => {
        showToast(`Pracovný priestor ${target.workspaceName} je odpojený`);
      },
      onError: (error) => {
        showToast(describeError(error));
      },
    });
  };
  return (
    <>
      <SectionHeader title="Slack">
        Kanály, súkromné kanály a priame správy z tvojich pracovných priestorov priamo v Relay.
      </SectionHeader>
      {connections.isError ? (
        <p className="ts-err" role="alert">
          {describeError(connections.error)}
        </p>
      ) : null}
      {list.length === 0 ? null : <SettingsGroup title="Pripojené pracovné priestory" />}
      {list.map((connection) => (
        <SlackConnectionCard
          key={connection.id}
          connection={connection}
          onReconnect={() => {
            setReconnecting(connection);
          }}
          onDisconnect={setRemoving}
        />
      ))}
      <SettingsGroup
        title={
          reconnecting === null
            ? 'Pripojiť pracovný priestor'
            : `Znova pripojiť ${reconnecting.workspaceName}`
        }
      />
      {adding || empty || reconnecting !== null ? (
        <ConnectSlackForm
          key={reconnecting?.id ?? 'new'}
          focusFirst={adding || reconnecting !== null}
          reconnecting={reconnecting}
          onDone={close}
          onCancel={empty ? undefined : close}
        />
      ) : (
        <Button
          variant="primary"
          autoFocus={closed}
          onClick={() => {
            openSourceSetup('slack');
          }}
        >
          {list.length === 0 ? 'Pripojiť pracovný priestor' : 'Pripojiť ďalší pracovný priestor'}
        </Button>
      )}
      {removing === null ? null : (
        <ConfirmDialog
          title={`Odpojiť ${removing.workspaceName}?`}
          text="Konverzácie z tohto pracovného priestoru zmiznú z Relay a uložené tokeny sa vymažú. V Slacku sa nič nezmení."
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

export function MessengerSection({ adding }: { readonly adding: boolean }) {
  const { chat } = useServices();
  const visible = useSourceVisible('slack');
  if (chat === undefined) {
    return <SectionHeader title="Slack">{SLACK_LOCAL_ONLY}</SectionHeader>;
  }
  return visible ? (
    <SlackSettings adding={adding} />
  ) : (
    <SourceOff title="Slack" sources={['slack']} />
  );
}
