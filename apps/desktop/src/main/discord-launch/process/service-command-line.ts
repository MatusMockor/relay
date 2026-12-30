export type ProcessEnvironment = Readonly<Record<string, string | undefined>>;

export interface ServiceCommandLine {
  readonly command: string;
  readonly args: readonly string[];
  readonly env: Readonly<Record<string, string>>;
}

const PRIVATE_NAMES = /^(DISCORD_|AGENT_BRIDGE_|T3_|RELAY_|NODE_OPTIONS$)/;

export const serviceEnvironment = (
  inherited: ProcessEnvironment,
  { env }: ServiceCommandLine,
): Record<string, string> => ({
  ...Object.fromEntries(
    Object.entries(inherited).filter(
      (entry): entry is [string, string] => entry[1] !== undefined && !PRIVATE_NAMES.test(entry[0]),
    ),
  ),
  ...env,
});
