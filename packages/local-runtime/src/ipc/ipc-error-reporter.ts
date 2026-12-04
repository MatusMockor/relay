import { isEngineError, type Logger } from '@relay/engine';
import type { IpcInvokeChannel } from '@relay/shared/ipc';
import type { IpcErrorReporter } from './invoke-router';
import { transportFailureOf } from './transport-failure';

const SEND_CHANNEL: IpcInvokeChannel = 'local.send';

export const createIpcErrorReporter =
  (logger?: Logger): IpcErrorReporter =>
  (channel, error) => {
    if (!isEngineError(error) || error.code === 'internal') {
      logger?.error('IPC call failed unexpectedly', { channel, error });
      return;
    }
    if (channel === SEND_CHANNEL && error.code === 'provider_error') {
      logger?.warn('IPC call failed', { channel, code: error.code, ...transportFailureOf(error) });
      return;
    }
    logger?.debug('IPC call failed', { channel, code: error.code, message: error.message });
  };
