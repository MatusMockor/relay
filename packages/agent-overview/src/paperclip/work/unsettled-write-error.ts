import { UnconfirmedWorkError } from '../../work/unconfirmed-work-error';

export class UnsettledWriteError extends UnconfirmedWorkError {
  constructor(message: string) {
    super(message);
    this.name = 'UnsettledWriteError';
  }
}
