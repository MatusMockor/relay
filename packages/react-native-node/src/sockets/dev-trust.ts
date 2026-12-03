import { z } from 'zod';

export interface DevTrustPin {
  readonly port: number;
  readonly certificatePem: string;
}

export interface DevTrust {
  pinFor(host: string, port: number): string | undefined;
}

const PEM_CERTIFICATE =
  /^-----BEGIN CERTIFICATE-----\r?\n(?:[A-Za-z0-9+/]{1,76}\r?\n)*[A-Za-z0-9+/]{0,76}={0,2}\r?\n-----END CERTIFICATE-----\r?\n?$/;

const DevTrustPinSchema = z.object({
  port: z.number().int().min(1).max(65_535),
  certificatePem: z
    .string()
    .transform((pem) => `${pem.trim()}\n`)
    .pipe(z.string().regex(PEM_CERTIFICATE, 'must be exactly one PEM certificate block')),
});

const LOOPBACK_HOSTS: ReadonlySet<string> = new Set(['localhost', '127.0.0.1', '::1']);

export const isLoopbackHost = (host: string): boolean => LOOPBACK_HOSTS.has(host.toLowerCase());

export const NO_DEV_TRUST: DevTrust = { pinFor: () => undefined };

export const createDevTrust = (pins: readonly DevTrustPin[]): DevTrust => {
  const byPort = new Map(
    z
      .array(DevTrustPinSchema)
      .parse(pins)
      .map((pin) => [pin.port, pin.certificatePem] as const),
  );
  return {
    pinFor: (host, port) => (isLoopbackHost(host) ? byPort.get(port) : undefined),
  };
};
