import type { AgentWorkDecision, AgentWorkRequest } from '@relay/shared';
import { quoted } from '../write/quoted';

const ACTS: Readonly<Record<AgentWorkDecision['kind'], string>> = {
  approve: 'Schváliť',
  return: 'Vrátiť na dopracovanie',
  allowOnce: 'Povoliť raz',
  deny: 'Zamietnuť',
  answer: 'Odpovedať',
  accept: 'Prijať návrh',
  reject: 'Odmietnuť návrh',
};

const answersOf = (
  decision: AgentWorkDecision,
  request: AgentWorkRequest | null,
): readonly string[] =>
  decision.kind === 'answer' && request?.kind === 'question'
    ? request.options.filter(({ id }) => decision.optionIds.includes(id)).map(({ label }) => label)
    : [];

export const actOf = (decision: AgentWorkDecision, request: AgentWorkRequest | null): string => {
  const act = ACTS[decision.kind];
  const answers = answersOf(decision, request);
  return answers.length === 0 ? act : `${act} ${answers.map(quoted).join(', ')}`;
};
