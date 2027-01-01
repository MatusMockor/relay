import {
  type AgentWorkDetail,
  type AgentWorkEntry,
  type AgentWorkEvent,
  type AgentWorkPage,
  type AgentWorkProblem,
  withAgentWorkEntry,
} from '@relay/shared';
import { oldestIn, partsOf } from './assignment';

export interface WorkState {
  readonly detail: AgentWorkDetail | null;
  readonly problem: AgentWorkProblem | null;
  readonly earlier: 'idle' | 'loading' | 'failed';
  readonly extended: boolean;
}

export const NOT_READ: WorkState = {
  detail: null,
  problem: null,
  earlier: 'idle',
  extended: false,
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

export const applyWorkEvent = (state: WorkState, event: AgentWorkEvent): WorkState => {
  if (event.type === 'detail') {
    const detail = state.extended ? withEarlier(state.detail, event.detail) : event.detail;
    return { ...state, detail, extended: detail !== event.detail, problem: null };
  }
  if (event.type === 'problem') {
    return { ...state, problem: event.problem };
  }
  if (event.type === 'recovered') {
    return { ...state, problem: null };
  }
  return state.detail === null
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

export const applyEarlierPage = (
  state: WorkState,
  before: string,
  page: AgentWorkPage,
): WorkState => {
  const { detail } = state;
  if (detail === null || oldestIn(detail) !== before) {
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
