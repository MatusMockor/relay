import type { DiscordLaunchState } from '@relay/shared';
import { Button, Switch } from '@relay/ui';
import { SettingRow } from '../settings/SettingRow';
import type { DiscordLaunchClient } from './discord-launch-client';
import { SERVICE_STATES, serviceDescription, timeText } from './service-labels';
import { TaskFailure } from './TaskFailure';
import { useSlowConnection } from './use-slow-connection';
import { useTask } from './use-task';

const SWITCH_LABEL = 'Spúšťanie z Discordu';

const NOT_SET_UP = 'Najprv nižšie over token bota a potvrď aplikáciu.';
const PURPOSE = 'Služba beží na pozadí, iba kým beží Relay.';

export interface ServicePanelProps {
  readonly client: Pick<DiscordLaunchClient, 'setEnabled' | 'restart'>;
  readonly state: DiscordLaunchState;
}

export function ServicePanel({ client, state }: ServicePanelProps) {
  const task = useTask();
  const { application, enabled, service } = state;
  const isSlow = useSlowConnection(service);
  const run = (change: () => Promise<unknown>) => {
    void task.run(async () => {
      await change();
      return null;
    });
  };
  return (
    <>
      <SettingRow title={SWITCH_LABEL} description={application === null ? NOT_SET_UP : PURPOSE}>
        <Switch
          label={SWITCH_LABEL}
          checked={enabled}
          disabled={task.pending || (application === null && !enabled)}
          onChange={(next) => {
            run(() => client.setEnabled(next));
          }}
        />
      </SettingRow>
      <SettingRow title="Stav" description={serviceDescription(service, isSlow)}>
        <span className="dl-state" role="status">
          <i className={`dl-dot dl-dot-${service.state}`} aria-hidden="true" />
          {SERVICE_STATES[service.state]}
        </span>
        {service.state === 'error' ? (
          <Button
            disabled={task.pending}
            onClick={() => {
              run(() => client.restart());
            }}
          >
            Skúsiť znova
          </Button>
        ) : null}
      </SettingRow>
      {service.lastProblem === null ? null : (
        <SettingRow
          title="Posledná chyba"
          description={`${timeText(service.lastProblem.at)}: ${service.lastProblem.message}`}
        />
      )}
      <TaskFailure failure={task.failure} />
    </>
  );
}
