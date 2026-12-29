import { useChatEnabled } from '@relay/client/react';
import { UNIFIED } from '../../state/folders';
import { UNIFIED_LABEL } from '../sources/use-source-title';
import { SourceFolder } from './SourceFolder';
import { useUnifiedUnread } from './use-unified-unread';

function UnifiedFolderRow() {
  return (
    <SourceFolder
      folder={UNIFIED}
      icon="layers"
      label={UNIFIED_LABEL}
      title="Pošta a Slack v jednom zozname (G V)"
      count={useUnifiedUnread()}
    />
  );
}

export function UnifiedFolder() {
  return useChatEnabled() ? <UnifiedFolderRow /> : null;
}
