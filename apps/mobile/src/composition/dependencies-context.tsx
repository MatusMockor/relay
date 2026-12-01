import type { MailClient } from '@relay/client';
import { createContext, type ReactNode, useContext } from 'react';
import type { MobilePlatform } from '../platform/MobilePlatform';

export interface AppDependencies {
  readonly client: MailClient;
  readonly platform: MobilePlatform;
  readonly now: () => Date;
  readonly undoSendMs: number;
}

const DependenciesContext = createContext<AppDependencies | null>(null);

export function DependenciesProvider({
  dependencies,
  children,
}: {
  readonly dependencies: AppDependencies;
  readonly children: ReactNode;
}) {
  return (
    <DependenciesContext.Provider value={dependencies}>{children}</DependenciesContext.Provider>
  );
}

export const useDependencies = (): AppDependencies => {
  const dependencies = useContext(DependenciesContext);
  if (dependencies === null) {
    throw new Error('DependenciesProvider chýba');
  }
  return dependencies;
};
