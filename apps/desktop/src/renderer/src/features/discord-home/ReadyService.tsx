import { Button, Status } from '@relay/ui';
import { TaskFailure } from '../discord-launch/TaskFailure';
import { useSlowConnection } from '../discord-launch/use-slow-connection';
import { useTask } from '../discord-launch/use-task';
import { openLaunchSettings, type ReadyLaunch } from './launch-setup';
import { serviceCard, type ServiceStep, STEP_LABEL } from './service-card';

export function ReadyService({ launch }: { readonly launch: ReadyLaunch }) {
  const { client, state } = launch;
  const task = useTask();
  const isSlow = useSlowConnection(state.service);
  const { label, step, text, tone } = serviceCard(state, isSlow);
  const run = (change: () => Promise<unknown>) => () => {
    void task.run(async () => {
      await change();
      return null;
    });
  };
  const steps: Readonly<Record<Exclude<ServiceStep, null>, () => void>> = {
    setUp: openLaunchSettings,
    finish: openLaunchSettings,
    turnOn: run(() => client.setEnabled(true)),
    retry: run(() => client.restart()),
  };
  const opensSettings = step === 'setUp' || step === 'finish';
  return (
    <>
      <div className="dh-service">
        <div className="dh-service-l" role="status" aria-label="Stav služby">
          <Status tone={tone} label={label} />
          <p>{text}</p>
        </div>
        {step === null ? null : (
          <Button variant="primary" disabled={task.pending} onClick={steps[step]}>
            {STEP_LABEL[step]}
          </Button>
        )}
        {opensSettings ? null : (
          <Button variant="ghost" onClick={openLaunchSettings}>
            Nastavenia služby
          </Button>
        )}
      </div>
      <TaskFailure failure={task.failure} />
    </>
  );
}
