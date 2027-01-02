import { useAccounts } from '@relay/client/react';
import { Button } from '@relay/ui';
import { useMemo, useRef } from 'react';
import { INBOX } from '../../state/folders';
import { setUi } from '../../state/ui-store';
import { useVisibleAgentClient } from '../agents/use-agent-overview';
import { useAgentStream } from '../agents/use-agent-stream';
import { useRowKeptInView } from '../agents/use-row-kept-in-view';
import { selectFolder } from '../mail/navigation';
import { useActiveOptionScroll } from '../search/use-active-option-scroll';
import type { NextItem } from './next-item';
import { NewsLine } from './news/NewsLine';
import { useNoteLooks } from './news/use-note-looks';
import { NextEmpty } from './NextEmpty';
import { NextNotices } from './NextNotices';
import { rowIdOf } from './NextRow';
import { NextSections } from './NextSections';
import { nextTabIds, NextTabs } from './NextTabs';
import { useNextKeys } from './use-next-keys';
import { useNextList } from './use-next-list';
import { useNextNotices } from './use-next-notices';
import { useNextSelection } from './use-next-selection';
import { useSharedSelection } from './use-shared-selection';
import { useOpenNext } from './use-open-next';
import { useRefreshNext, useRefreshRuns } from './use-refresh-next';

const selectItem = ({ key }: NextItem): void => {
  setUi({ nextKey: key });
};

export function NextView() {
  const list = useNextList();
  const { sections, items, loading, filter, mail } = list;
  const box = useRef<HTMLDivElement>(null);
  const agentClient = useVisibleAgentClient();
  useAgentStream(agentClient);
  useNoteLooks(list.agents.overview);
  const accounts = useAccounts().data;
  const byId = useMemo(
    () => new Map(accounts?.map((account) => [account.id, account])),
    [accounts],
  );
  const selected = useNextSelection(items, list.firstLoadDone);
  useSharedSelection(items, selected, list.now);
  const open = useOpenNext();
  const refresh = useRefreshNext();
  const refreshRuns = useRefreshRuns();
  const notices = useNextNotices(list, () => {
    refreshRuns.mutate();
  });
  const activeId = selected === null ? undefined : rowIdOf(selected);
  useNextKeys({ items, selected, onOpen: open });
  useActiveOptionScroll(activeId);
  useRowKeptInView(box, activeId);
  const empty = items.length === 0 && loading.size === 0 && list.postponed === 0;
  const moreMail = mail.hasMore && sections.some(({ id }) => id === 'mail');
  return (
    <div className="nx" role="region" aria-label="Na rade">
      <NextTabs
        filter={filter}
        count={list.count}
        updatedAt={list.updatedAt}
        refreshing={refresh.isPending}
        canStartWork={agentClient !== null}
        onRefresh={() => {
          refresh.mutate();
        }}
      />
      <NewsLine runs={list.news.runs} only={list.news.only} />
      <div
        ref={box}
        className="nx-list"
        id={nextTabIds(filter).panel}
        role="tabpanel"
        aria-labelledby={nextTabIds(filter).tab}
        aria-busy={loading.size > 0}
      >
        {empty ? (
          <NextEmpty list={list} />
        ) : (
          <div
            role="listbox"
            aria-label="Čo na teba čaká"
            aria-activedescendant={activeId}
            tabIndex={0}
          >
            <NextSections
              sections={sections}
              loading={loading}
              postponed={list.postponed}
              moreMail={moreMail}
              accounts={byId}
              selected={selected}
              now={list.now}
              onSelect={selectItem}
              onOpen={open}
            />
          </div>
        )}
        {moreMail ? (
          <Button
            variant="ghost"
            className="nx-more"
            onClick={() => {
              selectFolder(INBOX);
            }}
          >
            Zobraziť všetku dôležitú poštu
          </Button>
        ) : null}
      </div>
      <NextNotices notices={notices} />
    </div>
  );
}
