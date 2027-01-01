import { MAX_OWN_INSTRUCTION_LENGTH } from '@relay/shared';
import type { RefObject } from 'react';
import { showFailure, showToast } from '../../../state/toast-store';
import type { LauncherClient } from '../../launcher/launcher-client';
import { LauncherSignIn } from '../../launcher/sign-in/LauncherSignIn';
import { SignInRequestContext } from '../../launcher/sign-in/sign-in-request';
import { useSignInGate } from '../../launcher/sign-in/use-sign-in-gate';
import { closeNewWork, isNewWorkOpen } from '../open-new-work';
import { newWork } from '../state/new-work-store';
import { useMounted } from '../use-mounted';
import { WorkFooter } from '../WorkFooter';
import { WorkText } from '../WorkText';
import type { StartedThread } from './start-thread';
import { THREAD_COPY } from './thread-copy';
import { ThreadForm } from './ThreadForm';

const announceProblem = (): void => {
  if (isNewWorkOpen()) {
    return;
  }
  const { failed, uncertain } = THREAD_COPY;
  const problem = newWork().phase.kind === 'uncertain' ? uncertain : failed;
  showFailure(`${problem} Text zostal v okne Nová práca.`);
};

export interface ThreadPaneProps {
  readonly client: LauncherClient;
  readonly shortcut: RefObject<(() => void) | null>;
  readonly onStarted: (thread: StartedThread) => void;
}

export function ThreadPane({ client, shortcut, onStarted }: ThreadPaneProps) {
  const { ready, asked, signIn, requestSignIn } = useSignInGate(client);
  const mounted = useMounted();
  if (ready) {
    return (
      <SignInRequestContext value={requestSignIn}>
        <ThreadForm
          client={client}
          shortcut={shortcut}
          onProblem={announceProblem}
          onStarted={(thread) => {
            if (mounted.current) {
              onStarted(thread);
              return;
            }
            showToast(thread.text);
          }}
        />
      </SignInRequestContext>
    );
  }
  return (
    <div className="lch-form">
      <WorkText placeholder={THREAD_COPY.placeholder} maxLength={MAX_OWN_INSTRUCTION_LENGTH} />
      {asked === null ? (
        <WorkFooter onCancel={closeNewWork} />
      ) : (
        <LauncherSignIn {...asked} signIn={signIn} onCancel={closeNewWork} />
      )}
    </div>
  );
}
