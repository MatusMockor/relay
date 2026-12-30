import type { LauncherConnection } from '@relay/shared';
import { useState } from 'react';
import type { LauncherClient } from '../launcher-client';
import { useLauncherConnection } from '../settings/use-launcher-connection';

const REASONS: Readonly<Record<LauncherConnection['state'], string>> = {
  missing: 'Relay ešte nie je prihlásený do T3 Code.',
  expired: 'Prihlásenie do T3 Code vypršalo.',
  expiring: 'T3 Code už prihlásenie Relay neuznáva.',
  active: 'T3 Code už prihlásenie Relay neuznáva.',
};

const isSignedOut = ({ state }: LauncherConnection): boolean =>
  state === 'missing' || state === 'expired';

export const useSignInGate = (client: LauncherClient) => {
  const [passed, setPassed] = useState(false);
  const [refused, setRefused] = useState(false);
  const { connection, signIn } = useLauncherConnection(client, 'launcher', () => {
    setRefused(false);
  });
  const { data, error, isFetching } = connection;
  const signedOut = data !== undefined && isSignedOut(data);
  const settled = signedOut || !isFetching || error !== null;
  if (!passed && settled && !signedOut) {
    setPassed(true);
  }
  const asked = refused || (!passed && signedOut);
  return {
    ready: passed && !refused,
    asked: asked
      ? { reason: REASONS[data?.state ?? 'missing'], serverUrl: data?.serverUrl ?? '' }
      : null,
    signIn,
    requestSignIn: () => {
      setRefused(true);
    },
  };
};
