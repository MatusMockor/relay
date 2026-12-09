import { MAIL_PAPER, prepareNativeMail, safeMailHtml } from '@relay/client/mail-html';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { elementsOf, finalDocument, unsafeLinks } from './support/mail-document';

const CONTROLS = [
  'form',
  'input',
  'button',
  'select',
  'option',
  'optgroup',
  'datalist',
  'textarea',
  'label',
  'fieldset',
  'legend',
  'output',
  'progress',
  'meter',
  'details',
  'summary',
  'dialog',
  'audio',
  'video',
  'maction',
];
const SPREAD_BREAKING_PAIRS = 75_000;
const STATE_ATTRIBUTES = [
  'popover',
  'popovertarget',
  'contenteditable',
  'tabindex',
  'accesskey',
  'autofocus',
];

const controlsIn = (html: string): string[] =>
  elementsOf(finalDocument(html, true))
    .map(({ localName }) => localName.toLowerCase())
    .filter((name) => CONTROLS.includes(name));

describe('controls in an HTML mail', () => {
  it.each(CONTROLS)('removes or unwraps %s in every namespace', (name) => {
    const element = `<${name} id="x">Text</${name}>`;
    const mails = [
      element,
      `<svg><${name}>Text</${name}></svg>`,
      `<svg><foreignObject>${element}</foreignObject></svg>`,
      `<math><mtext>${element}</mtext><${name}></${name}></math>`,
      `<table><tr><td>${element.toUpperCase()}</td></tr></table>`,
    ];
    expect(mails.flatMap(controlsIn)).toEqual([]);
  });

  it.each(['form', 'label', 'fieldset', 'legend', 'button', 'output'])(
    'keeps the text and links of %s',
    (name) => {
      const result = finalDocument(
        `<${name}>Text <b>tučne</b> <a href="https://relay.sk/">odkaz</a></${name}>`,
      );
      expect(result.body.textContent).toBe('Text tučne odkaz');
      expect(result.querySelector('b')?.textContent).toBe('tučne');
      expect(result.querySelectorAll('a[href]')).toHaveLength(1);
      expect(unsafeLinks(result)).toEqual([]);
    },
  );

  it('shows the content of closed details and dialogs', () => {
    const result = finalDocument(
      '<details><summary>Nadpis</summary><p>Obsah</p></details><dialog><p>Okno</p></dialog>',
    );
    expect(result.body.textContent).toBe('NadpisObsahOkno');
    expect(result.querySelectorAll('p')).toHaveLength(2);
  });

  it('removes the attributes that let the reader change the state of an element', () => {
    const attributes = STATE_ATTRIBUTES.map((name) => `${name}="x"`).join(' ');
    const html = `<p ${attributes}>Text</p><svg ${attributes.toUpperCase()}></svg>`;
    const left = elementsOf(finalDocument(html)).flatMap((element) =>
      STATE_ATTRIBUTES.filter((name) => element.hasAttribute(name)),
    );
    expect(left).toEqual([]);
    expect(finalDocument(html).querySelector('p')?.textContent).toBe('Text');
  });

  it.each([
    '<input type="image" src="https://relay.sk/a.png">',
    '<form><input value="Text"><textarea>Text</textarea><progress></progress></form>',
    '<select><option>Text</option></select>',
    '<video src="https://relay.sk/a.mp4" poster="https://relay.sk/a.png" controls>Text</video>',
    '<button></button>',
  ])('treats a mail with only controls as empty: %s', (html) => {
    expect(prepareNativeMail(html, MAIL_PAPER)).toEqual({ status: 'empty' });
  });

  it('is visible when a control had text', () => {
    expect(prepareNativeMail('<button>Text</button>', MAIL_PAPER).status).toBe('ready');
  });
});

describe('text that CSS makes editable', () => {
  const PROPERTIES = [
    '-webkit-user-modify',
    '-WEBKIT-USER-MODIFY',
    'user-modify',
    '-webkit-\\75ser-modify',
    '-webkit-\\000075 ser-modify',
    '-webkit-user\\2d modify',
    '-webkit-user\\2D\nmodify',
    '-webkit-u\\ser-modif\\y',
  ];

  it.each(PROPERTIES)('cannot be edited with %j', (property) => {
    const rule = `${property}:read-write`;
    const html =
      `<style>p{color:red;${rule}}</style><p style="color:red;${rule}">Text</p>` +
      `<svg><style>text{${rule}}</style><text style="${rule}">Text</text></svg>`;
    const safe = safeMailHtml(html);
    expect(safe).not.toContain(property);
    expect(safe).not.toMatch(/modif/i);
    expect(safe.split('color:red')).toHaveLength(3);
    expect(finalDocument(html).body.querySelector('p')?.textContent).toBe('Text');
    expect(safeMailHtml(safe)).toBe(safe);
  });

  it('keeps other CSS, including escapes', () => {
    const css = '.\\31 a::after{content:"\\2014";user-select:none}';
    expect(safeMailHtml(`<style>${css}</style><p>user-modify</p>`)).toContain(css);
    ['p', 'xmp'].forEach((name) => {
      const text = `<${name}>user-modify</${name}>`;
      expect(finalDocument(text).body.textContent).toBe('user-modify');
    });
  });
});

describe('very large and broken mails', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(['noscript', 'object'])('unwraps %s and keeps all its children', (name) => {
    const html = `<${name}>${'<br>'.repeat(1_000)}Koniec</${name}>`;
    const safe = safeMailHtml(html);
    expect(safe.split('<br>')).toHaveLength(1_001);
    expect(safe).toContain('Koniec');
    expect(safe).not.toContain(`<${name}`);
  });

  it('unwraps an element with more children than one call can take as arguments', () => {
    const html = `<noscript>${'a<br>'.repeat(SPREAD_BREAKING_PAIRS)}Koniec</noscript>`;
    const safe = safeMailHtml(html);
    expect(safe.split('a<br>')).toHaveLength(SPREAD_BREAKING_PAIRS + 1);
    expect(safe).toContain('Koniec');
    expect(safe).not.toContain('<noscript');
  }, 60_000);

  it('reports a mail that cannot be cleaned instead of failing', () => {
    vi.spyOn(DOMParser.prototype, 'parseFromString').mockReturnValue(undefined as never);
    expect(prepareNativeMail('<p>Text</p>', MAIL_PAPER)).toEqual({ status: 'failed' });
    vi.restoreAllMocks();
    expect(prepareNativeMail('<p>Text</p>', MAIL_PAPER).status).toBe('ready');
  });
});
