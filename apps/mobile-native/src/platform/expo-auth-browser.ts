import { ValidationError } from '@relay/engine';
import { GOOGLE_AUTH_ENDPOINT } from '@relay/mail-core';
import type { AuthBrowser, AuthBrowseResult } from '@relay/mobile-core';
import type { MobileGoogleConfig } from '@relay/shared/domain';
import * as WebBrowser from 'expo-web-browser';
import { z } from 'zod';

export type AuthSessionBrowser = Pick<
  typeof WebBrowser,
  'openAuthSessionAsync' | 'dismissAuthSession'
>;

const CANCEL: AuthBrowseResult = { type: 'cancel' };

const SuccessSchema = z.object({ type: z.literal('success'), url: z.string() });

const parsedUrl = (value: string): URL | null => (URL.canParse(value) ? new URL(value) : null);

export class ExpoAuthBrowser implements AuthBrowser {
  private activeFlight: string | undefined;

  constructor(
    private readonly config: MobileGoogleConfig,
    private readonly web: AuthSessionBrowser = WebBrowser,
  ) {}

  async browse(
    flightId: string,
    url: string,
    redirectUri: string,
    ephemeral: boolean,
  ): Promise<AuthBrowseResult> {
    if (!this.allows(url, redirectUri)) {
      throw new ValidationError('Unexpected Google sign-in page');
    }
    this.activeFlight = flightId;
    const outcome = await this.web
      .openAuthSessionAsync(url, redirectUri, { preferEphemeralSession: ephemeral })
      .catch((error: unknown) => {
        this.release(flightId);
        throw error;
      });
    if (this.activeFlight !== flightId) {
      return CANCEL;
    }
    this.activeFlight = undefined;
    const success = SuccessSchema.safeParse(outcome);
    if (!success.success) {
      return CANCEL;
    }
    return { type: 'success', url: success.data.url };
  }

  dismiss(flightId: string): Promise<void> {
    if (this.activeFlight !== flightId) {
      return Promise.resolve();
    }
    this.activeFlight = undefined;
    this.web.dismissAuthSession();
    return Promise.resolve();
  }

  private release(flightId: string): void {
    if (this.activeFlight === flightId) {
      this.activeFlight = undefined;
    }
  }

  private allows(url: string, redirectUri: string): boolean {
    const page = parsedUrl(url);
    const endpoint = parsedUrl(this.config.authEndpoint ?? GOOGLE_AUTH_ENDPOINT);
    return (
      redirectUri === this.config.redirectUri &&
      page !== null &&
      endpoint !== null &&
      page.origin === endpoint.origin &&
      page.pathname === endpoint.pathname &&
      page.username === '' &&
      page.password === '' &&
      !url.includes('#')
    );
  }
}
