import type { GreenMailTestInfra } from './index';

export const GOOGLE_TEST_CLIENT_ID = '000000000000-relaye2e.apps.googleusercontent.com';

export const GOOGLE_TEST_REDIRECT_URI =
  'com.googleusercontent.apps.000000000000-relaye2e:/oauth2redirect';

export interface GoogleTestConfig {
  readonly clientId: string;
  readonly redirectUri: string;
  readonly authEndpoint: string;
  readonly tokenEndpoint: string;
  readonly ephemeralSession: boolean;
}

export const googleTestConfig = (stub: {
  readonly authUrl: string;
  readonly tokenUrl: string;
}): GoogleTestConfig => ({
  clientId: GOOGLE_TEST_CLIENT_ID,
  redirectUri: GOOGLE_TEST_REDIRECT_URI,
  authEndpoint: stub.authUrl,
  tokenEndpoint: stub.tokenUrl,
  ephemeralSession: true,
});

export interface TestRouteEnd {
  readonly host: string;
  readonly port: number;
}

export interface TestRoute {
  readonly from: TestRouteEnd;
  readonly to: TestRouteEnd;
}

export const gmailTestRoutes = (greenmail: GreenMailTestInfra): readonly TestRoute[] => [
  {
    from: { host: 'imap.gmail.com', port: 993 },
    to: { host: greenmail.host, port: greenmail.imapsPort },
  },
  {
    from: { host: 'smtp.gmail.com', port: 465 },
    to: { host: greenmail.host, port: greenmail.smtpsPort },
  },
];
