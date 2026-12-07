export interface DevToolsProcess {
  readonly pid: number;
  readonly command: string;
}

const portOf = (devServer: string): string | null => {
  if (!URL.canParse(devServer)) {
    return null;
  }
  const url = new URL(devServer);
  return url.port === '' ? '8081' : url.port;
};

const frontendPattern = (port: string): RegExp =>
  new RegExp(`--frontendUrl=https?://(127\\.0\\.0\\.1|localhost|\\[::1\\]):${port}/`);

export const parseProcesses = (listing: string): DevToolsProcess[] =>
  listing.split('\n').flatMap((line) => {
    const match = /^\s*(\d+)\s+(.*)$/.exec(line);
    return match === null ? [] : [{ pid: Number(match[1]), command: match[2] ?? '' }];
  });

export const ourDevTools = (
  processes: readonly DevToolsProcess[],
  devServer: string,
  shellPath: string,
): DevToolsProcess[] => {
  const port = portOf(devServer);
  if (port === null) {
    return [];
  }
  const frontend = frontendPattern(port);
  return processes.filter(({ command }) => command.startsWith(shellPath) && frontend.test(command));
};
