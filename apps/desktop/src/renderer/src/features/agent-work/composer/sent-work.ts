import type { AgentWorkDetail } from '@relay/shared';
import { matchFiles, type SentFile } from '../../sent-files/sent-files';
import type { WorkComposerState } from './work-composer-store';

type Sent = Pick<WorkComposerState, 'send'>;

export const missingFilesOf = ({ send }: Sent): readonly SentFile[] =>
  send.kind === 'uncertain' ? matchFiles(send.attempt.files, send.uploads).missing : [];

export const isSentElsewhere = (
  { send }: Sent,
  { sourceKey }: Pick<AgentWorkDetail, 'sourceKey'>,
): boolean => send.kind === 'uncertain' && send.attempt.sourceKey !== sourceKey;
