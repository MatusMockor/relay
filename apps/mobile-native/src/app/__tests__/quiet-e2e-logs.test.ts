import { type LogSilencer, quietE2eLogs } from '../quiet-e2e-logs';

interface RecordingSilencer extends LogSilencer {
  readonly calls: (boolean | undefined)[];
}

const recordingSilencer = (): RecordingSilencer => {
  const calls: (boolean | undefined)[] = [];
  return {
    calls,
    ignoreAllLogs: (value) => {
      calls.push(value);
    },
  };
};

describe('quietE2eLogs', () => {
  it('ignores every LogBox notification in the e2e build', () => {
    const logs = recordingSilencer();

    expect(quietE2eLogs({ e2eQuietLogs: true }, logs)).toBe(true);
    expect(logs.calls).toEqual([undefined]);
  });

  it.each([
    ['the production build', {}],
    ['no extra', undefined],
    ['a flag that is not true', { e2eQuietLogs: 'true' }],
  ])('keeps LogBox untouched for %s', (_name, extra) => {
    const logs = recordingSilencer();

    expect(quietE2eLogs(extra, logs)).toBe(false);
    expect(logs.calls).toEqual([]);
  });
});
