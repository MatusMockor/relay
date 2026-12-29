export class FakeToolFailure {
  constructor(
    readonly code: string,
    readonly message: string,
  ) {}
}

export class FakeInvalidArguments {
  constructor(readonly message: string) {}
}
