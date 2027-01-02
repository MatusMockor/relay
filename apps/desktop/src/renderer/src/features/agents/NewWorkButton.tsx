import type { AgentSourceKind } from '@relay/shared';
import { Button, Icon } from '@relay/ui';
import { NEW_WORK_TITLE, openNewWork } from '../new-work/open-new-work';

export function NewWorkButton({ source }: { readonly source: AgentSourceKind | null }) {
  return (
    <Button
      className="nw-open"
      onClick={() => {
        openNewWork({ source });
      }}
    >
      <Icon name="plus" size={14} />
      {NEW_WORK_TITLE}
    </Button>
  );
}
