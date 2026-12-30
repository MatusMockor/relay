import { EmptySource } from '../list/EmptyState';

export function NextView() {
  return (
    <div className="a-list" role="region" aria-label="Na rade">
      <EmptySource title="Na rade" text="Zatiaľ tu nič nie je." />
    </div>
  );
}
