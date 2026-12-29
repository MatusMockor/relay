import {
  LauncherPairingCodeSchema,
  LauncherServerUrlSchema,
  type LauncherSignInInput,
  type LauncherSignInResult,
} from '@relay/shared';

export interface SignInValues {
  readonly serverUrl: string;
  readonly pairingCode: string;
  readonly allowEdits: boolean;
}

export type SignInErrors = Partial<Record<'serverUrl' | 'pairingCode', string>>;

export type SignInFormResult =
  | { readonly ok: true; readonly input: LauncherSignInInput }
  | { readonly ok: false; readonly errors: SignInErrors };

type SignInFailure = Extract<LauncherSignInResult, { readonly status: 'failed' }>['reason'];

export const SIGN_IN_FAILURES: Readonly<Record<SignInFailure, string>> = {
  'pairing-rejected': 'T3 Code párovací kód neprijal. Vytvor nový a skús to znova.',
  unreachable: 'T3 Code na tejto adrese neodpovedá. Skontroluj adresu a či server beží.',
  protocol: 'Server neodpovedal ako T3 Code. Skontroluj adresu.',
};

export const parseSignInForm = (values: SignInValues): SignInFormResult => {
  const serverUrl = LauncherServerUrlSchema.safeParse(values.serverUrl);
  const pairingCode = LauncherPairingCodeSchema.safeParse(values.pairingCode);
  if (serverUrl.success && pairingCode.success) {
    return {
      ok: true,
      input: {
        serverUrl: serverUrl.data,
        pairingCode: pairingCode.data,
        allowEdits: values.allowEdits,
      },
    };
  }
  return {
    ok: false,
    errors: {
      serverUrl: serverUrl.error?.issues[0]?.message,
      pairingCode: pairingCode.error?.issues[0]?.message,
    },
  };
};
