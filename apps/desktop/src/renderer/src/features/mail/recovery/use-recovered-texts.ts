import { useClient, useDrafts } from '@relay/client/react';
import type { RecoveryCopy } from '@relay/shared';
import { useQueries } from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';
import { useAppContext } from '../../../data/hooks/services-context';
import { useAccountsModel } from '../use-accounts-model';
import { useOpenDraft } from '../use-open-draft';
import type { ReturnedToast } from '../use-returned-sends';
import { isKept, withoutRepeats } from './kept-text';
import {
  hideRecovered,
  loadRecovered,
  settleRecovered,
  useRecoveredStore,
} from './recovered-store';
import { wasSent } from './restore-copy';

const SHOWN_AT_ONCE = 3;

const messageOf = ({ content, stage }: RecoveryCopy): string => {
  const subject = content.subject === '' ? '(bez predmetu)' : content.subject;
  if (stage === 'sending') {
    return `Nie je isté, či sa mail „${subject}“ odoslal. Pozri Odoslané, text ostal odložený v tomto počítači.`;
  }
  return `Mail „${subject}“ sa nepodarilo uložiť. Text ostal odložený v tomto počítači.`;
};

export const useRecoveredTexts = (): readonly ReturnedToast[] => {
  const client = useClient();
  const { recoveryCopies } = useAppContext().platform;
  const { accounts } = useAccountsModel();
  const drafts = useDrafts().data;
  const { copies, hidden } = useRecoveredStore();
  const { openRecovered } = useOpenDraft();
  useEffect(() => {
    void loadRecovered(recoveryCopies);
  }, [recoveryCopies]);
  const own = useMemo(() => {
    const known = new Set(accounts.map(({ id }) => id));
    return (copies ?? []).filter(({ content }) => known.has(content.accountId));
  }, [accounts, copies]);
  const sent = useQueries({
    queries: own.map((copy) => ({
      queryKey: ['mail', 'recovered-sent', copy.id],
      queryFn: () => wasSent(client, copy),
      staleTime: Number.POSITIVE_INFINITY,
    })),
  }).map(({ data }) => data);
  const settled =
    drafts === undefined ? [] : own.filter((copy, at) => sent[at] === true || isKept(copy, drafts));
  const settledIds = settled.map(({ id }) => id).join();
  useEffect(() => {
    settledIds
      .split(',')
      .filter((id) => id !== '')
      .forEach((id) => {
        void settleRecovered(recoveryCopies, id);
      });
  }, [recoveryCopies, settledIds]);
  if (drafts === undefined) {
    return [];
  }
  const offered = own.filter((copy, at) => sent[at] === false && !settled.includes(copy));
  return withoutRepeats(offered)
    .filter(({ id }) => !hidden.has(id))
    .slice(0, SHOWN_AT_ONCE)
    .map((copy) => ({
      key: copy.id,
      message: messageOf(copy),
      action: {
        label: 'Otvoriť',
        run: () => {
          openRecovered(copy);
        },
      },
      close: () => {
        hideRecovered(copy.id);
      },
    }));
};
