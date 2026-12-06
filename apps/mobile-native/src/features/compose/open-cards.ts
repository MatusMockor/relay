import { appToasts } from '../../ui/toasts';

export const openCardKey = (journalId: string): string => `send-open-${journalId}`;

export const retireOpenCard = (journalId: string): void => {
  appToasts.closeOf(openCardKey(journalId));
};
