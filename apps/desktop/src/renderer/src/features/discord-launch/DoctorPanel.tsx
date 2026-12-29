import type { DiscordLaunchCheck } from '@relay/shared';
import { Button } from '@relay/ui';
import { useState } from 'react';
import { SettingRow } from '../settings/SettingRow';
import type { DiscordLaunchClient } from './discord-launch-client';
import { TaskFailure } from './TaskFailure';
import { useTask } from './use-task';

const STATUS_NAMES: Readonly<Record<DiscordLaunchCheck['status'], string>> = {
  ok: 'V poriadku',
  warning: 'Pozor',
  failed: 'Chyba',
};

export function DoctorPanel({ client }: { readonly client: Pick<DiscordLaunchClient, 'doctor'> }) {
  const task = useTask();
  const [checks, setChecks] = useState<readonly DiscordLaunchCheck[]>([]);
  const check = () => {
    setChecks([]);
    void task.run(async () => {
      setChecks(await client.doctor());
      return null;
    });
  };
  return (
    <>
      <SettingRow
        title="Kontrola"
        description="Overí databázu, token bota, prihlásenie do T3 Code a stroje. Nič nezmení."
      >
        <Button disabled={task.pending} onClick={check}>
          {task.pending ? 'Kontrolujem…' : 'Skontrolovať'}
        </Button>
      </SettingRow>
      <TaskFailure failure={task.failure} />
      {checks.length === 0 ? null : (
        <ul className="dl-list" aria-label="Výsledok kontroly">
          {checks.map(({ detail, name, status }) => (
            <li key={name}>
              <span className={`dl-check dl-check-${status}`}>{STATUS_NAMES[status]}</span>
              <span>
                <b>{name}</b>: {detail}
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
