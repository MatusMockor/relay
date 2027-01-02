import type { AgentRun, AgentRunState } from '@relay/shared';

const FORMS: Readonly<Partial<Record<AgentRunState, readonly [string, string, string]>>> = {
  needsMe: ['čaká', 'čakajú', 'čaká'],
  failed: ['zlyhalo', 'zlyhali', 'zlyhalo'],
  done: ['hotové', 'hotové', 'hotových'],
};

const countWords = (count: number, [one, few, many]: readonly [string, string, string]): string => {
  if (count === 1) {
    return `1 ${one}`;
  }
  return `${String(count)} ${count < 5 ? few : many}`;
};

export const newsWords = (runs: readonly AgentRun[]): string => {
  const parts = (['needsMe', 'failed', 'done'] as const).flatMap((state) => {
    const count = runs.filter((run) => run.state === state).length;
    const forms = FORMS[state];
    return count === 0 || forms === undefined ? [] : [countWords(count, forms)];
  });
  return `Od poslednej kontroly pribudlo: ${parts.join(', ')}`;
};
