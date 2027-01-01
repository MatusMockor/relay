import { AgentSourceKindSchema } from '@relay/shared';
import { z } from 'zod';
import { create } from 'zustand';
import { readStored, writeStored } from '../../emoji/stored-value';

const CHOICE_KEY = 'relay.new-work.choice';

const LastChoiceSchema = z.object({
  source: AgentSourceKindSchema.nullable(),
  profile: z.string().nullable(),
  companyId: z.string().nullable(),
  agents: z.record(z.string(), z.string()),
});
export type LastChoice = Readonly<z.infer<typeof LastChoiceSchema>>;

const NO_CHOICE: LastChoice = { source: null, profile: null, companyId: null, agents: {} };

export const useLastChoice = create<LastChoice>(() =>
  readStored(CHOICE_KEY, LastChoiceSchema, NO_CHOICE),
);

export const rememberChoice = (patch: Partial<LastChoice>): void => {
  useLastChoice.setState(patch);
  writeStored(CHOICE_KEY, useLastChoice.getState());
};

export const rememberAgent = (companyId: string, agentId: string): void => {
  rememberChoice({
    companyId,
    agents: { ...useLastChoice.getState().agents, [companyId]: agentId },
  });
};

export const reloadLastChoice = (): void => {
  useLastChoice.setState(readStored(CHOICE_KEY, LastChoiceSchema, NO_CHOICE));
};
