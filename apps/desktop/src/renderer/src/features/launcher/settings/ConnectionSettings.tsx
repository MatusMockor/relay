import { describeError } from '@relay/client';
import type { LauncherConnection } from '@relay/shared';
import { Button } from '@relay/ui';
import { useState } from 'react';
import { showFailure } from '../../../state/toast-store';
import { SettingRow } from '../../settings/SettingRow';
import type { LauncherAccountClient } from '../launcher-client';
import { DefaultModelSettings } from './DefaultModelSettings';
import { SignInForm } from './SignInForm';
import { useLauncherConnection } from './use-launcher-connection';

const EXPIRES_AT = new Intl.DateTimeFormat('sk-SK', { dateStyle: 'long', timeStyle: 'short' });

const NOT_REVOKED =
  'Relay je odhlásený, ale T3 Code to nepotvrdil. Zruš prístup Relay aj v nastaveniach T3 Code.';

const expiryText = ({ state, expiresAt }: LauncherConnection): string => {
  if (expiresAt === null) {
    return 'Relay nie je prihlásený.';
  }
  const date = EXPIRES_AT.format(new Date(expiresAt));
  const texts: Readonly<Record<LauncherConnection['state'], string>> = {
    missing: 'Relay nie je prihlásený.',
    expired: `Prihlásenie vypršalo ${date}.`,
    expiring: `Prihlásenie čoskoro vyprší: ${date}.`,
    active: `Prihlásenie platí do ${date}.`,
  };
  return texts[state];
};

const accessText = ({ allowsEdits }: LauncherConnection): string =>
  allowsEdits ? 'Agent môže robiť úpravy vo vlastnej vetve.' : 'Agent môže len čítať a navrhovať.';

export interface ConnectionSettingsProps {
  readonly client: LauncherAccountClient;
  readonly scope?: string;
  readonly defaultServerUrl?: string;
  readonly offersEdits?: boolean;
}

export function ConnectionSettings({
  client,
  scope = 'launcher',
  defaultServerUrl = '',
  offersEdits = true,
}: ConnectionSettingsProps) {
  const [refused, setRefused] = useState(false);
  const { connection, signIn, signOut } = useLauncherConnection(client, scope, () => {
    setRefused(false);
  });
  if (connection.data === undefined) {
    return connection.error === null ? (
      <p role="status">Načítavam prihlásenie…</p>
    ) : (
      <p className="ts-err" role="alert">
        {describeError(connection.error)}
      </p>
    );
  }
  const current = connection.data;
  const signedIn = current.expiresAt !== null;
  return (
    <>
      <SettingRow
        title={current.serverUrl ?? 'T3 Code'}
        description={
          signedIn ? `${expiryText(current)} ${accessText(current)}` : expiryText(current)
        }
      >
        {signedIn ? (
          <Button
            disabled={signOut.isPending}
            onClick={() => {
              signOut.mutate(undefined, {
                onSuccess: ({ revoked }) => {
                  if (!revoked) {
                    showFailure(NOT_REVOKED);
                  }
                },
                onError: (error) => {
                  showFailure(describeError(error));
                },
              });
            }}
          >
            Odhlásiť
          </Button>
        ) : null}
      </SettingRow>
      {current.state === 'active' || current.state === 'expiring' ? (
        <DefaultModelSettings
          client={client}
          connection={current}
          scope={scope}
          onSignIn={() => {
            setRefused(true);
          }}
        />
      ) : null}
      {current.state === 'active' && !refused ? null : (
        <SignInForm
          key={current.serverUrl}
          serverUrl={current.serverUrl ?? defaultServerUrl}
          offersEdits={offersEdits}
          signIn={signIn}
        />
      )}
    </>
  );
}
