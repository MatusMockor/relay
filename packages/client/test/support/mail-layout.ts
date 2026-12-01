export interface MailLayout {
  readonly document: Document;
  readonly zooms: string[];
  readonly zoom: () => number;
  readonly scrollable: () => boolean;
  readonly overflow: () => number;
  readonly resize: (viewport: number) => void;
}

export type ContentWidth = (zoom: number) => number;

const recordZoom = (style: CSSStyleDeclaration, zooms: string[]): (() => string) => {
  let value = '';
  const set = style.setProperty.bind(style);
  const get = style.getPropertyValue.bind(style);
  const remove = style.removeProperty.bind(style);
  style.setProperty = (name, next, priority) => {
    if (name !== 'zoom') {
      set(name, next, priority);
      return;
    }
    value = next ?? '';
    zooms.push(value);
  };
  style.getPropertyValue = (name) => (name === 'zoom' ? value : get(name));
  style.removeProperty = (name) => {
    if (name !== 'zoom') {
      return remove(name);
    }
    value = '';
    return '';
  };
  return () => value;
};

export const mailLayout = (width: number, contentWidth: number | ContentWidth): MailLayout => {
  const document = new DOMParser().parseFromString('<p>mail</p>', 'text/html');
  const root = document.documentElement;
  const zooms: string[] = [];
  const current = recordZoom(document.body.style, zooms);
  const zoom = () => Number.parseFloat(current()) || 1;
  const contentAt: ContentWidth =
    typeof contentWidth === 'number' ? (value) => contentWidth * value : contentWidth;
  let viewport = width;
  Object.defineProperty(root, 'clientWidth', { get: () => viewport });
  Object.defineProperty(root, 'scrollWidth', {
    get: () => Math.max(viewport, Math.ceil(contentAt(zoom()))),
  });
  return {
    document,
    zooms,
    zoom,
    scrollable: () => root.style.getPropertyValue('overflow-x') === 'auto',
    overflow: () => root.scrollWidth - root.clientWidth,
    resize: (next) => {
      viewport = next;
    },
  };
};
