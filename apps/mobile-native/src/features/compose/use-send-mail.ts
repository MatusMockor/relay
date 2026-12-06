import { problemOf } from '@relay/client/mobile';
import { useClient } from '@relay/client/react';
import { useQueryClient } from '@tanstack/react-query';
import { useAppServices } from '../../app/app-services';
import { useComposerSessions } from './composer-sessions';
import { submitMail } from './submit-mail';

export const useSendMail = (): ((sessionId: string) => Promise<void>) => {
  const services = useAppServices();
  const client = useClient();
  const queryClient = useQueryClient();
  return async (sessionId) => {
    const sessions = useComposerSessions.getState();
    const composer = sessions.sessions[sessionId];
    if (composer === undefined || problemOf(composer.session) !== null) {
      return;
    }
    if (!sessions.startPreparing(sessionId)) {
      return;
    }
    const context = { client, queryClient, services };
    const submit = submitMail(context, sessionId, composer);
    if (await services.sends.background.prepare(submit)) {
      return;
    }
    useComposerSessions.getState().stopPreparing(sessionId);
  };
};
