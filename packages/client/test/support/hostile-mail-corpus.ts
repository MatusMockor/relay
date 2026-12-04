export interface HostileMail {
  readonly name: string;
  readonly input: string;
  readonly jsdom: string;
}

const page = (body: string): string =>
  `<!doctype html><html><head></head><body>${body}</body></html>`;

const LINK = 'target="_blank" rel="noopener noreferrer"';

export const HOSTILE_MAIL_CORPUS: readonly HostileMail[] = [
  {
    name: 'a script tag',
    input: '<p>Ahoj</p><script>alert(1)</script>',
    jsdom: page('<p>Ahoj</p>'),
  },
  {
    name: 'an onerror image',
    input: '<img src="x.png" onerror="alert(1)">',
    jsdom: page('<img src="x.png">'),
  },
  {
    name: 'an onclick link',
    input: '<a href="https://a.example/" onclick="alert(1)">odkaz</a>',
    jsdom: page(`<a href="https://a.example/" ${LINK}>odkaz</a>`),
  },
  {
    name: 'an uppercase onload on the body',
    input: '<body ONLOAD="alert(1)"><p>Telo</p></body>',
    jsdom: page('<p>Telo</p>'),
  },
  {
    name: 'a javascript link',
    input: '<a href="javascript:alert(1)">klik</a>',
    jsdom: page('<a>klik</a>'),
  },
  {
    name: 'an uppercase javascript link',
    input: '<a HREF="javascript:alert(1)" TabIndex="1">klik</a>',
    jsdom: page('<a>klik</a>'),
  },
  {
    name: 'a data html link',
    input: '<a href="data:text/html,<script>alert(1)</script>">klik</a>',
    jsdom: page('<a>klik</a>'),
  },
  {
    name: 'a meta refresh',
    input: '<meta http-equiv="refresh" content="0;url=https://evil.example/"><p>Text</p>',
    jsdom: page('<p>Text</p>'),
  },
  {
    name: 'an uppercase meta refresh',
    input: '<meta HTTP-EQUIV="refresh" content="0;url=https://evil.example/"><p>Text</p>',
    jsdom: page('<p>Text</p>'),
  },
  {
    name: 'a form with an action',
    input: '<form action="https://evil.example/"><p>Heslo</p><input name="p"></form>',
    jsdom: page('<p>Heslo</p>'),
  },
  {
    name: 'an iframe',
    input: '<iframe src="https://evil.example/"></iframe><p>Text</p>',
    jsdom: page('<p>Text</p>'),
  },
  {
    name: 'an object',
    input: '<object data="https://evil.example/x.swf"><p>Náhrada</p></object>',
    jsdom: page('<p>Náhrada</p>'),
  },
  {
    name: 'an embed',
    input: '<embed src="https://evil.example/x.swf"><p>Text</p>',
    jsdom: page('<p>Text</p>'),
  },
  {
    name: 'an svg with a script and onload',
    input: '<svg onload="alert(1)"><script>alert(2)</script><text>Ahoj</text></svg>',
    jsdom: page('<svg><text>Ahoj</text></svg>'),
  },
  {
    name: 'a tracker url in a style attribute',
    input: '<div style="background:url(https://tracker.example/a.gif)">Text</div>',
    jsdom: page('<div style="background:url(https://tracker.example/a.gif)">Text</div>'),
  },
  {
    name: 'a tracker url in a style element',
    input: '<style>p{background:url(https://tracker.example/b.gif)}</style><p>Text</p>',
    jsdom: page('<style>p{background:url(https://tracker.example/b.gif)}</style><p>Text</p>'),
  },
  {
    name: 'a base href',
    input: '<base href="https://evil.example/"><a href="/x">relatívny</a>',
    jsdom: page('<a>relatívny</a>'),
  },
  {
    name: 'a remote srcset',
    input:
      '<img src="a.png" srcset="https://tracker.example/1.png 1x, https://tracker.example/2.png 2x">',
    jsdom: page(
      '<img src="a.png" srcset="https://tracker.example/1.png 1x, https://tracker.example/2.png 2x">',
    ),
  },
  {
    name: 'a tracking pixel',
    input: '<p>Text</p><img src="https://tracker.example/p.gif" width="1" height="1">',
    jsdom: page('<p>Text</p><img src="https://tracker.example/p.gif" width="1" height="1">'),
  },
  {
    name: 'an html comment',
    input: '<p>Text</p><!-- skrytý komentár -->',
    jsdom: page('<p>Text</p>'),
  },
  {
    name: 'a whole document with a head',
    input:
      '<html lang="sk"><head><title>Novinky</title><style>p{color:red}</style></head><body bgcolor="#fff"><p>Text</p></body></html>',
    jsdom:
      '<!doctype html><html lang="sk"><head></head><body bgcolor="#fff"><title>Novinky</title><style>p{color:red}</style><p>Text</p></body></html>',
  },
];
