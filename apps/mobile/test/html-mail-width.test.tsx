import { demoIds } from '@relay/client/demo';
import { fireEvent } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { tap } from './support/mail-list';
import { layer, renderThread } from './support/thread-screen';

const NEWSLETTER = demoIds.thread('o-newsletter');
const FRAME_WIDTH = 333;

const loadFrame = (contentWidth: number): Document => {
  const frame = layer().querySelector('iframe') ?? document.createElement('iframe');
  expect(frame.isConnected).toBe(true);
  const page = new DOMParser().parseFromString('<p>mail</p>', 'text/html');
  const { documentElement: root, body } = page;
  let zoom = '';
  const { style } = body;
  const set = style.setProperty.bind(style);
  const get = style.getPropertyValue.bind(style);
  style.setProperty = (name, value, priority) => {
    if (name === 'zoom') {
      zoom = value ?? '';
      return;
    }
    set(name, value, priority);
  };
  style.getPropertyValue = (name) => (name === 'zoom' ? zoom : get(name));
  Object.defineProperty(root, 'clientWidth', { get: () => FRAME_WIDTH });
  Object.defineProperty(root, 'scrollWidth', {
    get: () => Math.max(FRAME_WIDTH, Math.ceil(contentWidth * (Number.parseFloat(zoom) || 1))),
  });
  Object.defineProperty(frame, 'contentDocument', { configurable: true, get: () => page });
  fireEvent.load(frame);
  return page;
};

const zoomOf = ({ body }: Document): string => body.style.getPropertyValue('zoom');

describe('width of an HTML mail', () => {
  it('fits a very wide mail on a phone, before and after consent', async () => {
    await renderThread(NEWSLETTER);
    const blocked = loadFrame(1_600);
    expect(zoomOf(blocked)).toBe('0.208');
    expect(blocked.documentElement.style.getPropertyValue('overflow-x')).not.toBe('auto');
    tap('Zobraziť obrázky');
    expect(zoomOf(loadFrame(1_600))).toBe('0.208');
  });

  it('keeps the usual zoom of a newsletter', async () => {
    await renderThread(NEWSLETTER);
    expect(zoomOf(loadFrame(600))).toBe('0.555');
  });
});
