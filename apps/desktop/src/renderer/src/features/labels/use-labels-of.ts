import { useLabels } from '@relay/client/react';
import type { Label, LabelId } from '@relay/shared';

export const useLabelsOf = (labelIds: readonly LabelId[]): Label[] => {
  const labels = useLabels().data ?? [];
  return labelIds.flatMap((id) => labels.filter((label) => label.id === id));
};
