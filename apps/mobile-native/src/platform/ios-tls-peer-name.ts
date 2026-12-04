const ALTNAME_INVALID = 'ERR_TLS_CERT_ALTNAME_INVALID';

export interface IosTlsVerifiedPeer {
  readonly connectHostIsThePeerName: string;
}

export interface IosExactLeafPin {
  readonly ca?: string;
}

export class ServernameIsNotTheIosVerifiedConnectHostError extends Error {
  readonly code = ALTNAME_INVALID;

  constructor(connectHost: string, servername: string) {
    super(
      `iOS TLS verifies the certificate against the connect host "${connectHost}", so the different servername "${servername}" cannot be verified`,
    );
    this.name = 'ServernameIsNotTheIosVerifiedConnectHostError';
  }
}

const comparablePeerName = (name: string): string => name.toLowerCase().replace(/\.$/, '');

export const iosTlsVerifiedPeer = (connectHost: string, servername: string): IosTlsVerifiedPeer => {
  if (comparablePeerName(servername) !== comparablePeerName(connectHost)) {
    throw new ServernameIsNotTheIosVerifiedConnectHostError(connectHost, servername);
  }
  return { connectHostIsThePeerName: connectHost };
};

export const iosExactLeafPinOf = (pinnedCertificatePem: string | undefined): IosExactLeafPin =>
  pinnedCertificatePem === undefined ? {} : { ca: pinnedCertificatePem };
