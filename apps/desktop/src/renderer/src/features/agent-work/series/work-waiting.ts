import { type AgentWorkDetail, type AgentWorkRef, agentWorkKeyOf } from '@relay/shared';
import { openAgentWorkOf } from '../../../state/folders';
import { useUiStore } from '../../../state/ui-store';
import { EMPTY_WORK_COMPOSER, workComposerOf } from '../composer/work-composer-store';
import { isCurrent } from '../live/work-state';
import { workSlot } from '../live/work-store';
import { decisionOf, decisionsOf } from '../requests/decision-store';

const UNSETTLED: ReadonlySet<string> = new Set(['sending', 'uncertain', 'failed']);

export const openRequestsOf = (
  work: AgentWorkRef,
  { requests }: Pick<AgentWorkDetail, 'requests'>,
): readonly string[] =>
  requests.map(({ id }) => id).filter((id) => decisionOf(work, id).kind !== 'done');

const hasUnsettled = (work: AgentWorkRef): boolean =>
  Object.values(decisionsOf(work)).some(({ kind }) => UNSETTLED.has(kind));

export const isWorkWaiting = (work: AgentWorkRef): boolean | null => {
  const state = workSlot(work).read();
  const { detail } = state;
  if (hasUnsettled(work)) {
    return true;
  }
  if (detail === null || !isCurrent(state)) {
    return null;
  }
  return openRequestsOf(work, detail).length > 0 || isStuck(detail);
};

const isStuck = ({ state, requests }: AgentWorkDetail): boolean =>
  state === 'needsMe' && requests.length === 0;

export const onlyRequestOf = (work: AgentWorkRef): string | null => {
  const { detail } = workSlot(work).read();
  const [only, ...others] = detail === null ? [] : openRequestsOf(work, detail);
  return only === undefined || others.length > 0 ? null : only;
};

const hasUnsent = (work: AgentWorkRef): boolean => {
  const { text, files, lostFiles, note, send } = workComposerOf(work);
  return (
    text !== EMPTY_WORK_COMPOSER.text ||
    files.length + lostFiles.length > 0 ||
    note !== null ||
    send.kind !== 'idle'
  );
};

export const isShown = (work: AgentWorkRef): boolean => {
  const { folder, openThreadId, openConversationId, searchOpen } = useUiStore.getState();
  const shown = openAgentWorkOf(folder);
  return (
    shown !== null &&
    agentWorkKeyOf(shown) === agentWorkKeyOf(work) &&
    openThreadId === null &&
    openConversationId === null &&
    !searchOpen
  );
};

export const canLeaveByItself = (work: AgentWorkRef): boolean =>
  isShown(work) &&
  useUiStore.getState().overlay === null &&
  isCurrent(workSlot(work).read()) &&
  !hasUnsent(work) &&
  !hasUnsettled(work);
