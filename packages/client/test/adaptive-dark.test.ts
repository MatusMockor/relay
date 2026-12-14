import { mailLook } from '@relay/client/mail-html';
import { afterEach, describe, expect, it } from 'vitest';
import { DARK, GOOGLE_CALENDAR, LIGHT } from './support/mail-fixtures';
import { renderFrame } from './support/rendered-frame';

const APP_TEXT = 'rgb(241, 243, 248)';
const ADAPTIVE = '<meta name="color-scheme" content="light dark">';

describe('adaptive mail in a dark theme', () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  it('shows dark sender text in the app text color', () => {
    const html = `${ADAPTIVE}<p id="a" style="color:#111">Ahoj</p>`;

    expect(mailLook(html, DARK).kind).toBe('adaptive');
    expect(renderFrame(html, DARK).colorOf('#a')).toBe(APP_TEXT);
  });

  it('no longer paints the Google Calendar heading in its dark inline color', () => {
    const frame = renderFrame(GOOGLE_CALENDAR, DARK);

    expect(frame.colorOf('h2')).not.toBe('rgb(60, 64, 67)');
    expect(frame.colorOf('h2')).toBe(frame.colorOf('.body-container'));
    expect(frame.document.body.querySelector('style')?.textContent).toContain(
      '.body-container{color:#e8eaed!important}',
    );
  });

  it('turns grey text muted and drops a white background', () => {
    const html = `${ADAPTIVE}<div id="b" style="background:#fff"><span id="m" style="color:#777">ID</span></div>`;
    const frame = renderFrame(html, DARK);

    expect(frame.document.querySelector('#b')?.getAttribute('style')).toBe(';');
    expect(frame.document.querySelector('#m')?.getAttribute('style')).toBe(
      'color:var(--relay-mail-muted)',
    );
  });

  it.each([
    '<div style="background:#1a73e8">Pás</div>',
    '<p style="color:#000080">Tmavomodrý text</p>',
    '<p style="color:#dddddd">Svetlosivý text</p>',
    '<p><font color="#1f497d">Podpis</font></p>',
  ])('falls back to the light paper when an inline color stays unsafe: %s', (body) => {
    expect(mailLook(`${ADAPTIVE}${body}`, DARK).kind).toBe('designed');
  });

  it('rewrites dark text that comes from the sender stylesheet', () => {
    const html = `${ADAPTIVE}<style>.card{color:#111;-webkit-text-fill-color:#111}</style><p id="a" class="card" style="background:white">Text</p>`;
    const frame = renderFrame(html, DARK);

    expect(mailLook(html, DARK).kind).toBe('adaptive');
    expect(frame.colorOf('#a')).toBe(APP_TEXT);
    expect(frame.document.body.querySelector('style')?.textContent).toBe('.card{;}');
  });

  it('keeps rules inside dark media blocks verbatim and in place', () => {
    const sheet =
      '.a{color:#111}@media screen{@media (prefers-color-scheme: dark){.a{color:#e8eaed;background:#202124}}}.b{color:#222}';
    const html = `${ADAPTIVE}<style>${sheet}</style><p class="a">A</p>`;
    const frame = renderFrame(html, DARK);

    expect(mailLook(html, DARK).kind).toBe('adaptive');
    expect(frame.document.body.querySelector('style')?.textContent).toBe(
      '.a{}@media screen{@media (prefers-color-scheme: dark){.a{color:#e8eaed;background:#202124}}}.b{}',
    );
  });

  it('falls back to the light paper for an unsafe rule outside the dark media blocks', () => {
    const html = `${ADAPTIVE}<style>.a{background:#202124}@media (prefers-color-scheme: dark){.a{color:#fff}}</style><p class="a">A</p>`;

    expect(mailLook(html, DARK).kind).toBe('designed');
  });

  it('falls back to the light paper when a dark media rule keeps a white card', () => {
    const html = `${ADAPTIVE}<style>@media (prefers-color-scheme: dark){.card{background-color:#fff !important}}</style><div class="card" style="background-color:#fff;color:#242424">Microsoft Teams</div>`;

    expect(mailLook(html, DARK).kind).toBe('designed');
  });

  it('falls back to the light paper when a dark media rule paints an unknown background', () => {
    const html = `${ADAPTIVE}<style>@media (prefers-color-scheme: dark){.card{background:hsl(0 0% 100%)}}</style><p class="card" style="color:#111">A</p>`;

    expect(mailLook(html, DARK).kind).toBe('designed');
  });

  it('falls back to the light paper when a dark media rule paints dark text', () => {
    const html = `${ADAPTIVE}<style>@media (prefers-color-scheme: dark){.a{color:#3c4043}}</style><p class="a">A</p>`;

    expect(mailLook(html, DARK).kind).toBe('designed');
  });

  it('keeps the sender colors when the theme is light', () => {
    const html = `${ADAPTIVE}<p id="a" style="color:#111">Ahoj</p>`;

    expect(mailLook(html, LIGHT)).toEqual({ kind: 'adaptive', palette: LIGHT });
    expect(renderFrame(html, LIGHT).colorOf('#a')).toBe('rgb(17, 17, 17)');
  });
});
