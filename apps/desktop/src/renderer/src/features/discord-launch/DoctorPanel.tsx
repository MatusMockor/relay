import type { DiscordLaunchCheck } from '@relay/shared';
import { Button } from '@relay/ui';
import { useState } from 'react';
import { SettingRow } from '../settings/SettingRow';
import { useAppContext } from '../../data/hooks/services-context';
import type { DiscordLaunchClient } from './discord-launch-client';
import { timeText } from './service-labels';
import { TaskFailure } from './TaskFailure';
import { useTask } from './use-task';

const STATUS_NAMES: Readonly<Record<DiscordLaunchCheck['status'], string>> = {
  ok: 'V poriadku',
  warning: 'Pozor',
  failed: 'Chyba',
};

interface CheckResult {
  readonly at: string;
  readonly checks: readonly DiscordLaunchCheck[];
}

export function DoctorPanel({ client }: { readonly client: Pick<DiscordLaunchClient, 'doctor'> }) {
  const { now } = useAppContext();
  const task = useTask();
  const [result, setResult] = useState<CheckResult | null>(null);
  const check = () => {
    setResult(null);
    void task.run(async () => {
      const checks = await client.doctor();
      setResult({ at: (now?.() ?? new Date()).toISOString(), checks });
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
      {result === null ? null : (
        <>
          <p className="dl-note">Výsledok kontroly z {timeText(result.at)}</p>
          <ul className="dl-list" aria-label="Výsledok kontroly">
            {result.checks.map(({ detail, name, status }) => (
              <li key={name}>
                <span className={`dl-check dl-check-${status}`}>{STATUS_NAMES[status]}</span>
                <span>
                  <b>{name}</b>: {detail}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
