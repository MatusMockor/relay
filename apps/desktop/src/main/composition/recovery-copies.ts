import { JsonRecoveryCopyRepository } from '../recovery/json-recovery-copy-repository';
import { WindowRecoveryCopies } from '../recovery/window-recovery-copies';
import type { LocalPaths } from './local-paths';

export const createWindowRecoveryCopies = ({
  recoveryCopies,
}: Pick<LocalPaths, 'recoveryCopies'>): WindowRecoveryCopies =>
  new WindowRecoveryCopies(new JsonRecoveryCopyRepository(recoveryCopies));
