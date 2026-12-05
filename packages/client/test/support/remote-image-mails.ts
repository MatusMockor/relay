export const REMOTE_IMAGE_MAILS: readonly (readonly [string, string])[] = [
  [
    'an SVG image href',
    '<svg width="10" height="10"><image href="https://cdn.example.org/a.png" width="10" height="10"></image></svg>',
  ],
  [
    'an SVG image xlink:href',
    '<svg xmlns:xlink="http://www.w3.org/1999/xlink" width="10" height="10"><image xlink:href="//cdn.example.org/a.png" width="10" height="10"></image></svg>',
  ],
  [
    'an SVG feImage href',
    '<svg width="10" height="10"><filter id="f"><feImage href="https://cdn.example.org/a.png"></feImage></filter></svg>',
  ],
  [
    'a table background attribute',
    '<table background="https://cdn.example.org/bg.png"><tr><td>x</td></tr></table>',
  ],
  [
    'an image-set in a style attribute',
    '<div style="background-image:image-set(&quot;https://cdn.example.org/a.png&quot; 1x)">x</div>',
  ],
  [
    'a prefixed image-set in a style element',
    '<style>.hero{background-image:-webkit-image-set(\'https://cdn.example.org/a.png\' 2x)}</style><p class="hero">x</p>',
  ],
];

export const SHARED_REMOTE_IMAGE_MAILS: readonly (readonly [string, string])[] = [
  ['an image source', '<img src="https://cdn.example.org/a.png">'],
  ['an image srcset', '<img src="cid:logo" srcset="/a.png 1x, https://cdn.example.org/a.png 2x">'],
  [
    'a picture source',
    '<picture><source srcset="//cdn.example.org/a.webp"><img src="cid:a"></picture>',
  ],
  [
    'a CSS url in a style element',
    '<style>p{background:url(https://cdn.example.org/a.png)}</style><p>x</p>',
  ],
  [
    'a CSS url in a style attribute',
    '<div style="background:url(\'//cdn.example.org/a.png\')">x</div>',
  ],
];

export const LOCAL_IMAGE_MAILS: readonly (readonly [string, string])[] = [
  [
    'an SVG image with inline data',
    '<svg width="10" height="10"><image href="data:image/png;base64,AA" width="10" height="10"></image></svg>',
  ],
  [
    'an image-set with inline data',
    '<div style="background-image:image-set(&quot;data:image/png;base64,AA&quot; 1x)">x</div>',
  ],
  ['text that mentions image-set', '<p>image-set("https://cdn.example.org/a.png" 1x)</p>'],
  [
    'a table background with inline data',
    '<table background="data:image/png;base64,AA"><tr><td>x</td></tr></table>',
  ],
  ['a local image', '<img src="cid:logo">'],
];
