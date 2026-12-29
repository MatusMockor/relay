import type { BridgeConfig } from '../config/bridge-config';
import { openBridgeDatabase } from '../persistence';
import { type DoctorCheck, passed } from './doctor-check';

export const databaseCheck = ({ dataDir }: BridgeConfig): DoctorCheck => ({
  name: 'Databáza',
  run: () => {
    openBridgeDatabase(dataDir).close();
    return Promise.resolve(passed('dá sa otvoriť'));
  },
});
