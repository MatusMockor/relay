import type { AgentOverview, AgentRun, AgentRunState } from '@relay/shared';

const SOON_MS = 60 * 60_000;

type RunOrder = (left: AgentRun, right: AgentRun) => number;

const byId: RunOrder = (left, right) => left.id.localeCompare(right.id);

const oldestFirst: RunOrder = (left, right) =>
  Date.parse(left.updatedAt) - Date.parse(right.updatedAt) || byId(left, right);

const newestFirst: RunOrder = (left, right) =>
  Date.parse(right.updatedAt) - Date.parse(left.updatedAt) || byId(left, right);

const endOf = ({ need }: AgentRun): number => Date.parse(need?.expiresAt ?? '');

const endsSoon = (run: AgentRun, readAt: number): boolean => {
  const left = endOf(run) - readAt;
  return left > 0 && left <= SOON_MS;
};

const waitingOrder =
  (readAt: number): RunOrder =>
  (left, right) => {
    const soon = [left, right].map((run) => endsSoon(run, readAt));
    if (soon[0] === true && soon[1] === true) {
      return endOf(left) - endOf(right) || oldestFirst(left, right);
    }
    return (
      Number(soon[1]) - Number(soon[0]) ||
      Number(right.urgent) - Number(left.urgent) ||
      oldestFirst(left, right)
    );
  };

const isCritical = ({ quiet }: AgentRun): boolean => quiet?.level === 'critical';

const workingOrder: RunOrder = (left, right) =>
  Number(isCritical(right)) - Number(isCritical(left)) || newestFirst(left, right);

const orderOf = (state: AgentRunState, readAt: number): RunOrder => {
  const orders: Readonly<Record<AgentRunState, RunOrder>> = {
    needsMe: waitingOrder(readAt),
    failed: newestFirst,
    working: workingOrder,
    done: newestFirst,
  };
  return orders[state];
};

const readAtOf = (overview: AgentOverview): number =>
  Math.max(0, ...overview.map(({ checkedAt }) => Date.parse(checkedAt)));

export const runsInState = (overview: AgentOverview, state: AgentRunState): AgentRun[] =>
  overview
    .flatMap(({ runs }) => runs)
    .filter((run) => run.state === state)
    .sort(orderOf(state, readAtOf(overview)));
