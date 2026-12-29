import type { DiscordLaunchState } from '@relay/shared';
import { Button, ConfirmDialog } from '@relay/ui';
import { useState } from 'react';
import { SettingRow } from '../settings/SettingRow';
import type { DiscordLaunchClient } from './discord-launch-client';
import { FoundApplication } from './FoundApplication';
import { TakeoverRow } from './TakeoverRow';
import { TaskFailure } from './TaskFailure';
import { TokenForm } from './TokenForm';
import { useVerification } from './use-verification';
import { replacementText } from './verification-labels';

export interface ApplicationPanelProps {
  readonly client: Pick<DiscordLaunchClient, 'verify' | 'save'>;
  readonly state: DiscordLaunchState;
}

export function ApplicationPanel({ client, state }: ApplicationPanelProps) {
  const { application, canTakeOver } = state;
  const verification = useVerification(client);
  const { failure, found, pending, replacement } = verification;
  const [replacing, setReplacing] = useState(false);
  const verify = (token: string) => {
    void verification.verify({ source: 'token', token });
  };
  const save = (ownerId: string | null, confirmed = false) => {
    setReplacing(false);
    verification.save(ownerId, confirmed);
  };
  const asksForToken = found === null && (application === null || replacing);
  return (
    <>
      {application === null ? null : (
        <SettingRow
          title={application.name}
          description={`Token je uložený. Používať ju môže iba účet ${application.ownerId}.`}
        >
          <Button
            disabled={pending}
            onClick={() => {
              setReplacing(false);
              void verification.verify({ source: 'saved' });
            }}
          >
            Overiť znova
          </Button>
          <Button
            disabled={pending}
            onClick={() => {
              verification.reset();
              setReplacing(true);
            }}
          >
            Zmeniť token
          </Button>
        </SettingRow>
      )}
      {canTakeOver && found === null ? (
        <TakeoverRow
          pending={pending}
          onTakeOver={() => {
            void verification.verify({ source: 'terminal' });
          }}
        />
      ) : null}
      {asksForToken ? (
        <TokenForm
          pending={pending}
          onVerify={verify}
          onCancel={
            application === null
              ? null
              : () => {
                  setReplacing(false);
                }
          }
        />
      ) : null}
      <TaskFailure failure={failure} />
      {found === null ? null : (
        <FoundApplication
          key={found.verificationId}
          found={found}
          pending={pending}
          onConfirm={save}
          onClose={() => {
            setReplacing(false);
            verification.reset();
          }}
        />
      )}
      {replacement === null ? null : (
        <ConfirmDialog
          title="Nahradiť Discord aplikáciu?"
          text={replacementText(replacement)}
          confirmLabel="Nahradiť"
          onCancel={verification.keep}
          onConfirm={() => {
            save(replacement.ownerId, true);
          }}
        />
      )}
    </>
  );
}
