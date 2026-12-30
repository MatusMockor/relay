import { describeError } from '@relay/client';
import { useUpdateChatConnection } from '@relay/client/react';
import type { ChatConnection, ChatConnectionStatus } from '@relay/shared';
import { Button, Segmented, Status, type StatusTone, Switch } from '@relay/ui';
import { showToast } from '../../../state/toast-store';
import { CHAT_SILENT_TEXT } from '../../sources/use-chat-outage';
import { SettingRow } from '../SettingRow';
import { ConversationPicker } from './ConversationPicker';

const STATUS: Readonly<Record<ChatConnectionStatus, readonly [StatusTone, string]>> = {
  connecting: ['busy', 'Pripája sa…'],
  ok: ['ok', 'Pripojené'],
  error: ['bad', 'Chyba'],
};

const LATE = ['warn', 'Správy meškajú'] as const;

type Shown = 'all' | 'picked';

const SHOWN = [
  { value: 'all', label: 'Všetky' },
  { value: 'picked', label: 'Len vybrané' },
] as const;

export interface SlackConnectionCardProps {
  readonly connection: ChatConnection;
  readonly onReconnect: () => void;
  readonly onDisconnect: (connection: ChatConnection) => void;
}

export function SlackConnectionCard({
  connection,
  onReconnect,
  onDisconnect,
}: SlackConnectionCardProps) {
  const update = useUpdateChatConnection();
  const silent = connection.liveSilent === true;
  const [tone, status] = silent ? LATE : STATUS[connection.status];
  const change = (patch: { readonly agentAccess?: boolean; readonly showAll?: boolean }) => {
    update.mutate(
      { id: connection.id, ...patch },
      {
        onError: (error) => {
          showToast(describeError(error));
        },
      },
    );
  };
  return (
    <section className="chat-conn" aria-label={`Slack ${connection.workspaceName}`}>
      <div className="srow">
        <div className="l">
          <b>{connection.workspaceName}</b>
          <span>
            {new URL(connection.workspaceUrl).host} · {connection.selfName}
          </span>
          {connection.status === 'error' && connection.lastError !== null ? (
            <span className="ts-conn-err">{connection.lastError}</span>
          ) : null}
          {silent ? <span className="ts-conn-err">{CHAT_SILENT_TEXT}</span> : null}
          {connection.canWrite ? null : (
            <span>Len na čítanie. Token nemá oprávnenie chat:write.</span>
          )}
        </div>
        <div className="r">
          <Status tone={tone} label={status} />
          <Button
            variant={connection.status === 'error' ? 'primary' : 'default'}
            aria-label={`Znova pripojiť ${connection.workspaceName}`}
            onClick={onReconnect}
          >
            Znova pripojiť
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              onDisconnect(connection);
            }}
          >
            Odpojiť
          </Button>
        </div>
      </div>
      <SettingRow
        title="Zobrazené konverzácie"
        description="Platí pre bočný panel aj pre Všetky správy."
      >
        <Segmented<Shown>
          label={`Zobrazené konverzácie v ${connection.workspaceName}`}
          value={connection.showAll ? 'all' : 'picked'}
          options={SHOWN}
          onChange={(shown) => {
            change({ showAll: shown === 'all' });
          }}
        />
      </SettingRow>
      {connection.showAll ? null : <ConversationPicker connection={connection} />}
      <SettingRow
        title="Prístup pre agentov"
        description="Agenti môžu čítať a prehľadávať správy z tohto pracovného priestoru."
      >
        <Switch
          label={`Prístup pre agentov k ${connection.workspaceName}`}
          checked={connection.agentAccess}
          onChange={(agentAccess) => {
            change({ agentAccess });
          }}
        />
      </SettingRow>
    </section>
  );
}
