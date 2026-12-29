import type { LaunchDraft } from '../draft/launch-draft';
import type { MessageView } from '../rest/interaction-api';
import { textBlock } from './components';

export const NOTHING_STARTED = 'Zrušené. Nič sa nespustilo.';

const cancelledText = ({
  earlier,
  isUnsettled,
}: Pick<LaunchDraft, 'earlier' | 'isUnsettled'>): string => {
  if (isUnsettled) {
    return 'Zrušené. Skorší pokus však mohol vytvoriť vlákno, over to v T3 Code.';
  }
  return earlier === null ? NOTHING_STARTED : 'Zrušené. Ďalšie vlákno sa nespustilo.';
};

export const cancelledView = (draft: Pick<LaunchDraft, 'earlier' | 'isUnsettled'>): MessageView => [
  textBlock(cancelledText(draft)),
];
