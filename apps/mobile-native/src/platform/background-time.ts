export interface BackgroundToken {
  end(): void;
}

export type BackgroundBegin = BackgroundToken | 'refused' | 'expired';

export interface BackgroundTime {
  begin(onExpired: () => void): BackgroundBegin;
}

export type ProblemLog = (line: string) => void;

export const warnInConsole: ProblemLog = (line) => {
  console.warn(`[relay] ${line}`);
};
