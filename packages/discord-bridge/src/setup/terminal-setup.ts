import { isAbsolute } from 'node:path';
import { type BridgeConfig, loadBridgeConfig } from '../config/bridge-config';
import { type Environment, loadEnvironment } from '../config/env-file';
import { readPrivateFile } from '../secrets/private-file';
import { type SetupPaths, resolveSetupPaths } from './setup-paths';

const LOCATION_NAMES = ['HOME', 'XDG_DATA_HOME', 'AGENT_BRIDGE_ENV_FILE'] as const;

export class TerminalSetup {
  constructor(private readonly env: Environment) {}

  private get paths(): SetupPaths {
    return resolveSetupPaths(
      Object.fromEntries(LOCATION_NAMES.map((name) => [name, this.env[name]])),
    );
  }

  async exists(): Promise<boolean> {
    return (await readPrivateFile(this.paths.envFile)) !== null;
  }

  async dataDir(): Promise<string> {
    if (!(await this.exists())) {
      return this.paths.dataDir;
    }
    const configured = (await this.environment())['AGENT_BRIDGE_DATA_DIR'] ?? '';
    return isAbsolute(configured) ? configured : this.paths.dataDir;
  }

  async load(): Promise<BridgeConfig> {
    return loadBridgeConfig(await this.environment());
  }

  private environment(): Promise<Environment> {
    return loadEnvironment({ AGENT_BRIDGE_ENV_FILE: this.paths.envFile });
  }
}
