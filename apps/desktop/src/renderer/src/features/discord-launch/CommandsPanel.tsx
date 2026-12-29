import type { DiscordLaunchApplication, DiscordLaunchRegistration } from '@relay/shared';
import { Button, ConfirmDialog } from '@relay/ui';
import { useState } from 'react';
import { useAppContext } from '../../data/hooks/services-context';
import { SettingRow } from '../settings/SettingRow';
import type { DiscordLaunchClient } from './discord-launch-client';
import { TaskFailure } from './TaskFailure';
import { useTask } from './use-task';
import { VERIFY_FAILURES } from './verification-labels';

const TITLE = 'Príkazy v Discorde';

export interface CommandsPanelProps {
  readonly client: Pick<DiscordLaunchClient, 'registerCommands'>;
  readonly application: DiscordLaunchApplication;
}

const registeredText = ({ commands }: DiscordLaunchRegistration & { status: 'registered' }) =>
  `Zaregistrované: ${commands.join(', ')}. Reštartuj Discord, aby sa zobrazili.`;

export function CommandsPanel({ client, application }: CommandsPanelProps) {
  const { platform } = useAppContext();
  const task = useTask();
  const [asking, setAsking] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const warning = `Registrácia nahradí všetky príkazy aplikácie ${application.name}.`;
  const register = () => {
    setAsking(false);
    setDone(null);
    void task.run(async () => {
      const result = await client.registerCommands();
      if (result.status === 'failed') {
        return VERIFY_FAILURES[result.reason];
      }
      setDone(registeredText(result));
      return null;
    });
  };
  return (
    <>
      <SettingRow
        title={application.commandsRegistered ? `${TITLE} sú zaregistrované` : TITLE}
        description={`${warning} Použi aplikáciu vytvorenú iba pre túto službu.`}
      >
        <Button
          disabled={task.pending}
          onClick={() => {
            setAsking(true);
          }}
        >
          {task.pending ? 'Registrujem…' : 'Zaregistrovať príkazy'}
        </Button>
      </SettingRow>
      <TaskFailure failure={task.failure} />
      {done === null ? null : (
        <p className="dl-ok" role="status">
          {done}
        </p>
      )}
      <SettingRow
        title="Pridanie k tvojmu účtu"
        description="Príkazy uvidíš až po pridaní aplikácie. Ak to pri vypnutom Public Bot zlyhá, zapni ho, aplikáciu pridaj a znova ho vypni."
      >
        <Button
          onClick={() => {
            platform.openExternal(application.installUrl);
          }}
        >
          Pridať do Discordu
        </Button>
      </SettingRow>
      {asking ? (
        <ConfirmDialog
          title="Zaregistrovať príkazy?"
          text={`${warning} Ak ju používa aj niečo iné, jeho príkazy zmiznú.`}
          confirmLabel="Zaregistrovať"
          onCancel={() => {
            setAsking(false);
          }}
          onConfirm={register}
        />
      ) : null}
    </>
  );
}
