import type { IdentifyWindowRepository } from '../discord';
import type { BridgeDb } from './bridge-database';
import { FileIdentifyWindowRepository } from './file-identify-window-repository';
import { SharedIdentifyWindowRepository } from './shared-identify-window-repository';
import { SqliteIdentifyWindowRepository } from './sqlite-identify-window-repository';

export const createIdentifyWindows = (sharedDir: string, db: BridgeDb): IdentifyWindowRepository =>
  new SharedIdentifyWindowRepository(
    new FileIdentifyWindowRepository(sharedDir),
    new SqliteIdentifyWindowRepository(db),
  );
