import { ourDevTools, parseProcesses } from '../devtools-processes';

const SHELL = '/repo/node_modules/.pnpm/@react-native+debugger-shell';
const BIN = `${SHELL}@0.88.1/node_modules/@react-native/debugger-shell/bin/react-native-devtools`;
const frontend = (host: string): string =>
  `--frontendUrl=http://${host}/debugger-frontend/rn_fusebox.html?ws=%2Finspector`;

const LISTING = [
  `  101 ${BIN} ${frontend('127.0.0.1:8090')} --windowKey=a`,
  `  102 ${BIN} ${frontend('localhost:8090')} --windowKey=b`,
  `  103 ${BIN} ${frontend('127.0.0.1:8081')} --windowKey=c`,
  `  104 /other/node_modules/.pnpm/@react-native+debugger-shell@0.88.1/bin/react-native-devtools ${frontend('127.0.0.1:8090')}`,
  '  105 /Applications/Slack.app/Contents/MacOS/Slack --frontendUrl=http://127.0.0.1:8090/',
  `  106 /usr/bin/grep ${BIN} ${frontend('127.0.0.1:8090')}`,
].join('\n');

describe('React Native DevTools cleanup', () => {
  it('picks only the shells of this checkout opened for our Metro port', () => {
    const found = ourDevTools(parseProcesses(LISTING), 'http://localhost:8090', SHELL);

    expect(found.map(({ pid }) => pid)).toEqual([101, 102]);
  });

  it('uses the default Metro port when the URL has none', () => {
    const found = ourDevTools(parseProcesses(LISTING), 'http://localhost', SHELL);

    expect(found.map(({ pid }) => pid)).toEqual([103]);
  });

  it('picks nothing for a Release run without a dev server', () => {
    expect(ourDevTools(parseProcesses(LISTING), 'none', SHELL)).toEqual([]);
  });
});
