import { describeError } from '@relay/client';
import {
  AGENT_WORK_SOURCES,
  type AgentSourceKind,
  type AgentWorkSearch,
  type AgentWorkSourceKind,
  MAX_AGENT_WORK_QUERY,
} from '@relay/shared';
import { useQueries, type UseQueryResult } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import {
  isOtherSetup,
  type SetupMark,
  useLoadedSetupOf,
} from '../../agent-work/live/use-setup-mark';
import { useAgentWorkClient } from '../../agent-work/use-agent-work-client';
import { SOURCE_NAME } from '../../agents/source-meta';
import type { SearchProblem } from '../ProblemNote';
import { type ShownMatches, shownMatches } from '../shown-matches';
import { newestFirst, type WorkMatch, workKeyOfMatch } from './work-matches';

const OLDER_LIMIT = 50;

const ONCE = {
  retry: false,
  networkMode: 'always',
  staleTime: Infinity,
  gcTime: 0,
  refetchOnWindowFocus: false,
  refetchOnReconnect: false,
} as const;

interface Consent {
  readonly source: AgentWorkSourceKind;
  readonly setup: SetupMark | null;
  readonly id: string;
}

interface Question {
  readonly query: string;
  readonly consents: readonly Consent[];
}

const isSameSetup = (known: SetupMark | null, current: SetupMark | null): boolean =>
  known === null || current === null || !isOtherSetup(known, current);

export interface OlderWork extends ShownMatches<WorkMatch> {
  readonly offered: readonly AgentWorkSourceKind[];
  readonly asked: boolean;
  readonly pending: boolean;
  readonly problems: readonly SearchProblem[];
  readonly ask: () => void;
}

const problemOf = (
  source: AgentWorkSourceKind,
  { data, error, isFetching, refetch }: UseQueryResult<AgentWorkSearch>,
): SearchProblem[] => {
  const name = SOURCE_NAME[source];
  if (isFetching) {
    return [];
  }
  if (error !== null) {
    return [
      {
        text: `${name} staršie práce neprehľadal. ${describeError(error)}`,
        retry: () => {
          void refetch();
        },
      },
    ];
  }
  return data?.complete === false
    ? [{ text: `${name} vrátil len časť výsledkov. Skús presnejšie slová.`, retry: null }]
    : [];
};

export const useOlderWork = (
  text: string,
  visible: readonly AgentSourceKind[],
  shown: readonly WorkMatch[],
): OlderWork => {
  const client = useAgentWorkClient();
  const setupOf = useLoadedSetupOf();
  const [question, setQuestion] = useState<Question | null>(null);
  const query = text.trim();
  const searchable = query !== '' && query.length <= MAX_AGENT_WORK_QUERY && client !== null;
  const allowed = searchable ? AGENT_WORK_SOURCES.filter((source) => visible.includes(source)) : [];
  const given = question?.query === query ? question.consents : [];
  const consents = given.filter(
    ({ source, setup }) => allowed.includes(source) && isSameSetup(setup, setupOf(source)),
  );
  const sources = consents.map(({ source }) => source);
  const offered = allowed.filter((source) => !sources.includes(source));
  useEffect(() => {
    setQuestion(null);
  }, [query]);
  useEffect(() => {
    if (consents.length < given.length) {
      setQuestion({ query, consents });
    }
  });
  const answers = useQueries({
    queries: consents.map(({ source, id }) => ({
      ...ONCE,
      queryKey: ['agentWork', 'search', source, id],
      queryFn: () => client?.search({ source, query }) ?? { hits: [], complete: false },
    })),
  });
  const known = new Set(shown.map(workKeyOfMatch));
  const matches = answers
    .flatMap(({ data }) => data?.hits ?? [])
    .map((hit): WorkMatch => ({ kind: 'work', hit, file: null }))
    .filter((match) => !known.has(workKeyOfMatch(match)))
    .sort(newestFirst);
  return {
    ...shownMatches(matches, OLDER_LIMIT),
    offered,
    asked: consents.length > 0,
    pending: answers.some(({ isFetching }) => isFetching),
    problems: answers.flatMap((answer, index) => {
      const source = sources[index];
      return source === undefined ? [] : problemOf(source, answer);
    }),
    ask: () => {
      if (offered.length === 0) {
        return;
      }
      const added = offered.map((source) => ({
        source,
        setup: setupOf(source),
        id: crypto.randomUUID(),
      }));
      setQuestion({ query, consents: [...consents, ...added] });
    },
  };
};
