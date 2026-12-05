import { isExternalUrl } from '@relay/client/mail-html';

export interface MailNavigationRequest {
  readonly url: string;
  readonly navigationType?: string;
  readonly isTopFrame?: boolean;
}

export interface MailNavigationState {
  readonly initialLoaded: boolean;
}

export interface MailNavigationDecision {
  readonly load: boolean;
  readonly open: string | null;
}

const INITIAL_DOCUMENT = 'about:blank';
const INITIAL_LOAD: MailNavigationDecision = { load: true, open: null };
const BLOCKED: MailNavigationDecision = { load: false, open: null };

const isInitialDocument = ({ url, navigationType, isTopFrame }: MailNavigationRequest): boolean =>
  url === INITIAL_DOCUMENT && navigationType === 'other' && isTopFrame !== false;

export const openWindowTarget = (url: string): string | null => (isExternalUrl(url) ? url : null);

export const decideMailNavigation = (
  request: MailNavigationRequest,
  { initialLoaded }: MailNavigationState,
): MailNavigationDecision => {
  if (isInitialDocument(request) && !initialLoaded) {
    return INITIAL_LOAD;
  }
  if (request.navigationType !== 'click') {
    return BLOCKED;
  }
  return { load: false, open: openWindowTarget(request.url) };
};
