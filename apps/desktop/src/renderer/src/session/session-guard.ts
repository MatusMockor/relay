import type { MailClient } from '@relay/client';
import { useSessionStore } from './session-store';

export type SessionGuard = () => boolean;

export const guardSession =
  (client: MailClient): SessionGuard =>
  () =>
    useSessionStore.getState().services?.client === client;
