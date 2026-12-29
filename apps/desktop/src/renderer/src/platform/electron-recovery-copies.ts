import type { RelayBridge } from '@relay/shared';
import type { RecoveryCopies } from './recovery-copies';
import { unwrapIpc } from './unwrap-ipc';

export const createElectronRecoveryCopies = (bridge: RelayBridge): RecoveryCopies => ({
  list: () => unwrapIpc(bridge.invoke('mail.recovery.list')),
  put: async (copy) => {
    await unwrapIpc(bridge.invoke('mail.recovery.put', copy));
  },
  remove: async (id) => {
    await unwrapIpc(bridge.invoke('mail.recovery.remove', { id }));
  },
});
