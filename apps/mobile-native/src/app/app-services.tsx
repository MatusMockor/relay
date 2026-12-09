import type { DeferredQueue } from '@relay/client';
import type { UrlOpener } from '@relay/local-runtime';
import { createContext, type ReactNode, useContext } from 'react';
import type { RefreshTaskApi } from '../background/refresh-task-api';
import type { GoogleSignIn } from '../features/accounts/google/google-sign-in';
import type { RegistrationGate } from '../features/accounts/registration-gate';
import type { RemovalLog } from '../features/accounts/removal-log';
import type { SendServices } from '../features/compose/send-services';
import type { AttachmentOpener } from '../features/thread/attachment-opening';
import type { MailPages } from '../features/thread/mail-pages';

export interface AppServices {
  readonly pages: MailPages;
  readonly urls: UrlOpener;
  readonly attachments: AttachmentOpener;
  readonly now: () => Date;
  readonly undoSendMs: number;
  readonly sendQueue: DeferredQueue;
  readonly sends: SendServices;
  readonly removals: RemovalLog;
  readonly google: GoogleSignIn;
  readonly signIns: RegistrationGate;
  readonly backgroundRefresh?: Pick<RefreshTaskApi, 'simulateForTesting'>;
}

const AppServicesContext = createContext<AppServices | null>(null);

export interface AppServicesProviderProps {
  readonly services: AppServices;
  readonly children: ReactNode;
}

export function AppServicesProvider({ services, children }: AppServicesProviderProps) {
  return <AppServicesContext.Provider value={services}>{children}</AppServicesContext.Provider>;
}

export const useAppServices = (): AppServices => {
  const services = useContext(AppServicesContext);
  if (services === null) {
    throw new Error('AppServicesProvider is missing');
  }
  return services;
};
