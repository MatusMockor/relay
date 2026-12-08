export interface AuthSessionOpening {
  readonly url: string;
  readonly redirectUrl: unknown;
  readonly options: unknown;
}

class AuthSessionNative {
  readonly openings: AuthSessionOpening[] = [];
  dismissals = 0;
  private pending: ((result: unknown) => void) | undefined;

  readonly openAuthSessionAsync = (
    url: string,
    redirectUrl: unknown,
    options: unknown,
  ): Promise<unknown> => {
    this.openings.push({ url, redirectUrl, options });
    return new Promise((resolve) => {
      this.pending = resolve;
    });
  };

  readonly dismissAuthSession = (): Promise<void> => {
    this.dismissals += 1;
    this.settle({ type: 'dismiss' });
    return Promise.resolve();
  };

  settle(result: unknown): void {
    const pending = this.pending;
    this.pending = undefined;
    pending?.(result);
  }

  reset(): void {
    this.openings.splice(0);
    this.dismissals = 0;
    this.pending = undefined;
  }
}

export const authSessionNative = new AuthSessionNative();

export const installAuthSessionNative = (): void => {
  const expo: unknown = Reflect.get(globalThis, 'expo');
  const modules: unknown =
    typeof expo === 'object' && expo !== null ? Reflect.get(expo, 'modules') : null;
  expect(typeof modules).toBe('object');
  if (typeof modules !== 'object' || modules === null) {
    return;
  }
  Reflect.set(modules, 'ExpoWebBrowser', authSessionNative);
};
