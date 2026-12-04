import { domainToASCII as nodeDomainToASCII } from 'node:url';
import { describe, expect, it } from 'vitest';
import { createUrlDomainToAscii } from '../../../mail-core/src/parser/url-domain-to-ascii';
import {
  arabicNumberLeadingLabels,
  invalidALabels,
  uts46ParityCases,
} from '../../../mail-core/test/support/domain-fixtures';
import { installWorkerGlobals } from '../../src';
import url from '../../src/shims/url';

interface WorkerUrlGlobals {
  readonly URL: new (input: string) => { hostname: string };
}

const workerUrl = (): WorkerUrlGlobals['URL'] => {
  const seed = {};
  installWorkerGlobals({ getRandomValues: () => undefined }, seed);
  return (seed as WorkerUrlGlobals).URL;
};

describe('worker IDNA parity with node:url', () => {
  const workerDomainToAscii = createUrlDomainToAscii(workerUrl());

  it.each(uts46ParityCases)('maps %j through the worker URL like node:url', (input) => {
    expect(workerDomainToAscii(input)).toBe(nodeDomainToASCII(input));
  });

  it.each(uts46ParityCases)('maps %j through the url shim like node:url', (input) => {
    expect(url.domainToASCII(input)).toBe(nodeDomainToASCII(input));
  });

  it.each(invalidALabels)('rejects the invalid A-label %j through the worker URL', (input) => {
    expect(workerDomainToAscii(input)).toBe('');
  });

  it.each(invalidALabels)('rejects the invalid A-label %j in the url shim', (input) => {
    expect(url.domainToASCII(input)).toBe('');
  });

  it.each(arabicNumberLeadingLabels)('rejects %j in the url shim', (input) => {
    expect(url.domainToASCII(input)).toBe('');
  });
});
