import {
  decideMailNavigation,
  type MailNavigationRequest,
  openWindowTarget,
} from '../mail-navigation';

const FRESH = { initialLoaded: false };
const LOADED = { initialLoaded: true };

const cases: readonly (readonly [
  name: string,
  request: MailNavigationRequest,
  load: boolean,
  open: string | null,
])[] = [
  [
    'the initial document',
    { url: 'about:blank', navigationType: 'other', isTopFrame: true },
    true,
    null,
  ],
  [
    'an initial document without a top frame flag',
    { url: 'about:blank', navigationType: 'other' },
    false,
    null,
  ],
  ['a click on about:blank', { url: 'about:blank', navigationType: 'click' }, false, null],
  [
    'a top frame https link',
    { url: 'https://a.example', navigationType: 'click', isTopFrame: true },
    false,
    'https://a.example',
  ],
  [
    'a top frame mailto link',
    { url: 'mailto:x@relay.test', navigationType: 'click', isTopFrame: true },
    false,
    'mailto:x@relay.test',
  ],
  [
    'a target blank link',
    { url: 'https://a.example', navigationType: 'click', isTopFrame: false },
    false,
    'https://a.example',
  ],
  [
    'an automatic https navigation',
    { url: 'https://a.example', navigationType: 'other' },
    false,
    null,
  ],
  [
    'an initial document in a subframe',
    { url: 'about:blank', navigationType: 'other', isTopFrame: false },
    false,
    null,
  ],
  ['a javascript link', { url: 'javascript:alert(1)', navigationType: 'click' }, false, null],
  ['a data link', { url: 'data:text/html,x', navigationType: 'click' }, false, null],
  ['a file link', { url: 'file:///etc/passwd', navigationType: 'click' }, false, null],
  ['a tel link', { url: 'tel:123', navigationType: 'click' }, false, null],
  ['a custom scheme link', { url: 'relay://x', navigationType: 'click' }, false, null],
  ['an about fragment link', { url: 'about:blank#x', navigationType: 'click' }, false, null],
  [
    'a form submit to https',
    { url: 'https://a.example', navigationType: 'formsubmit' },
    false,
    null,
  ],
];

describe('mail navigation', () => {
  it.each(cases)(
    'opens allowed links in the system browser and blocks the rest: %s',
    (_name, request, load, open) => {
      expect(decideMailNavigation(request, FRESH)).toEqual({ load, open });
    },
  );

  it('allows the initial document only once', () => {
    const refresh = { url: 'about:blank', navigationType: 'other', isTopFrame: true };

    expect(decideMailNavigation(refresh, FRESH)).toEqual({ load: true, open: null });
    expect(decideMailNavigation(refresh, LOADED)).toEqual({ load: false, open: null });
  });

  it('keeps opening clicked links after the initial document loaded', () => {
    expect(
      decideMailNavigation({ url: 'https://a.example', navigationType: 'click' }, LOADED),
    ).toEqual({ load: false, open: 'https://a.example' });
  });

  it('routes new-window requests through the same check', () => {
    expect(openWindowTarget('https://a.example')).toBe('https://a.example');
    expect(openWindowTarget('mailto:x@relay.test')).toBe('mailto:x@relay.test');
    expect(openWindowTarget('javascript:alert(1)')).toBeNull();
    expect(openWindowTarget('tel:123')).toBeNull();
    expect(openWindowTarget('relay://x')).toBeNull();
  });
});
