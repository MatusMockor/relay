import { LauncherDialog } from './LauncherDialog';
import { closeLauncher, useLauncherStore } from './launcher-store';
import { useLauncherClient } from './use-launcher-client';

export function LauncherHost() {
  const client = useLauncherClient();
  const opening = useLauncherStore((state) => state.opening);
  if (client === null || opening === null) {
    return null;
  }
  return (
    <LauncherDialog key={opening.id} client={client} opening={opening} onClose={closeLauncher} />
  );
}
