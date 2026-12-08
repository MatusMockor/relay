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
    return refreshFailed('accounts_failed');
  }
  if (accounts.data.length === 0) {
    return REFRESHED;
  }
  if (stopped.aborted) {
    return STOPPED;
  }
  const synced = await bridge.invoke('local.sync.now', {});
  if (!synced.ok) {
    return refreshFailed('sync_failed');
  }
  return REFRESHED;
};

const runSteps = async (
  acquire: (stopped: AbortSignal) => Promise<MobileSession>,
  stopped: AbortSignal,
): Promise<RefreshStep> => {
  const session = await acquire(stopped);
  if (!(await booted(session))) {
    return refreshFailed('not_ready');
  }
  if (stopped.aborted) {
    return STOPPED;
  }
  return syncAll(session, stopped);
};

export const refreshSteps = (
  acquire: (stopped: AbortSignal) => Promise<MobileSession>,
  stopped: AbortSignal,
): Promise<RefreshStep> => runSteps(acquire, stopped).catch(() => refreshFailed('error'));
