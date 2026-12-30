import { describe, expect, it } from 'vitest';
import {
  commonParentOf,
  folderNameOf,
  isSameWorkspace,
  MAX_PATH_LENGTH,
  normalizeWorkspaceRoot,
} from '../src';

describe('the path of a new project', () => {
  it.each([
    ['/work/shop/', '/work/shop'],
    ['/work//shop/../other/./api', '/work/other/api'],
    ['/work/Môj projekt', '/work/Môj projekt'],
    ['C:/work\\shop\\', 'C:\\work\\shop'],
    ['\\\\server\\share\\shop', '\\\\server\\share\\shop'],
  ])('is normalised from %s', (value, expected) => {
    expect(normalizeWorkspaceRoot(value)).toBe(expected);
  });

  it.each([
    '',
    '/',
    '/work/../..',
    ' /work/shop',
    '/work/shop ',
    'C:\\',
    'work/shop',
    '~/shop',
    './shop',
    '/work/a\nb',
    '/work/a\u202eb',
    `/${'a'.repeat(MAX_PATH_LENGTH)}`,
  ])('is refused for %j', (value) => {
    expect(normalizeWorkspaceRoot(value)).toBeNull();
  });

  it('gives the project the name of its folder', () => {
    expect(folderNameOf('/work/shop')).toBe('shop');
    expect(folderNameOf('C:\\work\\shop')).toBe('shop');
  });

  it('is compared after it is normalised', () => {
    expect(isSameWorkspace('/work/shop/', '/work/shop')).toBe(true);
    expect(isSameWorkspace('/', '/')).toBe(true);
    expect(isSameWorkspace('/work/Mo\u0302j', '/work/M\u00f4j')).toBe(false);
    expect(isSameWorkspace('/work/shop ', '/work/shop')).toBe(false);
    expect(isSameWorkspace('C:\\Work\\Shop', 'c:/work/shop')).toBe(true);
    expect(isSameWorkspace('/work/shop2', '/work/shop')).toBe(false);
    expect(isSameWorkspace('/work/Shop', '/work/shop')).toBe(false);
    expect(isSameWorkspace(null, '/work/shop')).toBe(false);
  });
});

describe('the common parent of known projects', () => {
  it.each([
    [['/home/me/dev/a', '/home/me/dev/team/b', '/home/me/dev/c'], '/home/me/dev'],
    [['/home/me/dev/a', '/home/me/development/b'], '/home/me'],
    [['/home/me/dev/a', '/home/me/dev/a/packages/b'], '/home/me/dev'],
    [['/home/me/dev/a'], '/home/me/dev'],
    [['C:\\work\\a', 'C:\\work\\b'], 'C:\\work'],
    [['C:\\work\\a', 'C:\\other\\b'], null],
    [['/a/b', '/c/d'], null],
    [[], null],
    [['relative'], null],
  ])('of %j is %s', (paths, expected) => {
    expect(commonParentOf(paths)).toBe(expected);
  });
});
