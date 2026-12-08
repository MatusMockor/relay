import { createDevRoutes, type DevRoutes, NO_DEV_ROUTES } from '@relay/react-native-node/sockets';
import { E2eRoutesExtraSchema } from '@relay/shared/domain';
import { e2eExtraOf, type ExtraWarning, warnOnConsole } from './e2e-extra';

const E2E_ROUTES = { key: 'e2eRoutes', label: 'routes', schema: E2eRoutesExtraSchema };

export const devRoutes = (
  extra: unknown,
  nativeBundleIdentifier: string | undefined,
  warn: ExtraWarning = warnOnConsole,
): DevRoutes => {
  const configured = e2eExtraOf(extra, nativeBundleIdentifier, E2E_ROUTES, warn);
  if (configured === undefined) {
    return NO_DEV_ROUTES;
  }
  try {
    return createDevRoutes(configured.e2eRoutes);
  } catch (error) {
    warn(`Ignoring the e2e routes: ${String(error)}`);
    return NO_DEV_ROUTES;
  }
};
