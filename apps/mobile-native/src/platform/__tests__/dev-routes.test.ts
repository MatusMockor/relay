import { E2E_BUNDLE_IDENTIFIER, PRODUCTION_BUNDLE_IDENTIFIER } from '../../../app-variant';
import { devRoutes } from '../dev-routes';

const GMAIL_ROUTES = {
  e2eRoutes: [
    { from: { host: 'imap.gmail.com', port: 993 }, to: { host: '127.0.0.1', port: 3993 } },
    { from: { host: 'smtp.gmail.com', port: 465 }, to: { host: '127.0.0.1', port: 3465 } },
  ],
};

const recordingWarn = () => {
  const warnings: string[] = [];
  return { warnings, warn: (line: string) => warnings.push(line) };
};

describe('devRoutes', () => {
  it('routes only in the e2e build', () => {
    const { warnings, warn } = recordingWarn();

    const e2e = devRoutes(GMAIL_ROUTES, E2E_BUNDLE_IDENTIFIER, warn);
    const production = devRoutes(GMAIL_ROUTES, PRODUCTION_BUNDLE_IDENTIFIER, warn);
    const unknownBuild = devRoutes(GMAIL_ROUTES, undefined, warn);
    const unrouted = devRoutes({ coreRuntime: 'worker' }, E2E_BUNDLE_IDENTIFIER, warn);

    expect(e2e.routeFor('imap.gmail.com', 993)).toEqual({ host: '127.0.0.1', port: 3993 });
    expect(e2e.routeFor('smtp.gmail.com', 465)).toEqual({ host: '127.0.0.1', port: 3465 });
    expect(e2e.routeFor('imap.gmail.com', 143)).toEqual({ host: 'imap.gmail.com', port: 143 });
    [production, unknownBuild, unrouted].forEach((routes) => {
      expect(routes.routeFor('imap.gmail.com', 993)).toEqual({ host: 'imap.gmail.com', port: 993 });
    });
    expect(warnings).toEqual([
      'Ignoring the e2e routes configuration: sk.relay.mobile is not the e2e build',
      'Ignoring the e2e routes configuration: undefined is not the e2e build',
    ]);
  });

  it.each([
    [{ e2eRoutes: 'gmail' }, 'Ignoring the e2e routes configuration'],
    [
      { e2eRoutes: [{ from: { host: 'imap.gmail.com' } }] },
      'Ignoring the e2e routes configuration',
    ],
    [
      {
        e2eRoutes: [
          { from: { host: 'imap.gmail.com', port: 993 }, to: { host: 'relay.test', port: 3993 } },
        ],
      },
      'Ignoring the e2e routes',
    ],
    [
      {
        e2eRoutes: [
          { from: { host: 'imap.gmail.com', port: 993 }, to: { host: '127.0.0.1', port: 3993 } },
          { from: { host: 'IMAP.gmail.com', port: 993 }, to: { host: '127.0.0.1', port: 4993 } },
        ],
      },
      'Ignoring the e2e routes',
    ],
  ])('ignores malformed routes with a warning (%#)', (extra, warning) => {
    const { warnings, warn } = recordingWarn();

    const routes = devRoutes(extra, E2E_BUNDLE_IDENTIFIER, warn);

    expect(routes.routeFor('imap.gmail.com', 993)).toEqual({ host: 'imap.gmail.com', port: 993 });
    expect(warnings).toEqual([expect.stringContaining(warning)]);
  });
});
