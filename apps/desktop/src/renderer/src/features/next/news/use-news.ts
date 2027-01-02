import type { AgentOverview, AgentRun } from '@relay/shared';
import { useMemo } from 'react';
import { runStatus } from '../../agents/run-words';
import type { NextItem, NextSection, NextSectionId, RunItem } from '../next-item';
import { useNextListStore } from '../next-list-store';
import { newsKeys } from './last-check';
import { useLastCheckStore } from './last-check-store';

export interface NextNews {
  readonly runs: readonly AgentRun[];
  readonly sections: readonly NextSection[];
  readonly only: boolean;
}

const WITH_NEWS: readonly NextSectionId[] = ['attention', 'done'];

const isResult = ({ run }: RunItem): boolean =>
  run.state !== 'done' || runStatus(run.state, run.ending).tone === 'ok';

const isNews = (item: NextItem, keys: ReadonlySet<string>): item is RunItem =>
  item.kind === 'run' && keys.has(item.key) && isResult(item);

export const useNews = (all: readonly NextSection[], overview: AgentOverview): NextNews => {
  const check = useLastCheckStore((state) => state.check);
  const wanted = useNextListStore((state) => state.newsOnly);
  return useMemo(() => {
    const keys = newsKeys(check, overview);
    const sections = all
      .filter(({ id }) => WITH_NEWS.includes(id))
      .map(({ id, items }) => ({
        id,
        items: items.filter((item): item is RunItem => isNews(item, keys)),
      }));
    const runs = sections.flatMap(({ items }) => items.map(({ run }) => run));
    return { runs, sections, only: wanted && runs.length > 0 };
  }, [all, check, overview, wanted]);
};
