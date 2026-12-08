import type {
  RawConnectOptions,
  RawSocket,
  RawSocketEvent,
  RawSocketFactory,
} from '@relay/react-native-node/sockets';
import { nodeRawSocketFactory } from '@relay/react-native-node/testing';

type Step = (socket: RawSocket) => void;

export interface HeldSockets {
  readonly factory: RawSocketFactory;
  readonly requested: Promise<void>;
  release(): void;
}

class HeldSocket implements RawSocket {
  private socket: RawSocket | null = null;
  private readonly steps: Step[] = [];

  connectWith(inner: RawSocketFactory, options: RawConnectOptions, onConnect: () => void): void {
    const socket = inner.connect(options, onConnect);
    this.socket = socket;
    this.steps.splice(0).forEach((step) => {
      step(socket);
    });
  }

  write: RawSocket['write'] = (base64, onWritten) => {
    this.run((socket) => {
      socket.write(base64, onWritten);
    });
  };
  holdReads = (): void => {
    this.run((socket) => {
      socket.holdReads();
    });
  };
  readNext = (): void => {
    this.run((socket) => {
      socket.readNext();
    });
  };
  releaseReads = (): void => {
    this.run((socket) => {
      socket.releaseReads();
    });
  };
  startTls: RawSocket['startTls'] = (options, onVerified) => {
    this.run((socket) => {
      socket.startTls(options, onVerified);
    });
  };
  end = (): void => {
    this.run((socket) => {
      socket.end();
    });
  };
  destroy = (): void => {
    this.run((socket) => {
      socket.destroy();
    });
  };
  on = (event: RawSocketEvent, listener: (value?: unknown) => void): void => {
    this.run((socket) => {
      socket.on(event, listener);
    });
  };

  private run(step: Step): void {
    if (this.socket === null) {
      this.steps.push(step);
      return;
    }
    step(this.socket);
  }
}

export const heldSockets = (inner: RawSocketFactory = nodeRawSocketFactory): HeldSockets => {
  const held: (() => void)[] = [];
  let released = false;
  let markRequested: () => void = () => undefined;
  const requested = new Promise<void>((resolve) => {
    markRequested = resolve;
  });
  return {
    factory: {
      connect: (options, onConnect) => {
        const socket = new HeldSocket();
        markRequested();
        if (released) {
          socket.connectWith(inner, options, onConnect);
          return socket;
        }
        held.push(() => {
          socket.connectWith(inner, options, onConnect);
        });
        return socket;
      },
    },
    requested,
    release: () => {
      released = true;
      held.splice(0).forEach((connect) => {
        connect();
      });
    },
  };
};
