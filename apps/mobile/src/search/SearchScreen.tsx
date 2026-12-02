import { useRef } from 'react';
import { AccountControl } from '../mail/AccountControl';
import { scopeParams } from '../mail/mail-list-params';
import { ThreadRow } from '../mail/ThreadRow';
import { ThreadRows } from '../mail/ThreadRows';
import { useAccountScope, useValidScope } from '../mail/use-account-scope';
import { useMobileUi } from '../state/mobile-ui-store';
import { SearchField } from './SearchField';
import { useSearchText } from './use-search-text';

export function SearchScreen() {
  const scope = useValidScope();
  const { accounts } = useAccountScope();
  const openThread = useMobileUi((state) => state.openThread);
  const { text, query, setText } = useSearchText();
  const field = useRef<HTMLInputElement>(null);
  return (
    <>
      <header className="m-head">
        <h1>Hľadať</h1>
        {accounts.length > 1 ? <AccountControl /> : null}
      </header>
      <SearchField field={field} text={text} onChange={setText} />
      {query === null ? null : (
        <ThreadRows
          params={{ view: 'inbox', everywhere: true, q: query, ...scopeParams(scope) }}
          emptyText="Nič sme nenašli"
          renderRow={(thread) => (
            <ThreadRow
              thread={thread}
              onOpen={() => {
                field.current?.blur();
                openThread(thread.id, 'search');
              }}
            />
          )}
        />
      )}
    </>
  );
}
