import { toLaunchChoice } from '@relay/agent-launch/choice';
import { MAX_OWN_INSTRUCTION_LENGTH } from '@relay/shared';
import { type RefObject, useEffect, useRef, useState } from 'react';
import { LauncherChoice } from '../../launcher/choice/LauncherChoice';
import { useDefaultModel } from '../../launcher/default-model/use-default-model';
import type { LauncherClient } from '../../launcher/launcher-client';
import { nextOpeningId } from '../../launcher/launcher-store';
import { LauncherProblem } from '../../launcher/LauncherProblem';
import { type Picker, usePicker } from '../../launcher/picker/use-picker';
import { UnsettledFooter } from '../../launcher/UnsettledFooter';
import { useKeptFocus } from '../../launcher/use-kept-focus';
import { StartAction } from '../agent/AgentActions';
import { closeNewWork } from '../open-new-work';
import { rememberChoice } from '../state/last-choice';
import { isReadyToSend, useNewWorkStore } from '../state/new-work-store';
import { UncertainNotice } from '../UncertainNotice';
import { useStartShortcut } from '../use-start-shortcut';
import { WorkFooter } from '../WorkFooter';
import { WorkText } from '../WorkText';
import type { StartedThread, ThreadDeps, ThreadPlan } from './start-thread';
import { checkThread, startThread, startThreadAnyway } from './start-thread';
import { THREAD_COPY } from './thread-copy';

const planOf = ({ busy, choice, projects }: Picker): ThreadPlan | null => {
  const project = choice?.project ?? null;
  const launchChoice = choice === null ? null : toLaunchChoice(choice);
  return busy || projects.formOpen || launchChoice === null || project === null
    ? null
    : { choice: launchChoice, project };
};

export interface ThreadFormProps {
  readonly client: LauncherClient;
  readonly shortcut: RefObject<(() => void) | null>;
  readonly onStarted: (thread: StartedThread) => void;
  readonly onProblem: ThreadDeps['onProblem'];
}

export function ThreadForm({ client, shortcut, onStarted, onProblem }: ThreadFormProps) {
  const content = useRef<HTMLDivElement>(null);
  useKeptFocus(content);
  const [openingId] = useState(nextOpeningId);
  const defaultModel = useDefaultModel(client);
  const picker = usePicker(client, openingId, () => client.ownOptions(), defaultModel.value);
  const state = useNewWorkStore();
  const { phase, files } = state;
  const sending = phase.kind === 'sending';
  const uncertain = phase.kind === 'uncertain' ? phase : null;
  const plan = planOf(picker);
  const deps = (): ThreadDeps => ({ client, now: new Date(), onStarted, onProblem });
  const startable = plan !== null && isReadyToSend(state, MAX_OWN_INSTRUCTION_LENGTH);
  const start = () => {
    if (startable) {
      rememberChoice({ source: 't3' });
      void startThread(plan, deps());
    }
  };
  const verify = () => {
    void checkThread(deps());
  };
  useStartShortcut(shortcut, start);
  const restored = useRef(uncertain !== null);
  useEffect(() => {
    if (restored.current) {
      restored.current = false;
      verify();
    }
  });
  return (
    <div ref={content} className="lch-form">
      <LauncherChoice picker={picker} defaultModel={defaultModel} disabled={sending} />
      <WorkText placeholder={THREAD_COPY.placeholder} maxLength={MAX_OWN_INSTRUCTION_LENGTH} />
      {phase.kind === 'failed' ? (
        <LauncherProblem text={phase.message} reason={phase.reason} onRetry={null} />
      ) : null}
      {uncertain === null ? (
        <p className="lch-note">{THREAD_COPY.note}</p>
      ) : (
        <UncertainNotice
          phase={uncertain}
          doubt={THREAD_COPY.uncertain}
          nothingFound={THREAD_COPY.nothingFound}
        />
      )}
      {files.length > 0 ? <p className="lch-note">{THREAD_COPY.withoutFiles}</p> : null}
      {uncertain === null ? (
        <WorkFooter onCancel={closeNewWork}>
          <StartAction label="Spustiť" sending={sending} disabled={!startable} onStart={start} />
        </WorkFooter>
      ) : (
        <UnsettledFooter
          launching={false}
          checking={uncertain.check.kind === 'checking'}
          disabled={plan === null || uncertain.check.kind !== 'done'}
          onVerify={verify}
          onStartAnyway={() => {
            if (plan !== null) {
              void startThreadAnyway(plan, deps());
            }
          }}
          onCancel={closeNewWork}
        />
      )}
    </div>
  );
}
