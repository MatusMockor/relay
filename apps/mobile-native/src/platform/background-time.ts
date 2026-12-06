export interface BackgroundToken {
  end(): void;
}

export interface BackgroundTime {
  begin(onExpired: () => void): BackgroundToken | null;
}

export type ProblemLog = (line: string) => void;

export const warnInConsole: ProblemLog = (line) => {
  console.warn(`[relay] ${line}`);
};
