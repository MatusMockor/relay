import type { BridgeConfig } from '../config/bridge-config';
import { openBridgeDatabase } from '../persistence';
import { type DoctorCheck, passed } from './doctor-check';

export const databaseCheck = ({ dataDir }: BridgeConfig): DoctorCheck => ({
  name: 'Databáza',
  run: async () => {
    const database = await openBridgeDatabase(dataDir);
    database.close();
    return passed('dá sa otvoriť');
  },
});
