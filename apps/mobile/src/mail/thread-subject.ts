import { displaySubject, type ThreadSummary } from '@relay/shared';

export const subjectOf = ({ subject, jiraKey }: ThreadSummary): string => {
  const shown = displaySubject(subject, jiraKey);
  return shown === '' ? '(bez predmetu)' : shown;
};

export const subjectWithKeyOf = (thread: ThreadSummary): string =>
  [thread.jiraKey, subjectOf(thread)].filter((part) => part !== null).join(' ');
