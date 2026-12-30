import { useAccounts } from '@relay/client/react';
import { Button } from '@relay/ui';
import { useMemo } from 'react';
import { INBOX } from '../../state/folders';
import { setUi } from '../../state/ui-store';
import type { AgentOverviewClient } from '../agents/agent-overview-client';
import { useAgentOverview, useVisibleAgentClient } from '../agents/use-agent-overview';
import { selectFolder } from '../mail/navigation';
import { useActiveOptionScroll } from '../search/use-active-option-scroll';
import type { NextItem } from './next-item';
import { NextEmpty } from './NextEmpty';
import { NextNotices } from './NextNotices';
import { rowIdOf } from './NextRow';
import { NextSections } from './NextSections';
import { nextTabIds, NextTabs } from './NextTabs';
import { useNextKeys } from './use-next-keys';
import { useNextList } from './use-next-list';
import { useNextNotices } from './use-next-notices';
import { useNextSelection } from './use-next-selection';
import { useOpenNext } from './use-open-next';
import { useRefreshNext, useRefreshRuns } from './use-refresh-next';

const selectItem = ({ key }: NextItem): void => {
  setUi({ nextKey: key });
};

function AgentsWatch({ client }: { readonly client: AgentOverviewClient }) {
  useAgentOverview(client);
  return null;
}

export function NextView() {
  const list = useNextList();
  const { sections, items, loading, filter, mail } = list;
  const agentClient = useVisibleAgentClient();
  const accounts = useAccounts().data;
  const byId = useMemo(
    () => new Map(accounts?.map((account) => [account.id, account])),
    [accounts],
  );
  const selected = useNextSelection(items, loading.size === 0);
  const open = useOpenNext();
  const refresh = useRefreshNext();
  const refreshRuns = useRefreshRuns();
  const notices = useNextNotices(list, () => {
    refreshRuns.mutate();
  });
  const activeId = selected === null ? undefined : rowIdOf(selected);
  useNextKeys({ items, selected, onOpen: open });
  useActiveOptionScroll(activeId);
  const empty = items.length === 0 && loading.size === 0;
  const moreMail = mail.hasMore && sections.some(({ id }) => id === 'mail');
  return (
    <div className="nx" role="region" aria-label="Na rade">
      {agentClient === null ? null : <AgentsWatch client={agentClient} />}
      <NextTabs
        filter={filter}
        count={list.count}
        updatedAt={list.updatedAt}
        refreshing={refresh.isPending}
        onRefresh={() => {
          refresh.mutate();
        }}
      />
      <div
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
