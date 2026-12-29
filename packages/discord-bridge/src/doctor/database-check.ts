import type { BridgeConfig } from '../config/bridge-config';
import { openBridgeDatabase } from '../persistence';
import { type DoctorCheck, passed } from './doctor-check';

export const databaseCheck = ({ dataDir, migrationsFolder }: BridgeConfig): DoctorCheck => ({
  name: 'Databáza',
  run: async () => {
    const database = await openBridgeDatabase(dataDir, migrationsFolder);
    database.close();
    return passed('dá sa otvoriť');
  },
});
