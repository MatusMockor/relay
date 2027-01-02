import type { AgentRun } from '@relay/shared';
import { useAppContext } from '../../../data/hooks/services-context';
import { showToast } from '../../../state/toast-store';
import { ActButton } from '../../agent-work/ActButton';
import { meaningOf } from '../../agent-work/press/meaning';
import { runKeyOf } from '../run-key';
import { useMinute } from '../use-minute';
import { HIDE, POSTPONE, postponedWords, RESTORE } from './postpone-words';
import { canHide, canPostpone, postponedRecord, tomorrowMorning } from './postponed-runs';
import { postponeRun, restoreRun, usePostponedStore } from './postponed-store';

export function PostponeActions({ run }: { readonly run: AgentRun }) {
  const { now } = useAppContext();
  const minute = useMinute();
  const records = usePostponedStore((state) => state.records);
  const record = postponedRecord(records, run, minute);
  const key = runKeyOf(run);
  const setAside = (until: Date | null, at: Date) => {
    postponeRun(run, until, at);
    showToast(postponedWords({ until: until?.toISOString() ?? null }, at), {
      undo: () => {
        restoreRun(key);
      },
    });
  };
  if (record !== null) {
    return (
      <div className="run-aside">
        <p>{postponedWords(record, minute)}.</p>
        <ActButton
          meaning={meaningOf('restore', key)}
          onClick={() => {
            restoreRun(key);
          }}
        >
          {RESTORE}
        </ActButton>
      </div>
    );
  }
  if (!canPostpone(run)) {
    return null;
  }
  return (
    <div className="run-aside">
      <ActButton
        meaning={meaningOf('postpone', key, run.state, run.need, run.detail)}
        onClick={() => {
          const at = now?.() ?? new Date();
          setAside(tomorrowMorning(at), at);
        }}
      >
        {POSTPONE}
      </ActButton>
      {canHide(run) ? (
        <ActButton
          meaning={meaningOf('hide', key, run.state, run.need, run.detail)}
          onClick={() => {
            setAside(null, now?.() ?? new Date());
          }}
        >
          {HIDE}
        </ActButton>
      ) : null}
    </div>
  );
}
