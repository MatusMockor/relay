import type { DraftContent, RecoveryCopy } from '@relay/shared';

export interface UnsavedText extends Pick<RecoveryCopy, 'stage' | 'messageIdHeader'> {
  readonly content: DraftContent;
}

export const writtenText = (content: DraftContent): UnsavedText => ({
  content,
  stage: 'writing',
  messageIdHeader: null,
});

export const versionOf = ({ content }: UnsavedText): string => JSON.stringify(content);

export const hasWords = ({ content: { subject, body } }: UnsavedText): boolean =>
  subject.trim() !== '' || body.trim() !== '';
