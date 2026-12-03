import type { RelayBridge } from '@relay/shared';
import type { TaskSystemClient } from '../data/TaskSystemClient';
import { unwrap } from './unwrap';

export const createLocalTaskSystemClient = (bridge: RelayBridge): TaskSystemClient => ({
  listTaskSystems: () => unwrap(bridge.invoke('local.taskSystems.list')),
  connectTaskSystem: (input) => unwrap(bridge.invoke('local.taskSystems.connect', input)),
  disconnectTaskSystem: async (connectionId) => {
    await unwrap(bridge.invoke('local.taskSystems.disconnect', { connectionId }));
  },
  listTaskSystemTasks: (connectionId) =>
    unwrap(bridge.invoke('local.taskSystems.tasks', { connectionId })),
});
