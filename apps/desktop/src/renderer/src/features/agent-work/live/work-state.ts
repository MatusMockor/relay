import {
  type AgentWorkDetail,
  type AgentWorkEntry,
  type AgentWorkEvent,
  type AgentWorkPage,
  type AgentWorkProblem,
  withAgentWorkEntry,
} from '@relay/shared';
import { replaceEqualDeep } from '@tanstack/react-query';
import { oldestIn, partsOf } from './assignment';
import { isGone } from './work-problem';

export interface WorkState {
  readonly detail: AgentWorkDetail | null;
  readonly problem: AgentWorkProblem | null;
  readonly earlier: 'idle' | 'loading' | 'failed';
  readonly extended: boolean;
  readonly fresh: boolean;
  readonly knownAt: string | null;
}

export const NOT_READ: WorkState = {
  detail: null,
  problem: null,
  earlier: 'idle',
  extended: false,
  fresh: false,
  knownAt: null,
};

export const isCurrent = ({ fresh, problem }: Pick<WorkState, 'fresh' | 'problem'>): boolean =>
  fresh && problem === null;

export const inDoubt = (state: WorkState): WorkState => ({ ...state, fresh: false });

export const leftWork = (state: WorkState, at: string): WorkState | null =>
  state.detail === null || isGone(state.problem)
    ? null
    : {
        ...state,
        problem: null,
        earlier: 'idle',
        fresh: false,
        knownAt: state.knownAt ?? at,
      };

const keepingSame = (known: AgentWorkDetail | null, detail: AgentWorkDetail): AgentWorkDetail => {
  const entries = new Map(known?.entries.map((entry) => [entry.id, entry]));
  return {
    ...detail,
    entries: detail.entries.map((entry) =>
      replaceEqualDeep<AgentWorkEntry>(entries.get(entry.id), entry),
    ),
  };
};

const withEarlier = (known: AgentWorkDetail | null, detail: AgentWorkDetail): AgentWorkDetail => {
  const { assignment, history } = partsOf(detail);
  const first = history[0];
  if (known === null || first === undefined || !detail.hasEarlier) {
    return detail;
  }
  const loaded = partsOf(known).history;
  const joint = loaded.findIndex(({ id }) => id === first.id);
  return joint <= 0
    ? detail
    : {
        ...detail,
        entries: [...assignment, ...loaded.slice(0, joint), ...history],
        hasEarlier: known.hasEarlier,
      };
};

export const withProblem = (
  state: WorkState,
  problem: AgentWorkProblem,
  at: string,
): WorkState => ({ ...state, problem, knownAt: state.knownAt ?? at });

export const applyWorkEvent = (state: WorkState, event: AgentWorkEvent, at: string): WorkState => {
  if (event.type === 'detail') {
    const known = state.detail?.sourceKey === event.detail.sourceKey ? state : NOT_READ;
    const latest = keepingSame(known.detail, event.detail);
    const detail = known.extended ? withEarlier(known.detail, latest) : latest;
    return {
      ...known,
      detail,
      extended: detail !== latest,
      problem: null,
      fresh: true,
      knownAt: null,
    };
  }
  if (event.type === 'problem') {
    return withProblem(state, event.problem, at);
  }
  if (event.type === 'recovered') {
    return { ...state, problem: null, knownAt: state.fresh ? null : state.knownAt };
  }
  return state.detail === null || !state.fresh
    ? state
    : {
        ...state,
        detail: {
          ...state.detail,
          entries: withAgentWorkEntry(state.detail.entries, event.entry),
        },
      };
};

const unknownIn =
  (known: readonly AgentWorkEntry[]) =>
  ({ id }: AgentWorkEntry): boolean =>
    !known.some((entry) => entry.id === id);

export interface EarlierAsked {
  readonly before: string;
  readonly sourceKey: string;
}

export const applyEarlierPage = (
  state: WorkState,
  { before, sourceKey }: EarlierAsked,
  page: AgentWorkPage,
): WorkState => {
  const { detail } = state;
  if (detail?.sourceKey !== sourceKey || oldestIn(detail) !== before) {
    return { ...state, earlier: 'idle' };
  }
  const { assignment, history } = partsOf(detail);
  return {
    ...state,
    earlier: 'idle',
    extended: true,
    detail: {
      ...detail,
      entries: [...assignment, ...page.entries.filter(unknownIn(detail.entries)), ...history],
      hasEarlier: page.hasEarlier,
    },
  };
};
