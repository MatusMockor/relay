export interface DiscordCheck {
  readonly id: string;
}

const NO_CHECKS: readonly DiscordCheck[] = [];

export const useDiscordChecks = (): readonly DiscordCheck[] => NO_CHECKS;
