import { problemOf } from '@relay/client/mobile';
import { useClient } from '@relay/client/react';
import { useQueryClient } from '@tanstack/react-query';
import { useAppServices } from '../../app/app-services';
import { claimSend, releaseSend, useComposerSessions } from './composer-sessions';
import { submitMail } from './submit-mail';

export const useSendMail = (): ((sessionId: string) => Promise<void>) => {
  const services = useAppServices();
  const client = useClient();
  const queryClient = useQueryClient();
  return async (sessionId) => {
    const composer = useComposerSessions.getState().sessions[sessionId];
    if (composer === undefined || problemOf(composer.session) !== null) {
      return;
    }
    if (!claimSend(sessionId)) {
      return;
    }
    const queued = await submitMail({ client, queryClient, services }, sessionId, composer);
    if (queued) {
      return;
    }
    releaseSend(sessionId);
  };
};
