export const HOSTILE_IMAGE_SET_CSS = 'image-set("a url( " '.repeat(26_000);

export const hostileImageSetMail = (): string =>
  `<style>${HOSTILE_IMAGE_SET_CSS}</style><div style="${HOSTILE_IMAGE_SET_CSS.replaceAll('"', '&quot;')}">x</div>`;

export const REMOTE_CHECK_BUDGET_MS = 2_000;
