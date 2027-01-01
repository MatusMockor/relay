import type { AgentWorkUpload, HermesWorkRef } from '@relay/shared/domain';
import { readTranscript } from './hermes-transcript';
import { composePrompt } from './hermes-uploads';
import { HermesLostReply, HermesUnsent } from './hermes-work-errors';
import { HermesAdmissionSchema, type HermesSnapshot } from './hermes-work-schemas';
import { submissionsOf } from './row-items';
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
  return rows.some((row) => submissionsOf(row).includes(key));
};

export const asUnsent = (error: unknown): never => {
  if (error instanceof HermesLostReply) {
    throw new HermesUnsent();
  }
  throw error;
};

const composed = (caller: HermesCaller, snapshot: HermesSnapshot, prompt: OutgoingPrompt) =>
  composePrompt(
    caller,
    { session_id: snapshot.session_id, profile: prompt.ref.profile },
    prompt.text,
    prompt.files,
  ).catch(asUnsent);

export const preparePrompt = async (
  caller: HermesCaller,
  snapshot: HermesSnapshot,
  prompt: OutgoingPrompt,
): Promise<() => Promise<null>> => {
  const { text, attachments } = await composed(caller, snapshot, prompt);
  return async () => {
    await caller.call(
      'prompt.submit',
      {
        session_id: snapshot.session_id,
        profile: prompt.ref.profile,
        text,
        submission_id: prompt.key,
        ...(attachments.length === 0 ? {} : { attachments }),
      },
      HermesAdmissionSchema,
    );
    return null;
  };
};
