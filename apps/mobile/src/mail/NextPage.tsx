import type { ListPaging } from '@relay/client/react';
import type { RefObject } from 'react';
import { usePageLoader } from './use-page-loader';

export interface NextPageProps {
  readonly paging: ListPaging;
  readonly cursor: string;
  readonly scroller: RefObject<HTMLElement | null>;
}

const statusOf = ({ loadingMore, failed }: ListPaging): string => {
  if (loadingMore) {
    return 'Načítavam ďalšie konverzácie…';
  }
  return failed ? 'Ďalšie konverzácie sa nepodarilo načítať.' : '';
};

export function NextPage({ paging, cursor, scroller }: NextPageProps) {
  const { end, load } = usePageLoader(paging, cursor, scroller);
  return (
    <div ref={end} className="m-status next">
      <p role="status">{statusOf(paging)}</p>
      <button type="button" className="m-list-button" disabled={paging.loadingMore} onClick={load}>
        {paging.failed ? 'Skúsiť znova' : 'Načítať ďalšie'}
      </button>
    </div>
  );
}
