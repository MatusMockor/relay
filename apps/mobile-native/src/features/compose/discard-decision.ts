import { type OpenComposer, useComposerSessions } from './composer-sessions';

export type DiscardDecision = 'keep' | 'discard';

const decisionOf = (composer: OpenComposer | undefined): DiscardDecision | null => {
  if (composer === undefined || composer.phase === 'discarded') {
    return 'discard';
  }
  return composer.confirmingDiscard ? null : 'keep';
};

export const discardDecision = (sessionId: string): Promise<DiscardDecision> =>
  new Promise((resolve) => {
    const settle = (): boolean => {
      const decision = decisionOf(useComposerSessions.getState().sessions[sessionId]);
      if (decision === null) {
        return false;
      }
      resolve(decision);
      return true;
    };
    if (settle()) {
      return;
    }
    const stop = useComposerSessions.subscribe(() => {
      if (!settle()) {
        return;
      }
      stop();
    });
  });
