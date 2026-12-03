import type { ThreadSummary } from '@relay/shared/domain';

export const senderOf = (thread: ThreadSummary): string => {
  const sender = thread.lastSender ?? thread.participants[0];
  if (sender === undefined) {
    return 'Nová správa';
  }
  return sender.name ?? sender.email;
};

export const digestBody = (count: number): string => {
  if (count === 1) {
    return 'Máš 1 novú správu';
  }
  if (count < 5) {
    return `Máš ${String(count)} nové správy`;
  }
  return `Máš ${String(count)} nových správ`;
};
