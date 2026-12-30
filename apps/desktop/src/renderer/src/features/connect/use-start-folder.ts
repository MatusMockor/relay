import { useEffect, useState } from 'react';
import { NEXT, sameFolder, SOURCES } from '../../state/folders';
import { openKeyOf } from '../../state/open-item';
import { useUiStore } from '../../state/ui-store';
import { appHistory } from '../history/app-history';
import { selectFolder } from '../mail/navigation';
import { type SourceReports, useSourceReports } from './source-reports';

export type StartDecision = 'waiting' | 'next' | 'sources';

export const startDecisionOf = (reports: SourceReports): StartDecision => {
  const all = Object.values(reports);
  if (all.includes('connected')) {
    return 'next';
  }
  if (all.includes('loading')) {
    return 'waiting';
  }
  return all.includes('failed') ? 'next' : 'sources';
};

export const useStartFolder = (): boolean => {
  const decision = startDecisionOf(useSourceReports());
  const atStart = useUiStore(
    (state) => sameFolder(state.folder, NEXT) && openKeyOf(state) === null,
  );
  const [decided, setDecided] = useState(false);
  useEffect(() => {
    if (decided || (atStart && decision === 'waiting')) {
      return;
    }
    if (atStart && decision === 'sources') {
      appHistory.quietly(() => {
        selectFolder(SOURCES);
      });
    }
    setDecided(true);
  }, [atStart, decided, decision]);
  return atStart && !decided && decision !== 'next';
};
