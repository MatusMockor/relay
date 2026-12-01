import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const tools = join(import.meta.dirname, '..', 'release-tools');

let bin = '';

beforeEach(() => {
  bin = mkdtempSync(join(tmpdir(), 'relay-arch-guard-'));
});

afterEach(() => {
  rmSync(bin, { recursive: true, force: true });
});

const env = (): Record<string, string> => ({ PATH: `${bin}:${process.env['PATH'] ?? ''}` });

describe('macOS release scripts', () => {
  it.each([
    'package-app.sh',
    'notarize-app.sh',
    'package-distributables.sh',
    'notarize-dmg.sh',
    'verify-shipped.sh',
  ])('%s refuses x64', (tool) => {
    const run = spawnSync(join(tools, tool), ['x64', '0.0.0'], { encoding: 'utf8', env: env() });

    expect(run.status).toBe(1);
    expect(run.stderr).toContain('unsupported macOS arch: x64, only arm64 is shipped');
  });
});

describe('native_prebuild_name', () => {
  const prebuildName = (platform: string, arch: string) => {
    writeFileSync(join(bin, 'uname'), `#!/usr/bin/env bash\necho ${platform}\n`);
    chmodSync(join(bin, 'uname'), 0o755);
    const call = 'source "$1" && native_prebuild_name "$2"';
    return spawnSync('bash', ['-c', call, 'bash', join(tools, 'native-module-path.sh'), arch], {
      encoding: 'utf8',
      env: env(),
    });
  };

  it.each([
    ['Darwin', 'arm64', 'darwin-arm64.node'],
    ['Linux', 'x64', 'linux-x64.node'],
    ['Linux', 'arm64', 'linux-arm64.node'],
  ])('names the %s %s prebuild', (platform, arch, name) => {
    const run = prebuildName(platform, arch);

    expect(run.status).toBe(0);
    expect(run.stdout).toBe(`${name}\n`);
  });

  it('refuses macOS x64', () => {
    const run = prebuildName('Darwin', 'x64');

    expect(run.status).toBe(1);
    expect(run.stdout).toBe('');
    expect(run.stderr).toBe('unsupported platform Darwin-x64\n');
  });
});
