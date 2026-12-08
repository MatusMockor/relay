import { z } from 'zod';
import { isLoopbackHost } from './dev-trust';

export interface DevRouteEndpoint {
  readonly host: string;
  readonly port: number;
}

export interface DevRoute {
  readonly from: DevRouteEndpoint;
  readonly to: DevRouteEndpoint;
}

export interface DevRoutes {
  routeFor(host: string, port: number): DevRouteEndpoint;
}

const endpointKey = (host: string, port: number): string => `${host.toLowerCase()}:${port}`;

const EndpointSchema = z.object({
  host: z.string().min(1),
  port: z.number().int().min(1).max(65_535),
});

const DevRoutesSchema = z
  .array(
    z.object({
      from: EndpointSchema.refine(({ host }) => !isLoopbackHost(host), 'must not be loopback'),
      to: EndpointSchema.refine(({ host }) => isLoopbackHost(host), 'must be loopback'),
    }),
  )
  .refine(
    (routes) =>
      new Set(routes.map(({ from }) => endpointKey(from.host, from.port))).size === routes.length,
    'must have one route per host and port',
  );

export const NO_DEV_ROUTES: DevRoutes = { routeFor: (host, port) => ({ host, port }) };

export const createDevRoutes = (routes: readonly DevRoute[]): DevRoutes => {
  const byEndpoint = new Map(
    DevRoutesSchema.parse(routes).map(
      ({ from, to }) => [endpointKey(from.host, from.port), to] as const,
    ),
  );
  return {
    routeFor: (host, port) => {
      const to = byEndpoint.get(endpointKey(host, port));
      return to === undefined ? { host, port } : { host: to.host, port: to.port };
    },
  };
};
