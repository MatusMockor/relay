import { createInterface } from 'node:readline';
import Database from 'better-sqlite3';
import { join } from 'node:path';
import { openBridgeDatabase, SqliteLaunchRecordRepository } from '../../src/persistence';
import { startedLaunch } from './launch-records';

const [dataDir = ''] = process.argv.slice(2);
const database = await openBridgeDatabase(dataDir);
const records = new SqliteLaunchRecordRepository(database.db);
let written = 0;

const write = async (count: number): Promise<void> => {
  for (let index = 0; index < count; index += 1) {
    written += 1;
    await records.save(startedLaunch(`key-${String(written)}`));
    await new Promise(setImmediate);
  }
};

const lock = (): void => {
  new Database(join(dataDir, 'agent-bridge.sqlite')).exec('BEGIN IMMEDIATE');
};

process.stdout.write('ready\n');
for await (const line of createInterface({ input: process.stdin })) {
  const [command, count] = line.split(' ');
  if (command === 'lock') {
    lock();
  }
  if (command === 'write') {
    await write(Number(count));
  }
  process.stdout.write(`${line}\n`);
}
database.close();
