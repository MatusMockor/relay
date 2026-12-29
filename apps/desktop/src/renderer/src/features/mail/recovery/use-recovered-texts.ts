import { useClient, useDrafts } from '@relay/client/react';
import { useQueries } from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';
import { useAppContext } from '../../../data/hooks/services-context';
import { useAccountsModel } from '../use-accounts-model';
import type { ReturnedToast } from '../use-returned-sends';
import { withoutRepeats } from './kept-text';
import { recoveredNoticeOf } from './recovered-notice';
import {
  askToRestore,
  hideRecovered,
  loadRecovered,
  settleRecovered,
  useRecoveredStore,
} from './recovered-store';
import { isSettled, keepWarning } from './settled-copy';
import { sendStateOf } from './send-state';
import { useOpenRecovered } from './use-open-recovered';

const SHOWN_AT_ONCE = 3;

export const useRecoveredTexts = (): readonly ReturnedToast[] => {
  const client = useClient();
  const { recoveryCopies } = useAppContext().platform;
  const { accounts } = useAccountsModel();
  const drafts = useDrafts().data;
  const { copies, hidden } = useRecoveredStore();
  const openRecovered = useOpenRecovered();
  useEffect(() => {
    void loadRecovered(recoveryCopies);
  }, [recoveryCopies]);
  const own = useMemo(() => {
    const known = new Set(accounts.map(({ id }) => id));
    return (copies ?? []).filter(({ content }) => known.has(content.accountId));
  }, [accounts, copies]);
  const states = useQueries({
    queries: own.map((copy) => ({
      queryKey: ['mail', 'recovered-send-state', copy.id],
      queryFn: () => sendStateOf(client, copy),
      staleTime: Number.POSITIVE_INFINITY,
    })),
  }).map(({ data }) => data);
  const settled =
    drafts === undefined ? [] : own.filter((copy, at) => isSettled(copy, states[at], drafts));
  const stateOf = new Map(own.map(({ id }, at) => [id, states[at]]));
  const settledIds = settled.map(({ id }) => id).join();
  useEffect(() => {
    settled.forEach((copy) => {
      keepWarning(copy, stateOf.get(copy.id), drafts ?? []);
      void settleRecovered(recoveryCopies, copy.id);
    });
  }, [recoveryCopies, settledIds]);
  if (drafts === undefined) {
    return [];
  }
  const offered = own.filter(
    (copy) => stateOf.get(copy.id) !== undefined && !settled.includes(copy),
  );
  return withoutRepeats(offered)
    .filter(({ id }) => !hidden.has(id))
    .slice(0, SHOWN_AT_ONCE)
    .map((copy) => ({
      key: copy.id,
      message: recoveredNoticeOf(copy, stateOf.get(copy.id) ?? 'unknown'),
      action: {
        label: 'Otvoriť',
        run: () => {
          if (copy.stage === 'sending') {
            askToRestore({
              subject: copy.content.subject,
              open: () => {
                openRecovered(copy);
              },
            });
            return;
          }
          openRecovered(copy);
        },
      },
      close: () => {
        hideRecovered(copy.id);
      },
    }));
};
