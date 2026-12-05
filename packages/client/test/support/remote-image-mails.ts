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
    'an image-set in a style attribute',
    '<div style="background-image:image-set(&quot;https://cdn.example.org/a.png&quot; 1x)">x</div>',
  ],
  [
    'a prefixed image-set in a style element',
    '<style>.hero{background-image:-webkit-image-set(\'https://cdn.example.org/a.png\' 2x)}</style><p class="hero">x</p>',
  ],
];
