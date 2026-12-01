interface Span {
  readonly top: number;
  readonly bottom: number;
}

export const scrollShift = (view: Span, target: Span): number =>
  Math.min(Math.max(target.bottom - view.bottom, 0), target.top - view.top);

const show = (scroller: HTMLElement, target: HTMLElement): void => {
  scroller.scrollTop += scrollShift(
    scroller.getBoundingClientRect(),
    target.getBoundingClientRect(),
  );
};

const parentsWithin = (field: HTMLElement, area: HTMLElement): readonly HTMLElement[] => {
  const parents: HTMLElement[] = [];
  let parent = field.parentElement;
  while (parent !== null && parent !== area) {
    parents.push(parent);
    parent = parent.parentElement;
  }
  return parents;
};

export const revealField = (field: HTMLElement, area: HTMLElement): void => {
  const parents = parentsWithin(field, area);
  parents.forEach((parent) => {
    show(parent, field);
  });
  show(area, parents.at(-1) ?? field);
};
