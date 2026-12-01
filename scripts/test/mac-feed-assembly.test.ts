import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { serializeUpdateManifest, type FeedFile } from '../release-tools/update-manifest.ts';

const script = join(import.meta.dirname, '..', 'release-tools', 'assemble-mac-feed.sh');

const DMG = 'relay-1.2.0-arm64-mac.dmg';
const ZIP = 'relay-1.2.0-arm64-mac.zip';
const BLOCKMAP = `${ZIP}.blockmap`;
const X64_ZIP = 'relay-1.2.0-x64-mac.zip';

let workDir = '';
let artifacts = '';
let feed = '';
let mac = '';

function writeAsset(dir: string, name: string): FeedFile {
  writeFileSync(join(dir, name), name);
  return {
    url: name,
    sha512: createHash('sha512').update(name).digest('base64'),
    size: Buffer.byteLength(name),
  };
}

function writeManifest(files: FeedFile[], version = '1.2.0'): string {
  const manifest = serializeUpdateManifest({
    version,
    files,
    path: files[0]?.url,
    sha512: files[0]?.sha512,
    releaseDate: '2026-12-01T10:00:00.000Z',
  });
  writeFileSync(join(mac, 'latest-mac.yml'), manifest);
  return manifest;
}

function writeArtifact(): string {
  mkdirSync(mac, { recursive: true });
  writeAsset(mac, DMG);
  writeAsset(mac, BLOCKMAP);
  writeFileSync(join(mac, 'builder-debug.yml'), 'x64: {}\n');
  return writeManifest([{ ...writeAsset(mac, ZIP), blockMapSize: 7 }]);
}

const assemble = (version = '1.2.0') =>
  spawnSync(script, [artifacts, feed, version], {
    encoding: 'utf8',
    env: { PATH: process.env['PATH'] ?? '', HOME: workDir },
  });

beforeEach(() => {
  workDir = mkdtempSync(join(tmpdir(), 'relay-mac-feed-'));
  artifacts = join(workDir, 'artifacts');
  feed = join(workDir, 'feed');
  mac = join(artifacts, 'mac-arm64');
});

afterEach(() => {
  rmSync(workDir, { recursive: true, force: true });
});

describe('assemble-mac-feed.sh', () => {
  it('copies exactly the arm64 assets and the unchanged manifest into the feed', () => {
    const manifest = writeArtifact();

    const result = assemble();

    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
    expect(readdirSync(feed).sort()).toEqual([DMG, ZIP, BLOCKMAP, 'latest-mac.yml'].sort());
    expect(readFileSync(join(feed, 'latest-mac.yml'), 'utf8')).toBe(manifest);
  });

  it.each([DMG, ZIP, BLOCKMAP, 'latest-mac.yml'])('fails without %s', (name) => {
    writeArtifact();
    rmSync(join(mac, name));

    const result = assemble();

    expect(result.status).toBe(1);
    expect(result.stderr).toContain(`missing ${join(mac, name)}`);
    expect(existsSync(feed)).toBe(false);
  });

  it.each([
    X64_ZIP,
    `${X64_ZIP}.blockmap`,
    'relay-1.2.0-x64-mac.dmg',
    'relay-1.2.0-universal-mac.dmg',
    'relay-1.1.0-arm64-mac.zip',
  ])('refuses a stray %s in the arm64 artifact', (name) => {
    writeArtifact();
    writeAsset(mac, name);

    const result = assemble();

    expect(result.status).toBe(1);
    expect(result.stderr).toContain(`unexpected macOS files: ${join(mac, name)}`);
    expect(existsSync(feed)).toBe(false);
  });

  it('refuses a stray x64 file in a nested folder', () => {
    writeArtifact();
    mkdirSync(join(mac, 'old'));
    writeAsset(join(mac, 'old'), X64_ZIP);

    const result = assemble();

    expect(result.status).toBe(1);
    expect(result.stderr).toContain(join(mac, 'old', X64_ZIP));
  });

  it('refuses an x64 artifact next to the arm64 one', () => {
    writeArtifact();
    const x64 = join(artifacts, 'mac-x64');
    mkdirSync(x64);
    writeAsset(x64, X64_ZIP);

    const result = assemble();

    expect(result.status).toBe(1);
    expect(result.stderr).toContain(`unexpected macOS artifact ${x64}`);
    expect(existsSync(feed)).toBe(false);
  });

  it('leaves the Linux artifacts alone', () => {
    writeArtifact();
    mkdirSync(join(artifacts, 'linux-x64'));

    expect(assemble().status).toBe(0);
  });

  it('refuses a manifest that lists an x64 zip', () => {
    writeArtifact();
    const x64 = { ...writeAsset(mac, ZIP), url: X64_ZIP };
    writeManifest([x64]);

    const result = assemble();

    expect(result.status).toBe(1);
    expect(result.stderr).toContain(`${X64_ZIP}: not the arm64 ZIP of 1.2.0`);
    expect(result.stderr).toContain(`expected one ${ZIP} entry, found 0`);
  });

  it('fails when the manifest has another version', () => {
    writeArtifact();
    writeManifest([writeAsset(mac, ZIP)], '1.1.0');

    const result = assemble();

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('manifest version 1.1.0 != release version 1.2.0');
  });
});
