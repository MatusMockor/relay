import type { RelayBridge } from '@relay/shared';
import type { RecoveryCopies } from './recovery-copies';
import { unwrapIpc } from './unwrap-ipc';

export const createElectronRecoveryCopies = (bridge: RelayBridge): RecoveryCopies => ({
  list: () => unwrapIpc(bridge.invoke('app.recovery.list')),
  put: async (copy) => {
    await unwrapIpc(bridge.invoke('app.recovery.put', copy));
  },
  remove: async (id) => {
    await unwrapIpc(bridge.invoke('app.recovery.remove', { id }));
  },
  claim: (id) => unwrapIpc(bridge.invoke('app.recovery.claim', { id })),
  release: async (id) => {
    await unwrapIpc(bridge.invoke('app.recovery.release', { id }));
  },
});
