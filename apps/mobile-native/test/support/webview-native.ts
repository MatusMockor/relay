export interface NativeLoadDecision {
  readonly shouldStart: boolean;
  readonly lockIdentifier: number;
}

export const nativeLoadDecisions: NativeLoadDecision[] = [];

export const webViewNativeModule = {
  __esModule: true,
  default: {
    shouldStartLoadWithLockIdentifier: (shouldStart: boolean, lockIdentifier: number): void => {
      nativeLoadDecisions.push({ shouldStart, lockIdentifier });
    },
  },
};
