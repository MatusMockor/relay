import type {
  AgentWorkSourceKind,
  AgentWorkTargets,
  HermesWorkTarget,
  PaperclipWorkTarget,
} from '@relay/shared';
import { useEffect } from 'react';
import { type LastChoice, useLastChoice } from '../state/last-choice';
import type { AgentAttempt, AskedRecipient } from '../state/new-work-draft';
import { askFor, useNewWorkStore } from '../state/new-work-store';
import { rememberRecipient } from './remember-recipient';
import type { AgentTarget } from './start-agent-work';
import {
  askedFor,
  lastWanted,
  namesRecipient,
  sentTo,
  type WantedRecipient,
} from './wanted-recipient';

export type WorkAgentOption = PaperclipWorkTarget['agents'][number];

interface Recipient {
  readonly profile: HermesWorkTarget | null;
  readonly company: PaperclipWorkTarget | null;
  readonly agent: WorkAgentOption | null;
  readonly gone: boolean;
}

export interface AgentTargetChoice extends Recipient {
  readonly profiles: readonly HermesWorkTarget[];
  readonly companies: readonly PaperclipWorkTarget[];
  readonly target: AgentTarget | null;
  readonly sourceKey: string | null;
  readonly replaced: boolean;
}

const NOBODY: Recipient = { profile: null, company: null, agent: null, gone: false };

const knownOrFirst = <Item>(
  items: readonly Item[],
  wanted: string | null,
  idOf: (item: Item) => string,
  first: Item | undefined = items[0],
): Item | null => (wanted === null ? first : items.find((item) => idOf(item) === wanted)) ?? null;

const hermesRecipient = (
  profiles: readonly HermesWorkTarget[],
  wanted: WantedRecipient,
): Recipient => {
  const profile = knownOrFirst(profiles, wanted.profile, (item) => item.profile);
  return { ...NOBODY, profile, gone: profile === null && profiles.length > 0 };
};

const paperclipRecipient = (
  companies: readonly PaperclipWorkTarget[],
  wanted: WantedRecipient,
): Recipient => {
  const company = knownOrFirst(companies, wanted.companyId, ({ companyId }) => companyId);
  if (company === null) {
    return { ...NOBODY, gone: companies.length > 0 };
  }
  const { agents, companyId } = company;
  const ready = agents.find(({ paused }) => !paused) ?? agents[0];
  const agent = knownOrFirst(agents, wanted.agentIn(companyId), ({ id }) => id, ready);
  return { ...NOBODY, company, agent, gone: agent === null && agents.length > 0 };
};

const targetOf = (
  source: AgentWorkSourceKind,
  sourceKey: string | null,
  { profile, company, agent }: Recipient,
): AgentTarget | null => {
  if (sourceKey === null) {
    return null;
  }
  if (source === 'hermes') {
    return profile === null ? null : { source, sourceKey, profile: profile.profile };
  }
  return company === null || agent === null
    ? null
    : { source, sourceKey, companyId: company.companyId, agentId: agent.id };
};

const agentAttempt = (
  attempt: ReturnType<typeof useNewWorkStore.getState>['attempt'],
): AgentAttempt | null => (attempt === null || attempt.source === 't3' ? null : attempt);

interface Known {
  readonly sent: AgentAttempt | null;
  readonly asked: AskedRecipient | null;
  readonly last: LastChoice;
}

const wantedBy = (
  source: AgentWorkSourceKind,
  { sent, asked, last }: Known,
  companies: readonly PaperclipWorkTarget[],
): WantedRecipient => {
  if (sent !== null) {
    return sentTo(sent);
  }
  return namesRecipient(source, asked) ? askedFor(asked, last, companies) : lastWanted(last);
};

export const useAgentTarget = (
  source: AgentWorkSourceKind,
  targets: AgentWorkTargets | undefined,
): AgentTargetChoice => {
  const last = useLastChoice();
  const sent = agentAttempt(useNewWorkStore((state) => state.attempt));
  const asked = useNewWorkStore((state) => state.asked);
  const named = namesRecipient(source, asked) ? asked : null;
  const sourceKey = targets?.sourceKeys?.[source] ?? null;
  const rememberedKey = named === null ? last.sourceKeys[source] : named.sourceKey;
  const knownKey = sent?.sourceKey ?? rememberedKey ?? null;
  const replaced = sourceKey !== null && knownKey !== null && sourceKey !== knownKey;
  const profiles = targets?.hermes ?? [];
  const companies = targets?.paperclip ?? [];
  const wanted = wantedBy(source, { sent, asked, last }, companies);
  const found =
    source === 'hermes' ? hermesRecipient(profiles, wanted) : paperclipRecipient(companies, wanted);
  const recipient = replaced ? NOBODY : found;
  const target = targetOf(source, sourceKey, recipient);
  useEffect(() => {
    if (sent === null && target !== null) {
      rememberRecipient(target);
    }
  });
  useEffect(() => {
    if (sent === null && named !== null && named.sourceKey === undefined && sourceKey !== null) {
      askFor({ ...named, sourceKey });
    }
  }, [sent, named, sourceKey]);
  return { ...recipient, profiles, companies, target, sourceKey, replaced };
};
