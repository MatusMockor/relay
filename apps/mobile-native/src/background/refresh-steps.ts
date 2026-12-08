import type { MobileSession } from '../session/mobile-session';
import { REFRESHED, refreshFailed, type RefreshStep } from './refresh-step';

const STOPPED = refreshFailed('stopped');

const booted = (session: MobileSession): Promise<boolean> =>
  session.connection.ready.then(
    () => true,
    () => false,
  );

const syncAll = async (session: MobileSession, stopped: AbortSignal): Promise<RefreshStep> => {
  const { bridge } = session.connection;
  const accounts = await bridge.invoke('local.accounts.list');
  if (!accounts.ok) {
    return refreshFailed(`accounts ${accounts.error.code}`);
  }
  if (accounts.data.length === 0) {
    return REFRESHED;
  }
  if (stopped.aborted) {
    return STOPPED;
  }
  const synced = await bridge.invoke('local.sync.now', {});
  if (!synced.ok) {
    return refreshFailed(`sync ${synced.error.code}: ${synced.error.message}`);
  }
  return REFRESHED;
};

const runSteps = async (
  acquire: () => MobileSession,
  stopped: AbortSignal,
): Promise<RefreshStep> => {
  const session = acquire();
  if (!(await booted(session))) {
    return refreshFailed('boot');
  }
  if (stopped.aborted) {
    return STOPPED;
  }
  return syncAll(session, stopped);
};

export const refreshSteps = (
  acquire: () => MobileSession,
  stopped: AbortSignal,
): Promise<RefreshStep> =>
  runSteps(acquire, stopped).catch((error: unknown) =>
    refreshFailed(`error ${error instanceof Error ? error.name : typeof error}`),
  );
