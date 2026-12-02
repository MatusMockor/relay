import { describe, expect, it } from 'vitest';
import { fitMailWidth } from '../src/mail-html';
import { type ContentWidth, mailLayout } from './support/mail-layout';

const PHONE = 333;
const MIN_ZOOM = 0.2;

const slowAbove =
  (fits: number): ContentWidth =>
  (zoom) =>
    zoom <= fits ? PHONE : PHONE + 10;

describe('fitMailWidth with a lower minimum', () => {
  it.each([
    [340, 0.979],
    [600, 0.555],
    [900, 0.37],
    [1_600, 0.208],
  ])('fits a %i px mail on a phone at %d', (width, zoom) => {
    const layout = mailLayout(PHONE, width);
    fitMailWidth(layout.document, MIN_ZOOM);
    expect(layout.zoom()).toBe(zoom);
    expect(layout.overflow()).toBeLessThanOrEqual(1);
    expect(layout.scrollable()).toBe(false);
  });

  it.each([333, 334, 340, 480, 600, 666])('treats a %i px mail like without it', (width) => {
    const usual = mailLayout(PHONE, width);
    const lower = mailLayout(PHONE, width);
    fitMailWidth(usual.document);
    fitMailWidth(lower.document, MIN_ZOOM);
    expect(usual.scrollable()).toBe(false);
    expect(lower.zooms).toEqual(usual.zooms);
  });

  it('keeps a mail that needs the jump to one half exactly there when it fits', () => {
    const usual = mailLayout(PHONE, slowAbove(0.5));
    const lower = mailLayout(PHONE, slowAbove(0.5));
    fitMailWidth(usual.document);
    fitMailWidth(lower.document, MIN_ZOOM);
    expect(usual.zooms).toHaveLength(4);
    expect(usual.zooms.at(-2)).not.toBe('0.5');
    expect(usual.zoom()).toBe(0.5);
    expect(lower.zooms).toEqual(usual.zooms);
    expect(lower.scrollable()).toBe(false);
  });

  it('never jumps to the lower minimum', () => {
    const layout = mailLayout(PHONE, slowAbove(0.3));
    fitMailWidth(layout.document, MIN_ZOOM);
    expect(layout.zooms.slice(3)).toEqual(['0.5', '0.485', '0.47', '0.456']);
    expect(layout.zoom()).toBe(0.456);
    expect(layout.scrollable()).toBe(true);
  });

  it('limits a mail that can never fit and lets it scroll', () => {
    const layout = mailLayout(PHONE, () => 5_000);
    fitMailWidth(layout.document, MIN_ZOOM);
    expect(layout.zoom()).toBe(MIN_ZOOM);
    expect(layout.zooms.length).toBeLessThanOrEqual(7);
    expect(layout.scrollable()).toBe(true);
  });

  it.each([340, 600, 900, 1_600, 5_000])('gives a %i px mail the same result again', (width) => {
    const layout = mailLayout(PHONE, width);
    fitMailWidth(layout.document, MIN_ZOOM);
    const first = [layout.zoom(), layout.scrollable(), [...layout.zooms]];
    layout.zooms.length = 0;
    fitMailWidth(layout.document, MIN_ZOOM);
    expect([layout.zoom(), layout.scrollable(), [...layout.zooms]]).toEqual(first);
  });

  it('makes the mail larger again when there is more room', () => {
    const layout = mailLayout(PHONE, 1_600);
    fitMailWidth(layout.document, MIN_ZOOM);
    expect(layout.zoom()).toBe(0.208);
    layout.resize(1_000);
    fitMailWidth(layout.document, MIN_ZOOM);
    expect(layout.zoom()).toBe(0.625);
    layout.resize(1_700);
    fitMailWidth(layout.document, MIN_ZOOM);
    expect(layout.zoom()).toBe(1);
    expect(layout.scrollable()).toBe(false);
    layout.resize(PHONE);
    fitMailWidth(layout.document, MIN_ZOOM);
    expect(layout.zoom()).toBe(0.208);
  });
});

describe('fitMailWidth without a lower minimum', () => {
  it.each([
    [900, ['0.5']],
    [1_600, ['0.5']],
    [5_000, ['0.5']],
  ])('stops at one half for a %i px mail and lets it scroll', (width, zooms) => {
    const layout = mailLayout(PHONE, width);
    fitMailWidth(layout.document);
    expect(layout.zooms).toEqual(zooms);
    expect(layout.scrollable()).toBe(true);
  });
});
