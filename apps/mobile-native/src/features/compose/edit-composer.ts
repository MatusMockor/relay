import type { ComposerSession } from '@relay/client/mobile';
import { useAppServices } from '../../app/app-services';
import { useComposerSessions } from './composer-sessions';
import { draftEditOf } from './journal-mail';

export type ComposerEdit = (sessionId: string, next: ComposerSession) => void;

export const useComposerEdit = (): ComposerEdit => {
  const { drafts } = useAppServices().sends;
  return (sessionId, next) => {
    const sessions = useComposerSessions.getState();
    const composer = sessions.sessions[sessionId];
    if (composer === undefined) {
      return;
    }
    sessions.update(sessionId, next);
    if (composer.journalId === null || composer.basis === null) {
      return;
    }
    drafts.save(composer.journalId, draftEditOf(next), composer.basis);
  };
};
