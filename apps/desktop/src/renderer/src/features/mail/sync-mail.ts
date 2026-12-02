import { describeError, type MailClient } from '@relay/client';
import { useSessionStore } from '../../session/session-store';
import { showToast } from '../../state/toast-store';

const pending = new WeakMap<MailClient, Promise<void>>();

export const syncMail = async (): Promise<void> => {
  const { phase, services } = useSessionStore.getState();
  if (phase !== 'ready' || services === null) {
    return;
  }
  const { client } = services;
  const active = pending.get(client);
  if (active !== undefined) {
    return active;
  }
  const notify = (message: string): void => {
    const current = useSessionStore.getState();
    if (current.phase === 'ready' && current.services === services) {
      showToast(message);
    }
  };
  const request = client
    .syncNow()
    .then(() => {
      notify(client.kind === 'remote' ? 'Server kontroluje poštu…' : 'Pošta je skontrolovaná');
    })
    .catch((error: unknown) => {
      notify(describeError(error));
    })
    .finally(() => {
      pending.delete(client);
    });
  pending.set(client, request);
  return request;
};
