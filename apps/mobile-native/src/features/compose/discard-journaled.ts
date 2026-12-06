import type { OpenComposer } from './composer-sessions';
import type { SendServices } from './send-services';

export const discardJournaled = (sends: SendServices, composer: OpenComposer | undefined) => {
  const journalId = composer?.journalId ?? null;
  const basis = composer?.basis ?? null;
  if (journalId === null || basis === null) {
    return;
  }
  sends.journal.discardIf(journalId, basis).then(
    (discarded) => {
      if (discarded) {
        return;
      }
      sends.log(`The discarded send ${journalId} changed meanwhile, so it was kept`);
    },
    (error: unknown) => {
      sends.log(`The discarded send ${journalId} could not be removed: ${String(error)}`);
    },
  );
};
