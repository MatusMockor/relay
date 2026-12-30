import type { LauncherConnection } from '@relay/shared';
import { useState } from 'react';
import type { LauncherClient } from '../launcher-client';
import { useLauncherConnection } from '../settings/use-launcher-connection';

const isSignedOut = ({ state }: LauncherConnection): boolean =>
  state === 'missing' || state === 'expired';

export const useSignInGate = (client: LauncherClient) => {
  const { connection, signIn } = useLauncherConnection(client);
  const [passed, setPassed] = useState(false);
  const { data, error, isFetching } = connection;
  const signedOut = data !== undefined && isSignedOut(data);
  const settled = signedOut || !isFetching || error !== null;
  if (!passed && settled && !signedOut) {
    setPassed(true);
  }
  return {
    passed,
    signedOut: !passed && signedOut ? data : null,
    signIn,
  };
};
