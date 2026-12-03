import {
  FirstAvailableGoogleClientConfigSource,
  type GoogleClientConfigSource,
  type GoogleClientValues,
  OAuthNotConfiguredError,
  ProvidedGoogleClientConfig,
} from '@relay/local-runtime';
import { FileGoogleClientConfig } from './file-google-client-config';

type Env = Readonly<Record<string, string | undefined>>;

export interface GoogleClientConfigInputs {
  readonly env: Env;
  readonly baked: GoogleClientValues;
  readonly filePath: string;
}

export const createGoogleClientConfigSource = (
  inputs: GoogleClientConfigInputs,
): GoogleClientConfigSource =>
  new FirstAvailableGoogleClientConfigSource(
    [
      new ProvidedGoogleClientConfig({
        clientId: inputs.env.RELAY_GOOGLE_CLIENT_ID,
        clientSecret: inputs.env.RELAY_GOOGLE_CLIENT_SECRET,
      }),
      new ProvidedGoogleClientConfig(inputs.baked),
      new FileGoogleClientConfig(inputs.filePath),
    ],
    () => new OAuthNotConfiguredError(inputs.filePath),
  );
