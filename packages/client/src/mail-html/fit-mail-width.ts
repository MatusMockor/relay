export interface FitMailRules {
  readonly minZoom: number;
  readonly maxPasses: number;
  readonly tolerancePx: number;
}

export const FIT_MAIL_RULES: FitMailRules = { minZoom: 0.5, maxPasses: 3, tolerancePx: 1 };

const currentZoom = (body: HTMLElement): number => {
  const value = Number.parseFloat(body.style.getPropertyValue('zoom'));
  return Number.isFinite(value) && value > 0 ? value : 1;
};

const overflows = (root: HTMLElement): boolean =>
  root.clientWidth > 0 && root.scrollWidth - root.clientWidth > FIT_MAIL_RULES.tolerancePx;

const fittedZoom = (zoom: number, root: HTMLElement, minZoom: number): number =>
  Math.max(minZoom, Math.floor(((zoom * root.clientWidth) / root.scrollWidth) * 1000) / 1000);

const shrinkInPasses = (root: HTMLElement, body: HTMLElement, minZoom: number): void => {
  for (let pass = 0; pass < FIT_MAIL_RULES.maxPasses && overflows(root); pass += 1) {
    const zoom = currentZoom(body);
    if (zoom <= minZoom) {
      return;
    }
    body.style.setProperty('zoom', String(fittedZoom(zoom, root, minZoom)));
  }
};

const shrinkToFit = (root: HTMLElement, body: HTMLElement): void => {
  shrinkInPasses(root, body, FIT_MAIL_RULES.minZoom);
  if (overflows(root) && currentZoom(body) > FIT_MAIL_RULES.minZoom) {
    body.style.setProperty('zoom', String(FIT_MAIL_RULES.minZoom));
  }
};

export const fitMailWidth = (document: Document, minZoom = FIT_MAIL_RULES.minZoom): void => {
  const root = document.documentElement;
  const body = document.body;
  root.style.setProperty('overflow', 'hidden', 'important');
  body.style.setProperty('overflow', 'visible', 'important');
  body.style.removeProperty('zoom');
  shrinkToFit(root, body);
  shrinkInPasses(root, body, minZoom);
  if (overflows(root)) {
    root.style.setProperty('overflow-x', 'auto', 'important');
  }
};
