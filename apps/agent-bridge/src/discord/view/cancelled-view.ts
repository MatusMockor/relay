import type { LaunchDraft } from '../draft/launch-draft';
import type { MessageView } from '../rest/interaction-api';
import { textBlock } from './components';

export const CANCELLED = 'Výber bol zrušený.';

const cancelledText = ({
  earlier,
  isUnsettled,
}: Pick<LaunchDraft, 'earlier' | 'isUnsettled'>): string => {
  if (isUnsettled && earlier !== null) {
    return `${CANCELLED} Z tejto správy už vzniklo vlákno a skorší pokus mohol vytvoriť ďalšie, over to v T3 Code.`;
  }
  if (isUnsettled) {
    return `${CANCELLED} Skorší pokus však mohol vytvoriť vlákno, over to v T3 Code.`;
  }
  return earlier === null ? CANCELLED : `${CANCELLED} Z tejto správy už vzniklo vlákno.`;
};

export const cancelledView = (draft: Pick<LaunchDraft, 'earlier' | 'isUnsettled'>): MessageView => [
  textBlock(cancelledText(draft)),
];
