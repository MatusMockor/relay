import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { expect, it } from 'vitest';
import { z } from 'zod';

const TargetsSchema = z.object({
  target: z.array(z.object({ target: z.string(), arch: z.array(z.string()) })),
});
const BuilderSchema = z.object({ mac: TargetsSchema, linux: TargetsSchema });

const config = join(import.meta.dirname, '..', '..', 'apps', 'desktop', 'electron-builder.yml');

it('electron-builder.yml targets macOS arm64 and Linux x64 and arm64', () => {
  const builder = BuilderSchema.parse(parse(readFileSync(config, 'utf8')));

  expect(builder.mac.target).toEqual([
    { target: 'dmg', arch: ['arm64'] },
    { target: 'zip', arch: ['arm64'] },
  ]);
  expect(builder.linux.target).toEqual([
    { target: 'AppImage', arch: ['x64', 'arm64'] },
    { target: 'deb', arch: ['x64', 'arm64'] },
  ]);
});
