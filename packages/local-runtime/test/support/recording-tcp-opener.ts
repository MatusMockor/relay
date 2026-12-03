import { openTcpConnection, type TcpConnectionRequest, type TcpOpener } from '@relay/mail-core';

export class RecordingTcpOpener {
  readonly requests: TcpConnectionRequest[] = [];

  readonly open: TcpOpener = (request, observer) => {
    this.requests.push(request);
    openTcpConnection(request, observer);
  };
}
