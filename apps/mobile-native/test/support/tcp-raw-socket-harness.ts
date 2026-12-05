import { NativeModules } from 'react-native';
import TcpSocket from 'react-native-tcp-socket';
import {
  type FakeJsSocket,
  fakeJsSocket,
  type FakeTcpNative,
  fakeTcpNative,
} from './fake-tcp-socket';

export interface FakeTcp {
  readonly js: FakeJsSocket;
  readonly native: FakeTcpNative;
}

export const installFakeTcp = (): FakeTcp => {
  const library = jest.mocked(TcpSocket);
  const js = fakeJsSocket();
  const native = fakeTcpNative(js);
  library.createConnection.mockReturnValue(
    js as unknown as ReturnType<typeof library.createConnection>,
  );
  library.connectTLS.mockReturnValue(js as unknown as ReturnType<typeof library.connectTLS>);
  Reflect.set(NativeModules, 'TcpSockets', native.module);
  return { js, native };
};
