export interface FlowFixture {
  readonly env: Readonly<Record<string, string>>;
  close(): Promise<void>;
}

export const NO_FIXTURE: FlowFixture = { env: {}, close: () => Promise.resolve() };

export type FlowFixtureStart =
  | { readonly ok: true; readonly fixture: FlowFixture }
  | { readonly ok: false; readonly reason: string };
