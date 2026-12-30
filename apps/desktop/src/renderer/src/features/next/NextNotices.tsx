import { Button } from '@relay/ui';
import type { NextNotice } from './use-next-notices';

export function NextNotices({ notices }: { readonly notices: readonly NextNotice[] }) {
  return notices.map(({ key, text, action }) => (
    <div key={key} className="nx-notice" role="status">
      <span>{text}</span>
      {action === null ? null : (
        <Button variant="ghost" onClick={action.run}>
          {action.label}
        </Button>
      )}
    </div>
  ));
}
