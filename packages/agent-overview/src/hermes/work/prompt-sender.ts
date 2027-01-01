import type { AgentWorkUpload, HermesWorkRef } from '@relay/shared/domain';
import { AgentSourceError } from '../../core/agent-source-error';
import { readTranscript } from './hermes-transcript';
import { composePrompt } from './hermes-uploads';
import { HermesUnsent, isRefusal } from './hermes-work-errors';
import { HermesAdmissionSchema, type HermesSnapshot } from './hermes-work-schemas';
import type { HermesCaller } from './hermes-work-socket';

export interface OutgoingPrompt {
  readonly ref: HermesWorkRef;
  readonly text: string;
  readonly files: readonly AgentWorkUpload[];
  readonly key: string;
}

export const isAdmitted = async (
  caller: HermesCaller,
  snapshot: HermesSnapshot,
  { ref, key }: OutgoingPrompt,
): Promise<boolean> => {
  if (snapshot.pending.some(({ input_id }) => input_id === key)) {
    return true;
  }
  const { rows } = await readTranscript(caller, ref);
  return rows.some(({ display_metadata }) => display_metadata?.submission_id === key);
};

const composed = (caller: HermesCaller, snapshot: HermesSnapshot, prompt: OutgoingPrompt) =>
  composePrompt(
    caller,
    { session_id: snapshot.session_id, profile: prompt.ref.profile },
    prompt.text,
    prompt.files,
  ).catch((error: unknown) => {
    if (error instanceof AgentSourceError && error.name === 'HermesLostReply') {
      throw new HermesUnsent();
    }
    throw error;
  });

export const preparePrompt = async (
  caller: HermesCaller,
  snapshot: HermesSnapshot,
  prompt: OutgoingPrompt,
): Promise<() => Promise<null>> => {
  const { text, attachments } = await composed(caller, snapshot, prompt);
  return async () => {
    await caller
      .call(
        'prompt.submit',
        {
          session_id: snapshot.session_id,
          profile: prompt.ref.profile,
          text,
          submission_id: prompt.key,
          ...(attachments.length === 0 ? {} : { attachments }),
        },
        HermesAdmissionSchema,
      )
      .catch((error: unknown) => {
        if (!isRefusal(error, 'admission_conflict')) {
          throw error;
        }
      });
    return null;
  };
};
