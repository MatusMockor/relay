import { AgentSourceKindSchema, type AgentWorkSourceKind } from '@relay/shared';
import { z } from 'zod';
import { create } from 'zustand';
import { readStored, writeStored } from '../../emoji/stored-value';

const CHOICE_KEY = 'relay.new-work.choice';
const MAX_RECENT_AGENTS = 50;

const LastChoiceSchema = z.object({
  source: AgentSourceKindSchema.nullable(),
  profile: z.string().nullable(),
  companyId: z.string().nullable(),
  agents: z.record(z.string(), z.string()),
  sourceKeys: z.record(z.string(), z.string()).default({}),
  recentAgents: z.array(z.string()).default([]),
});
export type LastChoice = Readonly<z.infer<typeof LastChoiceSchema>>;

const NO_CHOICE: LastChoice = {
  source: null,
  profile: null,
  companyId: null,
  agents: {},
  sourceKeys: {},
  recentAgents: [],
};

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

export const rememberSourceKey = (source: AgentWorkSourceKind, sourceKey: string): void => {
  rememberChoice({ sourceKeys: { ...useLastChoice.getState().sourceKeys, [source]: sourceKey } });
};

export const rememberUsedAgent = (agentId: string): void => {
  const others = useLastChoice.getState().recentAgents.filter((id) => id !== agentId);
  rememberChoice({ recentAgents: [agentId, ...others].slice(0, MAX_RECENT_AGENTS) });
};

export const reloadLastChoice = (): void => {
  useLastChoice.setState(readStored(CHOICE_KEY, LastChoiceSchema, NO_CHOICE));
};
