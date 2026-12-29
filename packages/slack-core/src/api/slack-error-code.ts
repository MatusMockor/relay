const CODE = /^[a-z][a-z0-9_]{0,63}$/;

export class SlackErrorCode extends Error {
  readonly code: string;

  constructor(code: string) {
    const safe = CODE.test(code) ? code : 'unknown_error';
    super(safe);
    this.name = 'SlackErrorCode';
    this.code = safe;
  }
}

export const slackErrorCodeOf = (error: unknown): string | null => {
  if (!(error instanceof Error) || !(error.cause instanceof SlackErrorCode)) {
    return null;
  }
  return error.cause.code;
};
