export interface FlowFixture {
  readonly env: Readonly<Record<string, string>>;
  close(): Promise<void>;
}

export const NO_FIXTURE: FlowFixture = { env: {}, close: () => Promise.resolve() };
