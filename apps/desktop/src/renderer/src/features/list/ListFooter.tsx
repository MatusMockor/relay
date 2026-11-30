import type { ListPaging } from '@relay/client/react';
import { Button } from '@relay/ui';

export function ListFooter({ paging }: { readonly paging: ListPaging }) {
  if (paging.failed) {
    return (
      <div className="a-more" role="status">
        <span>Staršie konverzácie sa nepodarilo načítať.</span>
        <Button onClick={paging.retry}>Skúsiť znova</Button>
      </div>
    );
  }
  if (paging.loadingMore) {
    return (
      <div className="a-more" role="status">
        Načítavam staršie konverzácie…
      </div>
    );
  }
  return null;
}
